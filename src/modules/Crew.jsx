/* ═══════════════════════════════════════════════════════════
 * CREW MODULE — Theme-aware (CSS Variables) + Modern Design
 * v5.0 — Multi-Aircraft + Dynamic Positions + Secondary Roles
 * ═══════════════════════════════════════════════════════════ */
import { showToast } from "../utils/dialog";
import React, { useState, useMemo } from "react";
import {
  Search,
  Save,
  User,
  Phone,
  IdCard,
  FileDown,
  UserPlus,
  Paperclip,
  Eye,
  Plane,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Check,
  Target,
  LayoutGrid,
  Table,
  List,
  Settings,
  History,
  RefreshCw,
} from "lucide-react";
import { useT, useAuth, useBiText } from "../contexts";
import { Field } from "../components/ui/Field";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Modal } from "../components/ui/Modal";
import { AvatarUpload } from "../components/AvatarUpload";
import { FullScreenDocumentManager } from "../components/FullScreenDocumentManager";
import { UpdateHistoryModal } from "../components/UpdateHistoryModal";
import { syncCrewToLinkedUsers } from "../utils/crewUserSync";
import { notifyCrewChange } from "../utils/notifications";
import {
  CREW_FIELD_LABELS,
  computeRecordDiff,
  appendUpdateHistory,
} from "../utils/updateHistory";
import {
  CrewTableIcon,
  CrewIDCardIcon,
  CrewEditorIcon,
  CrewMedicalIcon,
  CrewLicenseIcon,
  CrewBlockHoursIcon,
  CrewQualifiedIcon,
  CrewWarningIcon,
} from "../crewIcons";
import { crewAPI, usersAPI, toDisplayImageUrl } from "../api";
import { logSafe } from "../utils/audit";
import {
  docStatus,
  daysUntil,
  formatFileSize,
  getStatusColor,
  fmtDate,
  initials,
} from "../utils/helpers";
import { can as checkPerm } from "../config/permissions";
import { generateCrewCardPDF, downloadPDF } from "../utils/pdf";
import { useLocalStorage } from "../hooks/useLocalStorage";
import { getPositionOptions } from "../config/constants";

/* ⭐ Helper — استخراج قائمة الطائرات المخصصة */
export function getAssignedAircrafts(c) {
  if (!c) return [];
  if (Array.isArray(c.assignedAircraft)) {
    return c.assignedAircraft.map((s) => String(s).trim()).filter(Boolean);
  }
  if (typeof c.assignedAircraft === "string" && c.assignedAircraft.trim()) {
    try {
      const parsed = JSON.parse(c.assignedAircraft);
      if (Array.isArray(parsed)) {
        return parsed.map((s) => String(s).trim()).filter(Boolean);
      }
    } catch {}
    return c.assignedAircraft
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (c.acft) return [String(c.acft).trim()];
  return [];
}

/* ⭐ Helper — استخراج الأدوار الثانوية */
export function getSecondaryRoles(c) {
  if (!c) return [];
  let sr = c.secondaryRoles;
  if (Array.isArray(sr)) return sr.filter(Boolean);
  if (typeof sr === "string" && sr.trim()) {
    try {
      const parsed = JSON.parse(sr);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
    } catch {}
  }
  return [];
}

/* ⭐ Helper — استخراج المستندات (استبعاد __aeroMeta) */
function getDocs(c) {
  let att = c?.attachments || [];
  if (typeof att === "string") {
    try {
      att = JSON.parse(att);
    } catch {
      att = [];
    }
  }
  return Array.isArray(att) ? att.filter((d) => d && typeof d === "object" && !d.__aeroMeta) : [];
}

/* ⭐ أولويات الأدوار */
const ROLE_PRIORITY = {
  captain: 1,
  tri: 2,
  firstOfficer: 3,
  observer: 4,
  flightAttendant: 5,
  fa1: 6,
  fa2: 7,
  engineer: 8,
  security: 9,
  loadmaster: 10,
  flightDispatcher: 11,
};

/* ⭐ ربط دور الطاقم بدور المستخدم */
const mapCrewRoleToUserRole = (crewRole) => {
  const map = {
    captain: "captain",
    tri: "captain",
    firstOfficer: "captain",
    observer: "captain",
    flightAttendant: "crewMember",
    fa1: "crewMember",
    fa2: "crewMember",
    engineer: "camo",
    security: "crewMember",
    loadmaster: "crewMember",
    flightDispatcher: "dispatcher",
  };
  return map[crewRole] || "crewMember";
};

const suggestUsername = (member) => {
  if (member.email) {
    return member.email
      .split("@")[0]
      .toLowerCase()
      .replace(/[^a-z0-9.]/g, "");
  }
  return String(member.fullName || "")
    .toLowerCase()
    .replace(/\s+/g, ".")
    .replace(/[^a-z0-9.]/g, "");
};

export function Crew({
  crew,
  setCrew,
  fleet = [],
  users = [],
  setUsers,
  companyName,
  setSyncStatus,
  settings = {},
  onOpenSettings,
}) {
  const t = useT();
  const lbl = useBiText();
  const { user, setUser } = useAuth();

  /* ⭐ الوظائف الديناميكية */
  const dynamicPositions = useMemo(
    () => getPositionOptions(settings),
    [settings]
  );

  const roleChoices = useMemo(
    () => dynamicPositions.map((p) => p.key).filter(Boolean),
    [dynamicPositions]
  );

  const isAlreadyUser = (c) => {
    if (!c) return false;
    const sUsername = suggestUsername(c);
    return (users || []).some(
      (u) =>
        (u.crewId &&
          (String(u.crewId) === String(c.id) ||
            String(u.crewId) === String(c._id))) ||
        (u.username &&
          sUsername &&
          String(u.username).trim().toLowerCase() ===
            String(sUsername).trim().toLowerCase()) ||
        (u.email &&
          c.email &&
          String(u.email).trim().toLowerCase() ===
            String(c.email).trim().toLowerCase()) ||
        (u.fullName &&
          c.fullName &&
          String(u.fullName).trim().toLowerCase() ===
            String(c.fullName).trim().toLowerCase())
    );
  };

  /* ⭐ الصلاحيات — قراءة وتعديل وتحديث فقط في الشريط الأساسي */
  const canEdit = checkPerm(user, "crew.edit");
  const canCard = checkPerm(user, "crew.card");
  const canDocsView = checkPerm(user, "crew.docs");
  const canDocsEdit = checkPerm(user, "crew.docs_edit");
  const canDocsDownload = checkPerm(user, "crew.docs_download");
  const canViewHistory = checkPerm(user, "crew.history");
  const canCreateUser = canEdit && checkPerm(user, "users.create");
  const canManageInSettings =
    checkPerm(user, "settings.crew_manage") ||
    checkPerm(user, "settings.general_edit") ||
    checkPerm(user, "settings.view");

  /* ⭐ State */
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState({});
  const [updateReason, setUpdateReason] = useState("");
  const [historyCrew, setHistoryCrew] = useState(null);
  const [docsCrew, setDocsCrew] = useState(null);
  const [docsDraft, setDocsDraft] = useState([]);
  const [docsUpdateReason, setDocsUpdateReason] = useState("");
  const [docsSaving, setDocsSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [acftFilter, setAcftFilter] = useState("");
  const [statusQuickFilter, setStatusQuickFilter] = useState("all");
  const [sortBy, setSortBy] = useLocalStorage("aeroops.crewSortBy", "role");
  const [sortDir, setSortDir] = useLocalStorage("aeroops.crewSortDir", "asc");
  const [viewMode, setViewMode] = useLocalStorage("aeroops.crewView", "cards");
  const [busyPdf, setBusyPdf] = useState(null);
  const [customAcftInput, setCustomAcftInput] = useState("");

  const [createUserCrew, setCreateUserCrew] = useState(null);
  const [userDraft, setUserDraft] = useState({});
  const [userSaving, setUserSaving] = useState(false);

  /* ⭐ Metrics */
  const metrics = useMemo(() => {
    const total = crew.length;
    const active = crew.filter((c) => c.status === "active").length;
    const assigned = crew.filter(
      (c) => getAssignedAircrafts(c).length > 0
    ).length;
    const expiring = crew.filter((c) => {
      const medSt = docStatus(c.medicalExpiry);
      const licSt = docStatus(c.licenseExpiry);
      return (
        medSt === "critical" ||
        medSt === "expired" ||
        licSt === "critical" ||
        licSt === "expired"
      );
    }).length;
    const inactive = crew.filter((c) => c.status !== "active").length;
    return { total, active, assigned, expiring, inactive };
  }, [crew]);

  /* ⭐ Filtering */
  const filtered = useMemo(() => {
    return crew.filter((c) => {
      const assigned = getAssignedAircrafts(c);
      const sec = getSecondaryRoles(c);
      const s = (
        (c.fullName || "") +
        " " +
        (c.empNo || "") +
        " " +
        (c.email || "") +
        " " +
        assigned.join(" ") +
        " " +
        sec.join(" ")
      ).toLowerCase();

      const matchSearch = !search || s.includes(search.toLowerCase());
      const matchRole =
        !roleFilter ||
        c.role === roleFilter ||
        c.position === roleFilter ||
        sec.includes(roleFilter);
      const matchAcft = !acftFilter || assigned.includes(acftFilter);

      let matchQuick = true;
      if (statusQuickFilter === "active") {
        matchQuick = c.status === "active";
      } else if (statusQuickFilter === "assigned") {
        matchQuick = assigned.length > 0;
      } else if (statusQuickFilter === "expiring") {
        const medSt = docStatus(c.medicalExpiry);
        const licSt = docStatus(c.licenseExpiry);
        matchQuick =
          medSt === "critical" ||
          medSt === "expired" ||
          licSt === "critical" ||
          licSt === "expired";
      } else if (statusQuickFilter === "inactive") {
        matchQuick = c.status !== "active";
      }

      return matchSearch && matchRole && matchAcft && matchQuick;
    });
  }, [crew, search, roleFilter, acftFilter, statusQuickFilter]);

  /* ⭐ Sorting */
  const sorted = useMemo(() => {
    const list = [...filtered];
    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "role") {
        const prioA = ROLE_PRIORITY[a.role] || 99;
        const prioB = ROLE_PRIORITY[b.role] || 99;
        cmp = prioA - prioB;
        if (cmp === 0)
          cmp = String(a.fullName || "").localeCompare(
            String(b.fullName || "")
          );
      } else if (sortBy === "name") {
        cmp = String(a.fullName || "").localeCompare(
          String(b.fullName || ""),
          undefined,
          { sensitivity: "base" }
        );
      } else if (sortBy === "empNo") {
        cmp = String(a.empNo || "").localeCompare(
          String(b.empNo || ""),
          undefined,
          { numeric: true }
        );
      } else if (sortBy === "aircraft") {
        const acftsA = getAssignedAircrafts(a);
        const acftsB = getAssignedAircrafts(b);
        cmp =
          acftsB.length - acftsA.length ||
          acftsA.join(",").localeCompare(acftsB.join(","));
      } else if (sortBy === "medical") {
        const dateA = a.medicalExpiry
          ? String(a.medicalExpiry).slice(0, 10)
          : "9999-99-99";
        const dateB = b.medicalExpiry
          ? String(b.medicalExpiry).slice(0, 10)
          : "9999-99-99";
        cmp = dateA.localeCompare(dateB);
      } else if (sortBy === "license") {
        const dateA = a.licenseExpiry
          ? String(a.licenseExpiry).slice(0, 10)
          : "9999-99-99";
        const dateB = b.licenseExpiry
          ? String(b.licenseExpiry).slice(0, 10)
          : "9999-99-99";
        cmp = dateA.localeCompare(dateB);
      } else if (sortBy === "status") {
        const stA = a.status === "active" ? 0 : 1;
        const stB = b.status === "active" ? 0 : 1;
        cmp = stA - stB;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [filtered, sortBy, sortDir]);

  const toggleSort = (column) => {
    if (sortBy === column) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortDir(
        column === "medical" || column === "license"
          ? "asc"
          : "asc"
      );
    }
  };

  /* ⭐ Data Update Only (Add & Delete managed exclusively in Settings) */
  const openEdit = (c) => {
    if (!canEdit) {
      showToast(lbl("ليس لديك صلاحية تحديث بيانات الطاقم", "No permission to update crew"), "warning");
      return;
    }
    setUpdateReason("");
    setDraft({
      ...c,
      assignedAircraft: getAssignedAircrafts(c),
      secondaryRoles: getSecondaryRoles(c),
      dob: c.dob ? String(c.dob).slice(0, 10) : "",
      hireDate: c.hireDate ? String(c.hireDate).slice(0, 10) : "",
      licenseExpiry: c.licenseExpiry
        ? String(c.licenseExpiry).slice(0, 10)
        : "",
      medicalExpiry: c.medicalExpiry
        ? String(c.medicalExpiry).slice(0, 10)
        : "",
      passportExpiry: c.passportExpiry
        ? String(c.passportExpiry).slice(0, 10)
        : "",
    });
    setCustomAcftInput("");
    setEditing(c.id);
  };

  const handleToggleAircraft = (reg) => {
    const current = Array.isArray(draft.assignedAircraft)
      ? draft.assignedAircraft
      : [];
    if (current.includes(reg)) {
      setDraft({
        ...draft,
        assignedAircraft: current.filter((r) => r !== reg),
      });
    } else {
      setDraft({ ...draft, assignedAircraft: [...current, reg] });
    }
  };

  const handleSelectAllFleet = () => {
    const allRegs = fleet.map((a) => a.reg).filter(Boolean);
    const current = Array.isArray(draft.assignedAircraft)
      ? draft.assignedAircraft
      : [];
    const merged = Array.from(new Set([...current, ...allRegs]));
    setDraft({ ...draft, assignedAircraft: merged });
  };

  const handleClearAircraft = () => {
    setDraft({ ...draft, assignedAircraft: [] });
  };

  const handleAddCustomAircraft = () => {
    const clean = customAcftInput.trim().toUpperCase();
    if (!clean) return;
    const current = Array.isArray(draft.assignedAircraft)
      ? draft.assignedAircraft
      : [];
    if (!current.includes(clean)) {
      setDraft({ ...draft, assignedAircraft: [...current, clean] });
    }
    setCustomAcftInput("");
  };

  const handleToggleSecondaryRole = (r) => {
    const current = Array.isArray(draft.secondaryRoles)
      ? draft.secondaryRoles
      : [];
    if (current.includes(r)) {
      setDraft({
        ...draft,
        secondaryRoles: current.filter((x) => x !== r),
      });
    } else {
      setDraft({
        ...draft,
        secondaryRoles: [...current, r],
      });
    }
  };

  const save = async () => {
    if (!editing || editing === "new" || !canEdit) return;
    if (!draft.fullName) return;

    setSyncStatus?.("syncing");
    try {
      const payload = {
        ...draft,
        assignedAircraft: Array.isArray(draft.assignedAircraft)
          ? draft.assignedAircraft
          : [],
        secondaryRoles: Array.isArray(draft.secondaryRoles)
          ? draft.secondaryRoles
          : [],
      };

      const before = crew.find((c) => c.id === editing);
      const baseAfter = {
        ...payload,
        attachments: getDocs(before),
      };
      const changes = computeRecordDiff(before || {}, baseAfter, CREW_FIELD_LABELS);
      const historyPack =
        changes.length > 0 || updateReason.trim()
          ? appendUpdateHistory({
              existingHistory: before?.updateHistory,
              user,
              sourceModule: "Crew",
              reason: updateReason,
              changes,
              actionType: "UPDATE",
            }).metaFields
          : {};
      const updated = {
        ...baseAfter,
        ...historyPack,
      };
      await crewAPI.update(editing, updated);
      setCrew(
        crew.map((c) => (c.id === editing ? { ...updated, id: editing } : c))
      );
      logSafe(user, "UPDATE", "Crew", editing, draft.fullName, {
        reason: updateReason || undefined,
      });
      notifyCrewChange(draft.fullName, "update", {
        ar: `تحديث بيانات عضو الطاقم (${draft.role || ""})`,
        en: `Updated crew member (${draft.role || ""})`,
      });

      await syncCrewToLinkedUsers({
        crewMember: { ...updated, id: editing },
        prevCrewMember: before,
        users,
        setUsers,
        currentUser: user,
        setCurrentUser: setUser,
        actorUser: user,
        syncDocs: false,
        sourceLabel: "Crew",
      });
      setEditing(null);
      setUpdateReason("");
      setSyncStatus?.("synced");
      showToast(lbl("تم تحديث بيانات الطاقم وحفظ سجل التحديثات بنجاح", "Crew data updated & history logged"), "success");
    } catch (e) {
      showToast(lbl("فشل الحفظ: ", "Save failed: ") + e.message);
      setSyncStatus?.("error");
    }
  };

  const downloadCard = async (c) => {
    if (!canCard) return;
    setBusyPdf(c.id);
    try {
      const bytes = await generateCrewCardPDF(c, companyName);
      downloadPDF(bytes, `crew-card-${c.empNo || c.id}.pdf`);
    } catch (e) {
      showToast("PDF failed: " + e.message);
    } finally {
      setBusyPdf(null);
    }
  };

  const openDocs = (c) => {
    if (!canDocsView) return;
    setDocsCrew(c);
    setDocsDraft(getDocs(c));
    setDocsUpdateReason("");
  };

  const saveDocs = async (overrideDocs = null, overrideReason = null) => {
    if (!canDocsEdit) return;
    if (!docsCrew) return;
    const nextDocsList = Array.isArray(overrideDocs) ? overrideDocs : docsDraft;
    const nextReason =
      overrideReason !== null && overrideReason !== undefined
        ? overrideReason
        : docsUpdateReason;
    setDocsSaving(true);
    try {
      const baseAfter = {
        ...docsCrew,
        attachments: nextDocsList,
        assignedAircraft: getAssignedAircrafts(docsCrew),
        secondaryRoles: getSecondaryRoles(docsCrew),
      };
      const changes = computeRecordDiff(
        { ...docsCrew, attachments: getDocs(docsCrew) },
        baseAfter,
        CREW_FIELD_LABELS
      );
      const historyPack =
        changes.length > 0 || String(nextReason || "").trim()
          ? appendUpdateHistory({
              existingHistory: docsCrew?.updateHistory,
              user,
              sourceModule: "Crew (Docs)",
              reason: nextReason,
              changes,
              actionType: "UPDATE",
            }).metaFields
          : {};
      const updated = {
        ...baseAfter,
        ...historyPack,
      };
      await crewAPI.update(docsCrew.id, updated);
      setCrew(crew.map((c) => (c.id === docsCrew.id ? { ...updated } : c)));
      await syncCrewToLinkedUsers({
        crewMember: updated,
        prevCrewMember: docsCrew,
        users,
        setUsers,
        currentUser: user,
        setCurrentUser: setUser,
        actorUser: user,
        syncDocs: true,
        sourceLabel: "Crew (Docs)",
      });
      setDocsCrew(null);
      setDocsDraft([]);
      setDocsUpdateReason("");
      showToast(lbl("تم تحديث المرفقات ومزامنتها وحفظ السجل بنجاح", "Attachments updated, synced & history logged"), "success");
    } catch (e) {
      showToast("Save failed: " + e.message, "error");
    } finally {
      setDocsSaving(false);
    }
  };

  const openCreateUser = (c) => {
    if (!canCreateUser) return;
    if (isAlreadyUser(c)) return;
    setUserDraft({
      username: suggestUsername(c),
      password: "FlightOps@2026",
      fullName: c.fullName,
      email: c.email || "",
      phone: c.phone || "",
      whatsapp: c.phone || "",
      jobTitle: c.role,
      department: "Flight Operations",
      empNo: c.empNo || "",
      base: c.base || "",
      nationality: c.nationality || "",
      dob: c.dob || "",
      gender: c.gender || "",
      passportNo: c.passportNo || "",
      passportExpiry: c.passportExpiry || "",
      hireDate: c.hireDate || "",
      contractType: c.contractType || "",
      address: c.address || "",
      emergencyContact: c.emergencyContact || "",
      emergencyPhone: c.emergencyPhone || "",
      notes: "",
      role: mapCrewRoleToUserRole(c.role),
      active: true,
      crewId: c.id,
      avatar: c.avatar || null,
      attachments: [],
      perms: [],
    });
    setCreateUserCrew(c);
  };

  const saveNewUser = async () => {
    if (!canCreateUser) return;
    if (!userDraft.username || !userDraft.password) return;

    setUserSaving(true);
    try {
      const initHist = appendUpdateHistory({
        existingHistory: [],
        user,
        sourceModule: "Crew -> Users",
        changes: [],
        actionType: "CREATE",
        noteAr: "إنشاء حساب مستخدم من سجل الطاقم",
        noteEn: "Created user account from Crew profile",
      }).metaFields;
      const createUserPayload = { ...userDraft, ...initHist, lastUpdatedSource: "Crew" };
      const created = await usersAPI.create(createUserPayload);
      const newUserObj = {
        ...createUserPayload,
        id: created?.id || "usr_" + Math.random().toString(36).substr(2, 9),
      };
      if (typeof setUsers === "function") {
        setUsers((prev) => [...(prev || []), newUserObj]);
      }
      showToast(
        `تم إنشاء المستخدم بنجاح\n\nاسم الموظف: ${userDraft.fullName}\nاسم المستخدم: ${userDraft.username}\nكلمة المرور: ${userDraft.password}`
      );
      setCreateUserCrew(null);
      setUserDraft({});
    } catch (e) {
      showToast(e.message || "حدث خطأ أثناء حفظ المستخدم");
    } finally {
      setUserSaving(false);
    }
  };

  const hasAnyAction =
    canEdit || canDocsView || canCard || canCreateUser;

  const hasActiveFilters = Boolean(
    search || roleFilter || acftFilter || statusQuickFilter !== "all"
  );

  const clearAllFilters = () => {
    setSearch("");
    setRoleFilter("");
    setAcftFilter("");
    setStatusQuickFilter("all");
  };

  const renderDocIndicator = (dateVal, labelText) => {
    const st = docStatus(dateVal);
    const tone =
      st === "expired" || st === "critical"
        ? "text-rose-600 dark:text-rose-400"
        : st === "expiring"
        ? "text-amber-600 dark:text-amber-400"
        : dateVal
        ? "text-emerald-600 dark:text-emerald-400"
        : "text-slate-400 dark:text-slate-500";
    const dot =
      st === "expired" || st === "critical"
        ? "bg-rose-500"
        : st === "expiring"
        ? "bg-amber-500"
        : dateVal
        ? "bg-emerald-500"
        : "bg-slate-400";
    return (
      <span className={`inline-flex items-center gap-1.5 font-mono tabular-nums text-[11px] font-semibold ${tone}`}>
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} />
        <span>{dateVal ? (labelText || fmtDate(dateVal)) : "—"}</span>
      </span>
    );
  };

  return (
    <div className="space-y-2 fade-in">
      {/* ═══ Modern Single-Surface Command Header & Single-Row Filters ═══ */}
      <div
        className="rounded-xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-card)",
          border: "1px solid var(--border-default)",
        }}
      >
        {/* Slim Top Title & View Bar */}
        <div
          className="px-3 py-2 flex items-center justify-between gap-2 border-b"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{ background: "var(--brand-gradient)" }}
            >
              <CrewTableIcon className="w-3.5 h-3.5 text-white" />
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <h2
                className="text-sm font-bold tracking-tight truncate"
                style={{ color: "var(--text-primary)" }}
              >
                {t.crew || "CREW STATUS"}
              </h2>
              <span
                className="text-[11px] font-mono tabular-nums font-semibold shrink-0"
                style={{ color: "var(--text-muted)" }}
              >
                · {sorted.length}/{crew.length}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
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
          </div>
        </div>

        {/* Single-Line Unified Filter Row */}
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
              placeholder={t.search || lbl("بحث بالاسم، الرقم، الطائرة...", "Search name, ID, tail...")}
              className="ps-8 h-7 text-[11px] rounded-lg"
            />
          </div>

          {/* Segmented Quick Status Filter */}
          <div
            className="inline-flex items-center p-0.5 rounded-lg shrink-0"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-default)",
            }}
          >
            {[
              { id: "all", label: t.all || lbl("الكل", "All"), count: metrics.total, dot: "var(--brand-primary)" },
              { id: "active", label: t.active || lbl("نشط", "Active"), count: metrics.active, dot: "#16a34a" },
              { id: "assigned", label: t.assignedToAcft || lbl("معيّن", "Assigned"), count: metrics.assigned, dot: "#d97706" },
              { id: "expiring", label: t.expiringSoonDocs || lbl("وثائق", "Docs"), count: metrics.expiring, dot: metrics.expiring > 0 ? "#dc2626" : "#94a3b8" },
              { id: "inactive", label: t.inactive || lbl("غير نشط", "Inactive"), count: metrics.inactive, dot: "#64748b" },
            ].map((item) => {
              const isSelected = statusQuickFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStatusQuickFilter(item.id)}
                  className="h-6 px-2 rounded-md text-[11px] font-semibold transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  style={
                    isSelected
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
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: item.dot }} />
                  <span>{item.label}</span>
                  <span
                    className="font-mono tabular-nums font-bold text-[10.5px]"
                    style={{ color: isSelected ? item.dot : "var(--text-muted)" }}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Position Select */}
          <Select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label={lbl("تصفية حسب البوزشن", "Filter by Position")}
            className="w-auto min-w-[125px] max-w-[175px] h-7 text-[11px] py-0 px-2 rounded-lg shrink-0"
          >
            <option value="">{lbl("كل البوزشن", "All Positions")}</option>
            {roleChoices.map((r) => {
              const pos = dynamicPositions.find((p) => p.key === r);
              return (
                <option key={r} value={r}>
                  {pos ? `${pos.short || ""} — ${lbl(pos.ar || pos.en || r, pos.en || pos.ar || r)}` : t[r] || r}
                </option>
              );
            })}
          </Select>

          {/* Aircraft Select */}
          <Select
            value={acftFilter}
            onChange={(e) => setAcftFilter(e.target.value)}
            className="w-auto min-w-[115px] max-w-[155px] h-7 text-[11px] py-0 px-2 rounded-lg shrink-0"
          >
            <option value="">{lbl("كل الطائرات", "All Aircraft")}</option>
            {fleet.map((a) => (
              <option key={a.id || a.reg} value={a.reg}>
                {a.reg} ({a.type})
              </option>
            ))}
          </Select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="h-7 px-2.5 rounded-lg text-[11px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 border border-rose-500/25 whitespace-nowrap shrink-0 cursor-pointer transition"
            >
              {t.clear || lbl("مسح", "Clear")}
            </button>
          )}

          {/* Sort Control pushed to trailing end on single row */}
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
              <option value="role">{t.sortRole || lbl("الدور", "Role")}</option>
              <option value="name">{t.sortName || lbl("الاسم", "Name")}</option>
              <option value="empNo">{t.sortEmpNo || lbl("الرقم الوظيفي", "Emp No")}</option>
              <option value="aircraft">{t.sortAircraft || lbl("الطائرة", "Aircraft")}</option>
              <option value="medical">{lbl("الطبية", "Medical")}</option>
              <option value="license">{lbl("الرخصة", "License")}</option>
              <option value="status">{lbl("الحالة", "Status")}</option>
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

      {/* ═══ EMPTY STATE ═══ */}
      {sorted.length === 0 && (
        <div
          className="rounded-xl py-8 px-4 text-center space-y-2"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px dashed var(--border-default)",
          }}
        >
          <User className="w-8 h-8 mx-auto opacity-35" style={{ color: "var(--text-muted)" }} />
          <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
            {hasActiveFilters
              ? lbl("لا توجد نتائج مطابقة للفلاتر المحددة", "No crew members match the active filters")
              : lbl("لا يوجد أعضاء طاقم مسجلين حالياً", "No crew members registered yet")}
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
      {sorted.length > 0 && viewMode === "cards" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2">
          {sorted.map((c) => {
            const medSt = docStatus(c.medicalExpiry);
            const licSt = docStatus(c.licenseExpiry);
            const hasCritical =
              medSt === "critical" ||
              medSt === "expired" ||
              licSt === "critical" ||
              licSt === "expired";
            const docs = getDocs(c);
            const docsN = docs.length;
            const assignedAcfts = getAssignedAircrafts(c);
            const secondary = getSecondaryRoles(c);
            const isActive = c.status === "active";

            return (
              <div
                key={c.id}
                className="rounded-xl p-2.5 flex flex-col justify-between gap-2 transition hover:border-sky-500/40"
                style={{
                  backgroundColor: "var(--bg-card)",
                  border: "1px solid var(--border-default)",
                }}
              >
                <div className="space-y-2">
                  {/* Card Top Identity Row */}
                  <div className="flex items-center gap-2">
                    <div
                      className="relative w-9 h-9 rounded-lg overflow-hidden shrink-0"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        border: "1px solid var(--border-default)",
                      }}
                    >
                      {toDisplayImageUrl(c.avatar) ? (
                        <img
                          src={toDisplayImageUrl(c.avatar)}
                          alt={c.fullName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div
                          className="w-full h-full flex items-center justify-center font-bold text-xs"
                          style={{ background: "var(--brand-gradient)", color: "white" }}
                        >
                          {initials(c.fullName)}
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <div
                          className="font-bold text-xs truncate flex items-center gap-1"
                          style={{ color: "var(--text-primary)" }}
                        >
                          <span className="truncate">{c.fullName}</span>
                          {c.role === "captain" && (
                            <CrewQualifiedIcon
                              className="w-3 h-3 shrink-0"
                              style={{ color: "var(--brand-primary)" }}
                            />
                          )}
                          {hasCritical && (
                            <CrewWarningIcon className="w-3 h-3 text-rose-500 shrink-0" />
                          )}
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold shrink-0 whitespace-nowrap ${
                            isActive
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isActive ? "bg-emerald-500" : "bg-slate-400"
                            }`}
                          />
                          {t[c.status] || c.status}
                        </span>
                      </div>

                      <div
                        className="text-[10.5px] truncate font-mono tabular-nums mt-0.5 flex items-center gap-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <span className="truncate font-sans font-medium">{t[c.role] || c.role}</span>
                        <span>·</span>
                        <span>#{c.empNo || "—"}</span>
                        {c.base && (
                          <>
                            <span>·</span>
                            <span>{c.base}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Qualified Aircraft & Secondary Roles (compact, zero empty gap) */}
                  <div className="flex flex-wrap items-center gap-1">
                    {secondary.slice(0, 2).map((r) => {
                      const pos = dynamicPositions.find((p) => p.key === r);
                      return (
                        <span
                          key={r}
                          className="inline-flex items-center px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20"
                          title={`Secondary: ${pos?.en || r}`}
                        >
                          {pos?.short || r}
                        </span>
                      );
                    })}
                    {assignedAcfts.length > 0 ? (
                      assignedAcfts.slice(0, 3).map((acft) => (
                        <span
                          key={acft}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 font-mono font-bold text-[9.5px] border border-amber-500/20"
                        >
                          {acft}
                        </span>
                      ))
                    ) : (
                      <span
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded border"
                        style={{
                          color: "var(--text-muted)",
                          backgroundColor: "var(--bg-app)",
                          borderColor: "var(--border-default)",
                        }}
                      >
                        {lbl("كامل الأسطول", "All Fleet")}
                      </span>
                    )}
                    {assignedAcfts.length > 3 && (
                      <span className="text-[9.5px] font-mono font-semibold" style={{ color: "var(--text-muted)" }}>
                        +{assignedAcfts.length - 3}
                      </span>
                    )}
                  </div>

                  {/* 2-Column Telemetry Strip (MED & LIC) */}
                  <div
                    className="grid grid-cols-2 rounded-lg border overflow-hidden divide-x text-center"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    <div className="py-1 px-1" style={{ borderColor: "var(--border-default)" }}>
                      <div className="text-[9px] font-medium uppercase" style={{ color: "var(--text-muted)" }}>
                        MED
                      </div>
                      <div
                        className={`font-mono tabular-nums text-[10.5px] font-bold ${
                          medSt === "expired" || medSt === "critical"
                            ? "text-rose-600 dark:text-rose-400"
                            : medSt === "expiring"
                            ? "text-amber-600 dark:text-amber-400"
                            : ""
                        }`}
                        style={medSt === "expired" || medSt === "critical" || medSt === "expiring" ? {} : { color: "var(--text-primary)" }}
                      >
                        {c.medicalExpiry ? fmtDate(c.medicalExpiry).slice(5) : "—"}
                      </div>
                    </div>
                    <div className="py-1 px-1" style={{ borderColor: "var(--border-default)" }}>
                      <div className="text-[9px] font-medium uppercase" style={{ color: "var(--text-muted)" }}>
                        LIC
                      </div>
                      <div
                        className={`font-mono tabular-nums text-[10.5px] font-bold ${
                          licSt === "expired" || licSt === "critical"
                            ? "text-rose-600 dark:text-rose-400"
                            : licSt === "expiring"
                            ? "text-amber-600 dark:text-amber-400"
                            : ""
                        }`}
                        style={licSt === "expired" || licSt === "critical" || licSt === "expiring" ? {} : { color: "var(--text-primary)" }}
                      >
                        {c.licenseExpiry ? fmtDate(c.licenseExpiry).slice(5) : "—"}
                      </div>
                    </div>
                  </div>

                  {c.lastUpdatedBy && (
                    <div
                      className="text-[9.5px] flex items-center justify-between gap-1 px-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span className="truncate">
                        {lbl("تحديث", "By")}: <b style={{ color: "var(--text-primary)" }}>{c.lastUpdatedBy}</b>
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        {c.lastUpdatedAt ? fmtDate(c.lastUpdatedAt).slice(2) : ""}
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
                      onClick={() => openEdit(c)}
                      className="flex-1 h-6 rounded-md bg-amber-500/12 text-amber-600 dark:text-amber-400 text-[10.5px] flex items-center justify-center gap-1 font-bold transition hover:bg-amber-500/20 cursor-pointer whitespace-nowrap"
                      title={lbl("تحديث البيانات", "Update Data")}
                    >
                      <RefreshCw className="w-3 h-3 shrink-0" />
                      <span className="truncate">{lbl("تحديث البيانات", "Update")}</span>
                    </button>
                  )}
                  {canViewHistory && (
                    <button
                      type="button"
                      onClick={() => setHistoryCrew(c)}
                      className="h-6 px-2 rounded-md bg-sky-500/12 text-sky-600 dark:text-sky-400 text-[10.5px] flex items-center justify-center gap-0.5 font-bold transition hover:bg-sky-500/20 cursor-pointer shrink-0"
                      title={lbl("سجل التحديثات", "Update History")}
                    >
                      <History className="w-3 h-3" />
                      {(c.updateHistory || []).length > 0 && (
                        <span className="font-mono tabular-nums text-[9.5px] font-bold">{(c.updateHistory || []).length}</span>
                      )}
                    </button>
                  )}
                  {canDocsView && (
                    <button
                      type="button"
                      onClick={() => openDocs(c)}
                      className="h-6 px-2 rounded-md bg-purple-500/12 text-purple-600 dark:text-purple-400 text-[10.5px] flex items-center justify-center gap-1 font-bold transition hover:bg-purple-500/20 cursor-pointer shrink-0"
                      title={t.attachments || lbl("مستندات", "Docs")}
                    >
                      <Paperclip className="w-3 h-3" />
                      {docsN > 0 && (
                        <span className="font-mono tabular-nums text-[9.5px] font-bold">{docsN}</span>
                      )}
                    </button>
                  )}
                  {canCard && (
                    <button
                      type="button"
                      onClick={() => downloadCard(c)}
                      disabled={busyPdf === c.id}
                      className="h-6 px-2 rounded-md text-[10px] flex items-center justify-center font-bold disabled:opacity-50 transition cursor-pointer shrink-0"
                      style={{
                        backgroundColor: "rgba(99, 102, 241, 0.12)",
                        color: "var(--brand-primary)",
                      }}
                      title="ID Card PDF"
                    >
                      <CrewIDCardIcon className="w-3 h-3" />
                    </button>
                  )}
                  {canCreateUser && !isAlreadyUser(c) && (
                    <button
                      type="button"
                      onClick={() => openCreateUser(c)}
                      className="h-6 px-2 rounded-md bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 text-[10px] flex items-center justify-center font-semibold transition hover:bg-indigo-500/20 cursor-pointer shrink-0"
                      title={lbl("إنشاء حساب مستخدم", "Create User Account")}
                    >
                      <UserPlus className="w-3 h-3" />
                    </button>
                  )}
                  {canCreateUser && isAlreadyUser(c) && (
                    <span
                      className="h-6 px-1.5 rounded-md bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 text-[10px] flex items-center justify-center font-bold shrink-0"
                      title={lbl("يملك حساباً", "Has Account")}
                    >
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ═══ HIGH-DENSITY TABLE VIEW ═══ */}
      {sorted.length > 0 && viewMode === "table" && (
        <div
          className="overflow-x-auto rounded-xl"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px solid var(--border-default)",
          }}
        >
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
                  { id: "name", label: t.fullName || "Full Name" },
                  { id: "role", label: t.role || "Role" },
                  { id: "aircraft", label: t.aircraft || "Aircraft" },
                  { id: "empNo", label: t.empNo || "Emp No" },
                  { id: "email", label: t.email || "Email" },
                  { id: "medical", label: lbl("الطبية", "Medical") },
                  { id: "license", label: lbl("الرخصة", "License") },
                  { id: "status", label: t.status || "Status" },
                ].map((col) => (
                  <th
                    key={col.id}
                    onClick={() =>
                      ["email"].includes(col.id) ? null : toggleSort(col.id)
                    }
                    className="px-2.5 py-2 text-start font-semibold text-[11px] whitespace-nowrap"
                    style={{
                      color: "var(--text-primary)",
                      cursor: ["email"].includes(col.id) ? "default" : "pointer",
                    }}
                  >
                    <div className="flex items-center gap-1">
                      <span>{col.label}</span>
                      {sortBy === col.id && (
                        <span style={{ color: "var(--brand-primary)" }}>
                          {sortDir === "asc" ? "↑" : "↓"}
                        </span>
                      )}
                    </div>
                  </th>
                ))}
                <th
                  className="px-2.5 py-2 text-start font-semibold text-[11px] whitespace-nowrap"
                  style={{ color: "var(--text-primary)" }}
                >
                  {lbl("ثانوي", "Secondary")}
                </th>
                <th
                  className="px-2.5 py-2 text-center font-semibold text-[11px] whitespace-nowrap"
                  style={{ color: "var(--text-primary)" }}
                >
                  {lbl("مستندات", "Docs")}
                </th>
                <th
                  className="px-2.5 py-2 text-end font-semibold text-[11px] whitespace-nowrap"
                  style={{ color: "var(--text-primary)" }}
                >
                  {t.actions || lbl("الإجراءات", "Actions")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
              {sorted.map((c, idx) => {
                const docs = getDocs(c);
                const assignedAcfts = getAssignedAircrafts(c);
                const secondary = getSecondaryRoles(c);
                const isActive = c.status === "active";
                return (
                  <tr
                    key={c.id}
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
                      className="px-2.5 py-1.5 font-semibold whitespace-nowrap"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <div className="flex items-center gap-2">
                        {toDisplayImageUrl(c.avatar) ? (
                          <img
                            src={toDisplayImageUrl(c.avatar)}
                            alt=""
                            className="w-6 h-6 rounded-md object-cover shrink-0"
                            style={{ border: "1px solid var(--border-default)" }}
                          />
                        ) : (
                          <div
                            className="w-6 h-6 rounded-md font-bold text-[10px] flex items-center justify-center shrink-0"
                            style={{ background: "var(--brand-gradient)", color: "white" }}
                          >
                            {initials(c.fullName)}
                          </div>
                        )}
                        <span className="truncate max-w-[170px]">{c.fullName}</span>
                      </div>
                    </td>
                    <td
                      className="px-2.5 py-1.5 whitespace-nowrap"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {t[c.role] || c.role}
                    </td>
                    <td className="px-2.5 py-1.5">
                      {assignedAcfts.length > 0 ? (
                        <div className="flex items-center gap-1 flex-nowrap">
                          {assignedAcfts.slice(0, 2).map((acft) => (
                            <span
                              key={acft}
                              className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 font-mono font-bold text-[10px] border border-amber-500/20 whitespace-nowrap"
                            >
                              {acft}
                            </span>
                          ))}
                          {assignedAcfts.length > 2 && (
                            <span className="text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>
                              +{assignedAcfts.length - 2}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                          {lbl("الأسطول", "All")}
                        </span>
                      )}
                    </td>
                    <td
                      className="px-2.5 py-1.5 font-mono tabular-nums text-[11px] whitespace-nowrap"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {c.empNo || "—"}
                    </td>
                    <td
                      className="px-2.5 py-1.5 text-[11px] truncate max-w-[160px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {c.email || "—"}
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      {renderDocIndicator(c.medicalExpiry)}
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      {renderDocIndicator(c.licenseExpiry)}
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                          isActive
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isActive ? "bg-emerald-500" : "bg-slate-400"
                          }`}
                        />
                        {t[c.status] || c.status}
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5">
                      {secondary.length > 0 ? (
                        <div className="flex flex-nowrap gap-1">
                          {secondary.slice(0, 2).map((r) => {
                            const pos = dynamicPositions.find((p) => p.key === r);
                            return (
                              <span
                                key={r}
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 whitespace-nowrap"
                              >
                                {pos?.short || r}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                          —
                        </span>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5 text-center whitespace-nowrap">
                      {canDocsView ? (
                        <button
                          type="button"
                          onClick={() => openDocs(c)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-500/12 text-purple-600 dark:text-purple-400 text-[11px] font-bold transition hover:bg-purple-500/20 cursor-pointer"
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
                            onClick={() => openEdit(c)}
                            className="h-6 px-2 rounded-md transition bg-amber-500/12 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            title={lbl("تحديث البيانات", "Update Data")}
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span className="hidden xl:inline">{lbl("تحديث", "Update")}</span>
                          </button>
                        )}
                        {canViewHistory && (
                          <button
                            type="button"
                            onClick={() => setHistoryCrew(c)}
                            className="h-6 px-2 rounded-md transition bg-sky-500/12 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            title={lbl("سجل التحديثات", "Update History")}
                          >
                            <History className="w-3 h-3" />
                            {(c.updateHistory || []).length > 0 && (
                              <span className="font-mono tabular-nums text-[10px]">{(c.updateHistory || []).length}</span>
                            )}
                          </button>
                        )}
                        {canCard && (
                          <button
                            type="button"
                            onClick={() => downloadCard(c)}
                            disabled={busyPdf === c.id}
                            className="h-6 w-6 rounded-md flex items-center justify-center transition hover:opacity-80 cursor-pointer"
                            style={{
                              backgroundColor: "rgba(99, 102, 241, 0.12)",
                              color: "var(--brand-primary)",
                            }}
                            title="ID Card"
                          >
                            <CrewIDCardIcon className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canCreateUser && !isAlreadyUser(c) && (
                          <button
                            type="button"
                            onClick={() => openCreateUser(c)}
                            className="h-6 w-6 rounded-md flex items-center justify-center transition bg-indigo-500/12 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 cursor-pointer"
                            title={lbl("إنشاء حساب", "Create User")}
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canCreateUser && isAlreadyUser(c) && (
                          <span
                            className="h-6 w-6 rounded-md flex items-center justify-center text-emerald-600 dark:text-emerald-400"
                            title={lbl("يملك حساباً", "Account exists")}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </span>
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
      {sorted.length > 0 && viewMode === "list" && (
        <div
          className="rounded-xl divide-y overflow-hidden"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px solid var(--border-default)",
            borderColor: "var(--border-default)",
          }}
        >
          {sorted.map((c) => {
            const docs = getDocs(c);
            const assignedAcfts = getAssignedAircrafts(c);
            const secondary = getSecondaryRoles(c);
            const isActive = c.status === "active";
            return (
              <div
                key={c.id}
                className="px-3 py-2 flex flex-wrap sm:flex-nowrap items-center gap-2.5 transition hover:bg-slate-50/80 dark:hover:bg-slate-800/35"
              >
                <div
                  className="w-8 h-8 rounded-lg overflow-hidden shrink-0"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    border: "1px solid var(--border-default)",
                  }}
                >
                  {toDisplayImageUrl(c.avatar) ? (
                    <img
                      src={toDisplayImageUrl(c.avatar)}
                      alt={c.fullName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center font-bold text-[11px]"
                      style={{ background: "var(--brand-gradient)", color: "white" }}
                    >
                      {initials(c.fullName)}
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-bold text-xs truncate" style={{ color: "var(--text-primary)" }}>
                      {c.fullName}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-semibold shrink-0 ${
                        isActive ? "text-emerald-600 dark:text-emerald-400" : "text-slate-500"
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${isActive ? "bg-emerald-500" : "bg-slate-400"}`} />
                      {t[c.status] || c.status}
                    </span>
                  </div>
                  <div
                    className="text-[11px] flex items-center gap-1.5 flex-wrap mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span className="font-mono tabular-nums">
                      {t[c.role] || c.role} · #{c.empNo || "—"} {c.base ? `· ${c.base}` : ""}
                    </span>
                    {secondary.slice(0, 2).map((r) => {
                      const pos = dynamicPositions.find((p) => p.key === r);
                      return (
                        <span
                          key={r}
                          className="font-mono font-bold text-[9.5px] px-1 py-0.2 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20"
                        >
                          {pos?.short || r}
                        </span>
                      );
                    })}
                    {assignedAcfts.slice(0, 3).map((acft) => (
                      <span
                        key={acft}
                        className="font-mono font-bold text-[9.5px] px-1 py-0.2 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                      >
                        {acft}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="hidden md:flex items-center gap-4 shrink-0 text-[11px]">
                  <div>
                    <div className="text-[9px] uppercase" style={{ color: "var(--text-muted)" }}>MED</div>
                    {renderDocIndicator(c.medicalExpiry, c.medicalExpiry ? fmtDate(c.medicalExpiry).slice(5) : "—")}
                  </div>
                  <div>
                    <div className="text-[9px] uppercase" style={{ color: "var(--text-muted)" }}>LIC</div>
                    {renderDocIndicator(c.licenseExpiry, c.licenseExpiry ? fmtDate(c.licenseExpiry).slice(5) : "—")}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      className="h-7 px-2.5 rounded-lg transition bg-amber-500/12 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-3 h-3" /> {lbl("تحديث", "Update")}
                    </button>
                  )}
                  {canViewHistory && (
                    <button
                      type="button"
                      onClick={() => setHistoryCrew(c)}
                      className="h-7 px-2 rounded-lg transition bg-sky-500/12 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      title={lbl("سجل التحديثات", "Update History")}
                    >
                      <History className="w-3 h-3" />
                      {(c.updateHistory || []).length > 0 && (
                        <span className="font-mono tabular-nums text-[10px]">{(c.updateHistory || []).length}</span>
                      )}
                    </button>
                  )}
                  {canDocsView && (
                    <button
                      type="button"
                      onClick={() => openDocs(c)}
                      className="h-7 px-2 rounded-lg bg-purple-500/12 text-purple-600 dark:text-purple-400 text-[11px] font-bold flex items-center gap-1 transition hover:bg-purple-500/20 cursor-pointer"
                      title={t.attachments || lbl("مستندات", "Docs")}
                    >
                      <Paperclip className="w-3 h-3" /> {docs.length}
                    </button>
                  )}
                  {canCard && (
                    <button
                      type="button"
                      onClick={() => downloadCard(c)}
                      className="h-7 w-7 rounded-lg flex items-center justify-center transition cursor-pointer"
                      style={{
                        backgroundColor: "rgba(99, 102, 241, 0.12)",
                        color: "var(--brand-primary)",
                      }}
                      title="ID Card PDF"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {canCreateUser && !isAlreadyUser(c) && (
                    <button
                      type="button"
                      onClick={() => openCreateUser(c)}
                      className="h-7 w-7 rounded-lg flex items-center justify-center transition bg-indigo-500/12 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 cursor-pointer"
                      title={lbl("إنشاء حساب", "Create User")}
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {canCreateUser && isAlreadyUser(c) && (
                    <span
                      className="h-7 w-7 rounded-lg flex items-center justify-center text-emerald-600 dark:text-emerald-400"
                      title={lbl("يملك حساباً", "Account exists")}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ═══ FULL-PAGE DATA UPDATE MODAL ═══ */}
      <Modal
        open={editing !== null}
        title={`${lbl("تحديث بيانات الطاقم", "Update Crew Data")}${draft.fullName ? ` — ${draft.fullName}` : ""}`}
        onClose={() => setEditing(null)}
        size="screen"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-3 py-1 rounded-md text-[11px] font-bold cursor-pointer whitespace-nowrap"
              style={{
                border: "1px solid var(--border-default)",
                color: "var(--text-muted)",
              }}
            >
              {t.cancel || lbl("إلغاء", "Cancel")}
            </button>
            <button
              type="button"
              onClick={save}
              className="px-3.5 py-1 rounded-md text-[11px] font-bold text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{
                background: "var(--brand-gradient)",
                boxShadow: "var(--shadow-sm)",
              }}
            >
              <Save className="w-3.5 h-3.5" /> {lbl("حفظ التحديث", "Save Update")}
            </button>
          </>
        }
      >
        <div className="w-full grid grid-cols-1 xl:grid-cols-12 gap-2 items-start">
          {/* Left Column: Basic Info, Licensing & Contact */}
          <div className="xl:col-span-8 space-y-2">
            {/* Basic Info */}
            <section
              className="p-2 rounded-lg border space-y-1.5"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div
                className="flex items-center justify-between gap-2 pb-1 border-b"
                style={{ borderColor: "var(--border-default)" }}
              >
                <h4
                  className="text-[11px] font-bold flex items-center gap-1.5"
                  style={{ color: "var(--text-primary)" }}
                >
                  <User className="w-3.5 h-3.5 text-sky-500" />
                  <span>{t.basicInfo || lbl("البيانات الشخصية والوظيفة", "Basic Info & Role")}</span>
                </h4>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-500 tabular-nums">
                  {draft.empNo ? `#${draft.empNo}` : lbl("تحديث", "UPDATE")}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-start gap-2.5">
                <AvatarUpload
                  compact
                  value={draft.avatar}
                  onChange={(b64) => setDraft({ ...draft, avatar: b64 })}
                  name={draft.fullName}
                />
                <div className="flex-1 w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
                  <Field compact label={t.fullName + " *"} className="col-span-2">
                    <Input
                      value={draft.fullName || ""}
                      onChange={(e) =>
                        setDraft({ ...draft, fullName: e.target.value })
                      }
                      className="h-7 text-[11px] px-2"
                    />
                  </Field>
                  <Field compact label={t.empNo}>
                    <Input
                      value={draft.empNo || ""}
                      onChange={(e) =>
                        setDraft({ ...draft, empNo: e.target.value })
                      }
                      className="font-mono h-7 text-[11px] px-2"
                    />
                  </Field>
                  <Field compact label={t.eNumber || "E-NUMBER"}>
                    <Input
                      value={draft.eNumber || ""}
                      onChange={(e) =>
                        setDraft({ ...draft, eNumber: e.target.value })
                      }
                      placeholder="2119035"
                      className="font-mono h-7 text-[11px] px-2"
                    />
                  </Field>
                  <Field compact label={t.role || "Primary Role"}>
                    <Select
                      value={draft.role || ""}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          role: e.target.value,
                          secondaryRoles: (draft.secondaryRoles || []).filter(
                            (r) => r !== e.target.value
                          ),
                        })
                      }
                      className="h-7 text-[11px] py-0 px-1.5"
                    >
                      {roleChoices.map((r) => {
                        const pos = dynamicPositions.find((p) => p.key === r);
                        return (
                          <option key={r} value={r}>
                            {pos
                              ? `${pos.short || ""} — ${lbl(pos.ar || pos.en || r, pos.en || pos.ar || r)}`
                              : t[r] || r}
                          </option>
                        );
                      })}
                      {draft.role && !roleChoices.includes(draft.role) && (
                        <option value={draft.role}>{t[draft.role] || draft.role}</option>
                      )}
                    </Select>
                  </Field>
                  <Field compact label={t.status}>
                    <Select
                      value={draft.status || "active"}
                      onChange={(e) =>
                        setDraft({ ...draft, status: e.target.value })
                      }
                      className="h-7 text-[11px] py-0 px-1.5"
                    >
                      <option value="active">{t.active || "Active"}</option>
                      <option value="inactive">{t.inactive || "Inactive"}</option>
                    </Select>
                  </Field>
                  <Field compact label={t.base}>
                    <Input
                      value={draft.base || ""}
                      onChange={(e) => setDraft({ ...draft, base: e.target.value })}
                      className="font-mono h-7 text-[11px] px-2"
                    />
                  </Field>
                  <Field compact label={t.nationality}>
                    <Input
                      value={draft.nationality || ""}
                      onChange={(e) =>
                        setDraft({ ...draft, nationality: e.target.value })
                      }
                      className="h-7 text-[11px] px-2"
                    />
                  </Field>
                  <Field compact label={t.dob}>
                    <Input
                      type="date"
                      value={draft.dob || ""}
                      onChange={(e) => setDraft({ ...draft, dob: e.target.value })}
                      className="h-7 text-[11px] px-1.5 font-mono"
                    />
                  </Field>
                  <Field compact label={t.gender}>
                    <Select
                      value={draft.gender || "male"}
                      onChange={(e) =>
                        setDraft({ ...draft, gender: e.target.value })
                      }
                      className="h-7 text-[11px] py-0 px-1.5"
                    >
                      <option value="male">{t.male || "Male"}</option>
                      <option value="female">{t.female || "Female"}</option>
                    </Select>
                  </Field>
                </div>
              </div>
            </section>

            {/* Licensing, Medical & Passport */}
            <section
              className="p-2 rounded-lg border space-y-1.5"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <h4
                className="text-[11px] font-bold pb-1 border-b flex items-center gap-1.5"
                style={{ color: "var(--text-primary)", borderColor: "var(--border-default)" }}
              >
                <IdCard className="w-3.5 h-3.5 text-emerald-500" />
                <span>{t.licensing || lbl("التراخيص والطبية والجواز", "Licensing, Medical & Passport")}</span>
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                <Field compact label={t.licenseNo}>
                  <Input
                    value={draft.licenseNo || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, licenseNo: e.target.value })
                    }
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field compact label={lbl("نوع الرخصة", "License Type")}>
                  <Input
                    value={draft.licenseType || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, licenseType: e.target.value })
                    }
                    placeholder="ATPL / CPL / Cabin..."
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field
                  compact
                  label={t.licenseExpiry}
                  rightHint={(() => {
                    const d = daysUntil(draft.licenseExpiry);
                    if (d == null) return null;
                    return (
                      <span className={d < 0 ? "text-rose-500 font-bold" : d <= 30 ? "text-amber-500 font-bold" : "text-emerald-500"}>
                        {d < 0 ? `${Math.abs(d)}d EXP` : `${d}d`}
                      </span>
                    );
                  })()}
                >
                  <Input
                    type="date"
                    value={draft.licenseExpiry || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, licenseExpiry: e.target.value })
                    }
                    className="h-7 text-[11px] px-1.5 font-mono"
                  />
                </Field>
                <Field compact label={lbl("الفئة الطبية", "Medical Class")}>
                  <Input
                    value={draft.medicalClass || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, medicalClass: e.target.value })
                    }
                    placeholder="Class 1 / Class 2"
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field
                  compact
                  label={t.medicalExpiry}
                  rightHint={(() => {
                    const d = daysUntil(draft.medicalExpiry);
                    if (d == null) return null;
                    return (
                      <span className={d < 0 ? "text-rose-500 font-bold" : d <= 30 ? "text-amber-500 font-bold" : "text-emerald-500"}>
                        {d < 0 ? `${Math.abs(d)}d EXP` : `${d}d`}
                      </span>
                    );
                  })()}
                >
                  <Input
                    type="date"
                    value={draft.medicalExpiry || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, medicalExpiry: e.target.value })
                    }
                    className="h-7 text-[11px] px-1.5 font-mono"
                  />
                </Field>
                <Field compact label={t.passportNo}>
                  <Input
                    value={draft.passportNo || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, passportNo: e.target.value })
                    }
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field
                  compact
                  label={t.passportExpiry}
                  rightHint={(() => {
                    const d = daysUntil(draft.passportExpiry);
                    if (d == null) return null;
                    return (
                      <span className={d < 0 ? "text-rose-500 font-bold" : d <= 60 ? "text-amber-500 font-bold" : "text-emerald-500"}>
                        {d < 0 ? `${Math.abs(d)}d EXP` : `${d}d`}
                      </span>
                    );
                  })()}
                >
                  <Input
                    type="date"
                    value={draft.passportExpiry || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, passportExpiry: e.target.value })
                    }
                    className="h-7 text-[11px] px-1.5 font-mono"
                  />
                </Field>
              </div>
            </section>

            {/* Contact, HR & Emergency */}
            <section
              className="p-2 rounded-lg border space-y-1.5"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <h4
                className="text-[11px] font-bold pb-1 border-b flex items-center gap-1.5"
                style={{ color: "var(--text-primary)", borderColor: "var(--border-default)" }}
              >
                <Phone className="w-3.5 h-3.5 text-purple-500" />
                <span>{t.contact || lbl("بيانات الاتصال والطوارئ والتعاقد", "Contact, Emergency & HR")}</span>
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                <Field compact label={t.email}>
                  <Input
                    type="email"
                    value={draft.email || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, email: e.target.value })
                    }
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field compact label={t.phone}>
                  <Input
                    value={draft.phone || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, phone: e.target.value })
                    }
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field compact label={lbl("جهة اتصال الطوارئ", "Emergency Contact")}>
                  <Input
                    value={draft.emergencyContact || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, emergencyContact: e.target.value })
                    }
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field compact label={lbl("هاتف الطوارئ", "Emergency Phone")}>
                  <Input
                    value={draft.emergencyPhone || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, emergencyPhone: e.target.value })
                    }
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field compact label={lbl("نوع العقد", "Contract Type")}>
                  <Select
                    value={draft.contractType || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, contractType: e.target.value })
                    }
                    className="h-7 text-[11px] py-0 px-1.5"
                  >
                    <option value="">—</option>
                    <option value="Full-Time">{lbl("دوام كامل", "Full-Time")}</option>
                    <option value="Contract">{lbl("عقد مؤقت", "Contract")}</option>
                    <option value="Freelance">{lbl("مستقل", "Freelance")}</option>
                  </Select>
                </Field>
                <Field compact label={lbl("تاريخ التعيين", "Hire Date")}>
                  <Input
                    type="date"
                    value={draft.hireDate || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, hireDate: e.target.value })
                    }
                    className="h-7 text-[11px] px-1.5 font-mono"
                  />
                </Field>
                <Field compact label={lbl("العنوان", "Address")}>
                  <Input
                    value={draft.address || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, address: e.target.value })
                    }
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field compact label={lbl("ملاحظات", "Notes")}>
                  <Input
                    value={draft.notes || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, notes: e.target.value })
                    }
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
              </div>
            </section>
          </div>

          {/* Right Column: Multi-Aircraft Assignment, Secondary Roles & Update Reason */}
          <div className="xl:col-span-4 space-y-2">
            {/* Multi-Aircraft Assignment */}
            <section
              className="p-2 rounded-lg space-y-1.5"
              style={{
                backgroundColor: "rgba(245, 158, 11, 0.06)",
                border: "1px solid rgba(245, 158, 11, 0.3)",
              }}
            >
              <div className="flex items-center justify-between gap-1.5 pb-1 border-b" style={{ borderColor: "rgba(245, 158, 11, 0.2)" }}>
                <h4
                  className="text-[11px] font-bold flex items-center gap-1.5"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Plane className="w-3.5 h-3.5 text-amber-500" />
                  <span>{t.assignedAircraftMulti || lbl("الطائرات المؤهل لها", "Qualified Aircraft")}</span>
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-amber-500/20 text-amber-500 font-mono tabular-nums">
                    {(draft.assignedAircraft || []).length}
                  </span>
                </h4>

                <div className="flex items-center gap-1 text-[10px]">
                  <button
                    type="button"
                    onClick={handleSelectAllFleet}
                    className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 font-bold border border-amber-500/30 hover:bg-amber-500/25 cursor-pointer whitespace-nowrap"
                  >
                    {t.selectAllFleet || lbl("الكل", "All")}
                  </button>
                  <button
                    type="button"
                    onClick={handleClearAircraft}
                    className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-500 font-bold border border-rose-500/30 hover:bg-rose-500/20 cursor-pointer whitespace-nowrap"
                  >
                    {t.clearSelection || lbl("مسح", "Clear")}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1">
                {fleet.map((a) => {
                  const isSelected = (draft.assignedAircraft || []).includes(a.reg);
                  return (
                    <button
                      key={a.id || a.reg}
                      type="button"
                      title={a.type || a.reg}
                      onClick={() => handleToggleAircraft(a.reg)}
                      className="flex items-center justify-between gap-1 px-1.5 py-1 rounded border text-start transition cursor-pointer"
                      style={{
                        backgroundColor: isSelected
                          ? "rgba(245, 158, 11, 0.16)"
                          : "var(--bg-card)",
                        borderColor: isSelected
                          ? "#f59e0b"
                          : "var(--border-default)",
                      }}
                    >
                      <span
                        className="font-mono font-bold text-[10.5px] truncate"
                        style={{
                          color: isSelected ? "#f59e0b" : "var(--text-primary)",
                        }}
                      >
                        {a.reg}
                      </span>
                      {isSelected && <Check className="w-3 h-3 text-amber-500 shrink-0" />}
                    </button>
                  );
                })}
                {(draft.assignedAircraft || [])
                  .filter((reg) => !fleet.some((f) => f.reg === reg))
                  .map((reg) => (
                    <button
                      key={reg}
                      type="button"
                      onClick={() => handleToggleAircraft(reg)}
                      className="flex items-center justify-between gap-1 px-1.5 py-1 rounded border text-start cursor-pointer"
                      style={{
                        backgroundColor: "rgba(245, 158, 11, 0.16)",
                        borderColor: "#f59e0b",
                      }}
                    >
                      <span className="font-mono font-bold text-[10.5px] truncate text-amber-500">
                        {reg}
                      </span>
                      <Check className="w-3 h-3 text-amber-500 shrink-0" />
                    </button>
                  ))}
              </div>

              <div className="flex gap-1 items-center pt-0.5">
                <Input
                  value={customAcftInput}
                  onChange={(e) =>
                    setCustomAcftInput(e.target.value.toUpperCase())
                  }
                  placeholder={
                    t.customAircraftPlaceholder ||
                    lbl("إضافة تسجيل آخر (5A-XXX)...", "Custom reg (5A-XXX)...")
                  }
                  className="h-7 text-[11px] px-2 font-mono"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomAircraft();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={handleAddCustomAircraft}
                  className="px-2.5 h-7 rounded text-[10.5px] font-bold text-white transition cursor-pointer whitespace-nowrap shrink-0"
                  style={{ backgroundColor: "var(--brand-primary)" }}
                >
                  + {t.add || lbl("إضافة", "Add")}
                </button>
              </div>
            </section>

            {/* Secondary Roles */}
            <section
              className="p-2 rounded-lg space-y-1.5"
              style={{
                backgroundColor: "rgba(99, 102, 241, 0.06)",
                border: "1px solid rgba(99, 102, 241, 0.3)",
              }}
            >
              <div className="flex items-center justify-between gap-1.5 pb-1 border-b" style={{ borderColor: "rgba(99, 102, 241, 0.2)" }}>
                <h5
                  className="text-[11px] font-bold flex items-center gap-1.5"
                  style={{ color: "var(--brand-primary)" }}
                >
                  <Target className="w-3.5 h-3.5" />
                  <span>{t.secondaryRoles || lbl("الأدوار الإضافية", "Secondary Roles")}</span>
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-indigo-500/20 text-indigo-400 font-mono tabular-nums">
                    {(draft.secondaryRoles || []).length}
                  </span>
                </h5>
                {(draft.secondaryRoles || []).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, secondaryRoles: [] })}
                    className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30 text-[10px] font-bold hover:bg-rose-500/25 transition cursor-pointer whitespace-nowrap"
                  >
                    {lbl("مسح", "Clear")}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                {roleChoices
                  .filter((r) => r !== draft.role)
                  .map((r) => {
                    const pos = dynamicPositions.find((p) => p.key === r);
                    const isSelected = (draft.secondaryRoles || []).includes(r);
                    return (
                      <button
                        key={r}
                        type="button"
                        title={pos?.en || t[r] || r}
                        onClick={() => handleToggleSecondaryRole(r)}
                        className="flex items-center justify-between gap-1 px-1.5 py-1 rounded border text-start transition cursor-pointer"
                        style={{
                          backgroundColor: isSelected
                            ? "rgba(99, 102, 241, 0.15)"
                            : "var(--bg-card)",
                          borderColor: isSelected
                            ? "var(--brand-primary)"
                            : "var(--border-default)",
                          color: isSelected
                            ? "var(--brand-primary)"
                            : "var(--text-primary)",
                        }}
                      >
                        <span className="font-mono font-bold text-[10.5px] truncate">
                          {pos?.short || pos?.en || t[r] || r}
                        </span>
                        {isSelected && <Check className="w-3 h-3 shrink-0" />}
                      </button>
                    );
                  })}
              </div>
            </section>

            {/* Update Reason */}
            <section
              className="p-2 rounded-lg border"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <Field compact label={lbl("سبب / ملاحظة التحديث (اختياري — يُحفظ في السجل)", "Update Reason / Note (Optional — logged)")}>
                <Input
                  value={updateReason}
                  onChange={(e) => setUpdateReason(e.target.value)}
                  placeholder={lbl("مثال: تجديد الفحص الطبي أو ترقية الطراز", "e.g. Medical renewal or type qualification")}
                  className="h-7 text-[11px] px-2"
                />
              </Field>
            </section>
          </div>
        </div>
      </Modal>

      {/* ═══ FULL-SCREEN CREW DOCS WORKSPACE ═══ */}
      <FullScreenDocumentManager
        open={!!docsCrew}
        onClose={() => {
          setDocsCrew(null);
          setDocsDraft([]);
          setDocsUpdateReason("");
        }}
        title={
          docsCrew
            ? `${lbl("مستندات ومرفقات عضو الطاقم", "Crew Documents & Attachments")} — ${docsCrew.fullName}`
            : ""
        }
        subtitle={
          docsCrew
            ? `${t[docsCrew.role] || docsCrew.role}${docsCrew.empNo ? ` · #${docsCrew.empNo}` : ""}${docsCrew.base ? ` · ${docsCrew.base}` : ""}`
            : ""
        }
        entityType="crew"
        docs={docsDraft}
        canEdit={canDocsEdit}
        canDownload={canDocsDownload}
        saving={docsSaving}
        folder="crew-docs"
        reason={docsUpdateReason}
        onChangeReason={setDocsUpdateReason}
        onSave={({ docs: nextDocs, reason: nextReason }) =>
          saveDocs(nextDocs, nextReason)
        }
      />

      {/* ═══ CREATE USER MODAL ═══ */}
      <Modal
        open={!!createUserCrew}
        title={`Create User — ${createUserCrew?.fullName || ""}`}
        onClose={() => setCreateUserCrew(null)}
        wide
        footer={
          <>
            <button
              onClick={() => setCreateUserCrew(null)}
              className="px-4 py-2 rounded-lg text-sm font-bold"
              style={{
                border: "1px solid var(--border-default)",
                color: "var(--text-muted)",
              }}
            >
              {t.cancel}
            </button>
            <button
              onClick={saveNewUser}
              disabled={userSaving}
              className="px-4 py-2 rounded-lg text-sm font-bold text-white disabled:opacity-50"
              style={{
                background: "var(--brand-gradient)",
                boxShadow: "var(--shadow-md)",
              }}
            >
              {userSaving ? "…" : "Create User"}
            </button>
          </>
        }
      >
        <div className="space-y-5">
          <div
            className="p-3 rounded-lg flex items-center gap-3"
            style={{
              backgroundColor: "var(--bg-app)",
              border: "1px solid var(--border-default)",
            }}
          >
            <div
              className="w-8 h-8 rounded-full overflow-hidden flex-shrink-0"
              style={{
                backgroundColor: "var(--bg-card)",
                border: "1px solid var(--border-default)",
              }}
            >
              {toDisplayImageUrl(createUserCrew?.avatar) ? (
                <img
                  src={toDisplayImageUrl(createUserCrew.avatar)}
                  alt=""
                  className="w-full h-full object-cover"
                />
              ) : (
                <User
                  className="w-full h-full p-1.5"
                  style={{ color: "var(--text-muted)" }}
                />
              )}
            </div>
            <div className="flex-1">
              <div
                className="font-bold"
                style={{ color: "var(--text-primary)" }}
              >
                {createUserCrew?.fullName}
              </div>
              <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                {t[createUserCrew?.role]} · {createUserCrew?.empNo}
              </div>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            <Field label={t.username + " *"}>
              <Input
                value={userDraft.username || ""}
                onChange={(e) =>
                  setUserDraft({
                    ...userDraft,
                    username: e.target.value.toLowerCase().replace(/\s+/g, ""),
                  })
                }
              />
            </Field>
            <Field label={t.assignPassword + " *"}>
              <Input
                value={userDraft.password || ""}
                onChange={(e) =>
                  setUserDraft({ ...userDraft, password: e.target.value })
                }
              />
            </Field>
            <Field label={t.role}>
              <Select
                value={userDraft.role || "crewMember"}
                onChange={(e) =>
                  setUserDraft({ ...userDraft, role: e.target.value })
                }
              >
                <option value="superAdmin">Super Admin</option>
                <option value="dispatcher">Dispatcher</option>
                <option value="captain">Captain</option>
                <option value="camo">CAMO</option>
                <option value="crewMember">Crew Member</option>
              </Select>
            </Field>
            <Field label={lbl("القسم", "Department")}>
              <Input
                value={userDraft.department || ""}
                onChange={(e) =>
                  setUserDraft({ ...userDraft, department: e.target.value })
                }
              />
            </Field>
            <Field label={lbl("الرقم الوظيفي", "Employee No")}>
              <Input
                className="font-mono"
                value={userDraft.empNo || ""}
                onChange={(e) =>
                  setUserDraft({ ...userDraft, empNo: e.target.value })
                }
              />
            </Field>
            <Field label={lbl("المحطة / القاعدة", "Base")}>
              <Input
                className="font-mono uppercase"
                value={userDraft.base || ""}
                onChange={(e) =>
                  setUserDraft({ ...userDraft, base: e.target.value.toUpperCase() })
                }
              />
            </Field>
            <Field label={t.email}>
              <Input
                type="email"
                value={userDraft.email || ""}
                onChange={(e) =>
                  setUserDraft({ ...userDraft, email: e.target.value })
                }
              />
            </Field>
            <Field label={t.phone}>
              <Input
                className="font-mono"
                value={userDraft.phone || ""}
                onChange={(e) =>
                  setUserDraft({ ...userDraft, phone: e.target.value })
                }
              />
            </Field>
            <Field label={lbl("ملاحظات", "Notes")}>
              <Input
                value={userDraft.notes || ""}
                onChange={(e) =>
                  setUserDraft({ ...userDraft, notes: e.target.value })
                }
              />
            </Field>
          </div>
          <div
            className="p-3 rounded-lg"
            style={{
              backgroundColor: "rgba(245, 158, 11, 0.15)",
              border: "1px solid rgba(245, 158, 11, 0.4)",
            }}
          >
            <div className="text-[10px] font-bold text-amber-400 uppercase mb-1">
              ⚠️ بيانات الدخول
            </div>
            <div className="text-sm font-mono text-amber-300 space-y-1">
              <div>
                <b>Username:</b> {userDraft.username || "—"}
              </div>
              <div>
                <b>Password:</b> {userDraft.password || "—"}
              </div>
              <div>
                <b>Role:</b> {userDraft.role || "—"}
              </div>
            </div>
          </div>
        </div>
      </Modal>

      {/* ═══ CREW UPDATE HISTORY MODAL ═══ */}
      <UpdateHistoryModal
        open={!!historyCrew}
        onClose={() => setHistoryCrew(null)}
        title={`${lbl("سجل تحديثات عضو الطاقم", "Crew Update History")} — ${historyCrew?.fullName || ""}`}
        subtitle={historyCrew ? `${t[historyCrew.role] || historyCrew.role || ""} ${historyCrew.empNo ? `· #${historyCrew.empNo}` : ""}` : ""}
        record={historyCrew}
      />
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
 * READ-ONLY DOCS LIST
 * ═══════════════════════════════════════════════════════════ */
function ReadOnlyDocsList({ docs = [], canDownload = false }) {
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
        <div>{lbl("لا توجد مستندات", "No documents")}</div>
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
            key={idx}
            className="flex flex-wrap items-center gap-3 p-3 rounded-lg border"
            style={{ backgroundColor: cardBg, borderColor: cardBorder }}
          >
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{
                backgroundColor: "rgba(168, 85, 247, 0.15)",
              }}
            >
              <Paperclip className="w-4 h-4" style={{ color: "#a855f7" }} />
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
            {canDownload && url ? (
              <a
                href={url}
                download={name}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition"
                style={{
                  backgroundColor: "rgba(99, 102, 241, 0.15)",
                  color: "var(--brand-primary)",
                }}
              >
                <FileDown className="w-3.5 h-3.5" /> {t.download || lbl("تحميل", "Download")}
              </a>
            ) : (
              <span
                className="text-[10px] italic"
                style={{ color: "var(--text-muted)" }}
              >
                {t.noDownloadPerm || lbl("بدون تحميل", "No download")}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default Crew;
