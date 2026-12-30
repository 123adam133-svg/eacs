/* ═══════════════════════════════════════════════════════════
 * SETTINGS CREW MASTER MANAGER (ADD / EDIT / DELETE + EXTENDED PROFILES)
 * Master personnel registry stored in Google Sheets (Crew + Users sync)
 * Main Navbar Crew tab is restricted to Read & Operational Edit/Update.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo } from "react";
import {
  Users,
  Plus,
  Edit2,
  Trash2,
  Search,
  Save,
  Paperclip,
  Lock,
  Check,
  Plane,
  UserCheck,
  User,
  IdCard,
  Phone,
  History,
  RefreshCw,
} from "lucide-react";
import { useT, useAuth, useBiText } from "../contexts";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";
import { Field } from "./ui/Field";
import { Modal } from "./ui/Modal";
import { Badge } from "./ui/Badge";
import { AvatarUpload } from "./AvatarUpload";
import { FullScreenDocumentManager } from "./FullScreenDocumentManager";
import { UpdateHistoryModal } from "./UpdateHistoryModal";
import { syncCrewToLinkedUsers } from "../utils/crewUserSync";
import { crewAPI, usersAPI, toDisplayImageUrl } from "../api";
import { showToast, confirmAction } from "../utils/dialog";
import { logSafe } from "../utils/audit";
import { notifyCrewChange } from "../utils/notifications";
import { docStatus, fmtDate, initials } from "../utils/helpers";
import { getPositionOptions } from "../config/constants";
import { can as checkPerm } from "../config/permissions";
import { getAssignedAircrafts, getSecondaryRoles } from "../modules/Crew";
import {
  CREW_FIELD_LABELS,
  computeRecordDiff,
  appendUpdateHistory,
} from "../utils/updateHistory";

const cardStyle = {
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-default)",
};

const emptyCrewDraft = () => ({
  fullName: "",
  role: "captain",
  secondaryRoles: [],
  empNo: "",
  eNumber: "",
  email: "",
  phone: "",
  nationality: "",
  dob: "",
  gender: "male",
  base: "",
  assignedAircraft: [],
  licenseNo: "",
  licenseType: "",
  licenseExpiry: "",
  medicalClass: "Class 1",
  medicalExpiry: "",
  passportNo: "",
  passportExpiry: "",
  hireDate: "",
  contractType: "Full-Time",
  emergencyContact: "",
  emergencyPhone: "",
  address: "",
  notes: "",
  ftl28: 0,
  avatar: null,
  status: "active",
  attachments: [],
});

export function SettingsCrewManager({
  crew = [],
  setCrew,
  fleet = [],
  users = [],
  setUsers,
  settings = {},
  setSyncStatus,
}) {
  const t = useT();
  const { user, setUser } = useAuth();
  const lbl = useBiText();

  const canManage =
    checkPerm(user, "settings.crew_manage") ||
    checkPerm(user, "crew.create") ||
    checkPerm(user, "crew.delete") ||
    checkPerm(user, "settings.edit");

  const canCreate = canManage || checkPerm(user, "crew.create");
  const canEdit = canManage || checkPerm(user, "crew.edit");
  const canDelete = canManage || checkPerm(user, "crew.delete");
  const canDocsEdit = canManage || checkPerm(user, "crew.docs_edit");
  const canViewHistory = checkPerm(user, "crew.history");

  const dynamicPositions = useMemo(() => getPositionOptions(settings), [settings]);
  const roleChoices = useMemo(
    () => dynamicPositions.map((p) => p.key).filter(Boolean),
    [dynamicPositions]
  );

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(emptyCrewDraft);
  const [updateReason, setUpdateReason] = useState("");
  const [historyCrew, setHistoryCrew] = useState(null);
  const [customAcftInput, setCustomAcftInput] = useState("");
  const [saving, setSaving] = useState(false);

  const [docsCrew, setDocsCrew] = useState(null);
  const [docsDraft, setDocsDraft] = useState([]);
  const [docsUpdateReason, setDocsUpdateReason] = useState("");
  const [docsSaving, setDocsSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (crew || []).filter((c) => {
      const assigned = getAssignedAircrafts(c);
      const sec = getSecondaryRoles(c);
      const hay = `${c.fullName || ""} ${c.empNo || ""} ${c.eNumber || ""} ${c.email || ""} ${c.phone || ""} ${c.licenseNo || ""} ${c.base || ""} ${assigned.join(" ")}`.toLowerCase();
      const mQ = !q || hay.includes(q);
      const mR = !roleFilter || c.role === roleFilter || sec.includes(roleFilter);
      return mQ && mR;
    });
  }, [crew, search, roleFilter]);

  const openNew = () => {
    if (!canCreate) {
      showToast(lbl("لا توجد صلاحية إضافة عضو طاقم", "No permission to add crew member"), "warning");
      return;
    }
    setUpdateReason("");
    setDraft(emptyCrewDraft());
    setCustomAcftInput("");
    setEditing("new");
  };

  const openEdit = (c) => {
    if (!canEdit) {
      showToast(lbl("لا توجد صلاحية تحديث عضو الطاقم", "No permission to update crew member"), "warning");
      return;
    }
    setUpdateReason("");
    setDraft({
      ...emptyCrewDraft(),
      ...c,
      assignedAircraft: getAssignedAircrafts(c),
      secondaryRoles: getSecondaryRoles(c),
      dob: c.dob ? String(c.dob).slice(0, 10) : "",
      hireDate: c.hireDate ? String(c.hireDate).slice(0, 10) : "",
      licenseExpiry: c.licenseExpiry ? String(c.licenseExpiry).slice(0, 10) : "",
      medicalExpiry: c.medicalExpiry ? String(c.medicalExpiry).slice(0, 10) : "",
      passportExpiry: c.passportExpiry ? String(c.passportExpiry).slice(0, 10) : "",
    });
    setCustomAcftInput("");
    setEditing(c.id);
  };

  const toggleAcft = (reg) => {
    const cur = Array.isArray(draft.assignedAircraft) ? draft.assignedAircraft : [];
    setDraft({
      ...draft,
      assignedAircraft: cur.includes(reg) ? cur.filter((x) => x !== reg) : [...cur, reg],
    });
  };

  const toggleSecRole = (r) => {
    const cur = Array.isArray(draft.secondaryRoles) ? draft.secondaryRoles : [];
    setDraft({
      ...draft,
      secondaryRoles: cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r],
    });
  };

  const addCustomAcft = () => {
    const clean = customAcftInput.trim().toUpperCase();
    if (!clean) return;
    const cur = Array.isArray(draft.assignedAircraft) ? draft.assignedAircraft : [];
    if (!cur.includes(clean)) {
      setDraft({ ...draft, assignedAircraft: [...cur, clean] });
    }
    setCustomAcftInput("");
  };

  const saveMember = async () => {
    if (editing === "new" && !canCreate) return;
    if (editing !== "new" && !canEdit) return;
    if (!String(draft.fullName || "").trim()) {
      showToast(lbl("يرجى إدخال الاسم الكامل", "Please enter full name"), "warning");
      return;
    }

    setSaving(true);
    setSyncStatus?.("syncing");
    try {
      const payload = {
        ...draft,
        assignedAircraft: Array.isArray(draft.assignedAircraft) ? draft.assignedAircraft : [],
        secondaryRoles: Array.isArray(draft.secondaryRoles) ? draft.secondaryRoles : [],
      };

      if (editing === "new") {
        const initHist = appendUpdateHistory({
          existingHistory: [],
          user,
          sourceModule: "Settings:Crew",
          reason: updateReason,
          changes: [],
          actionType: "CREATE",
          noteAr: "تسجيل عضو طاقم جديد",
          noteEn: "Registered new crew member",
        }).metaFields;
        const createPayload = { ...payload, ...initHist, attachments: [] };
        const created = await crewAPI.create(createPayload);
        setCrew([
          ...(crew || []),
          {
            ...createPayload,
            id: created.id,
          },
        ]);
        logSafe(user, "CREATE", "Settings:Crew", created.id, payload.fullName, {});
        notifyCrewChange(payload.fullName, "create", {
          ar: `إضافة عضو طاقم جديد (${payload.role || ""})`,
          en: `Added new crew member (${payload.role || ""})`,
        });
        showToast(lbl("تم إضافة عضو الطاقم بنجاح", "Crew member added successfully"), "success");
      } else {
        const before = (crew || []).find((c) => c.id === editing);
        const baseAfter = {
          ...payload,
          attachments: before?.attachments || [],
        };
        const changes = computeRecordDiff(before || {}, baseAfter, CREW_FIELD_LABELS);
        const historyPack =
          changes.length > 0 || updateReason.trim()
            ? appendUpdateHistory({
                existingHistory: before?.updateHistory,
                user,
                sourceModule: "Settings:Crew",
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
        setCrew((crew || []).map((c) => (c.id === editing ? { ...updated, id: editing } : c)));
        logSafe(user, "UPDATE", "Settings:Crew", editing, payload.fullName, {
          reason: updateReason || undefined,
        });
        notifyCrewChange(payload.fullName, "update", {
          ar: `تحديث بيانات عضو الطاقم (${payload.role || ""})`,
          en: `Updated crew member profile (${payload.role || ""})`,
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
          sourceLabel: "Settings:Crew",
        });
        showToast(lbl("تم تحديث بيانات الطاقم وحفظ السجل بنجاح", "Crew data updated & history logged"), "success");
      }
      setEditing(null);
      setUpdateReason("");
      setSyncStatus?.("synced");
    } catch (e) {
      setSyncStatus?.("error");
      showToast((lbl("فشل الحفظ", "Save failed")) + ": " + e.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const removeMember = async (c) => {
    if (!canDelete) {
      showToast(lbl("لا توجد صلاحية حذف عضو الطاقم", "No permission to delete crew member"), "warning");
      return;
    }
    const ok = await confirmAction(
      `${lbl("هل تريد حذف عضو الطاقم نهائياً؟", "Permanently delete crew member?")} (${c.fullName})`
    );
    if (!ok) return;
    setSyncStatus?.("syncing");
    try {
      await crewAPI.remove(c.id);
      setCrew((crew || []).filter((m) => m.id !== c.id));
      logSafe(user, "DELETE", "Settings:Crew", c.id, c.fullName || "", {});
      notifyCrewChange(c.fullName || "", "delete", {
        ar: "تم حذف عضو الطاقم من المنظومة",
        en: "Crew member removed from system",
      });
      setSyncStatus?.("synced");
      showToast(lbl("تم حذف عضو الطاقم بنجاح", "Crew member deleted"), "success");
    } catch (e) {
      setSyncStatus?.("error");
      showToast((lbl("فشل الحذف", "Delete failed")) + ": " + e.message, "error");
    }
  };

  const openDocs = (c) => {
    setDocsCrew(c);
    setDocsDraft(Array.isArray(c.attachments) ? c.attachments : []);
    setDocsUpdateReason("");
  };

  const saveDocs = async (overrideDocs = null, overrideReason = null) => {
    if (!canDocsEdit || !docsCrew) return;
    const nextDocsList = Array.isArray(overrideDocs) ? overrideDocs : docsDraft;
    const nextReason =
      overrideReason !== null && overrideReason !== undefined
        ? overrideReason
        : docsUpdateReason;
    setDocsSaving(true);
    setSyncStatus?.("syncing");
    try {
      const baseAfter = {
        ...docsCrew,
        attachments: nextDocsList,
        assignedAircraft: getAssignedAircrafts(docsCrew),
        secondaryRoles: getSecondaryRoles(docsCrew),
      };
      const changes = computeRecordDiff(docsCrew, baseAfter, CREW_FIELD_LABELS);
      const historyPack =
        changes.length > 0 || String(nextReason || "").trim()
          ? appendUpdateHistory({
              existingHistory: docsCrew?.updateHistory,
              user,
              sourceModule: "Settings:Crew (Docs)",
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
      setCrew((crew || []).map((c) => (c.id === docsCrew.id ? { ...updated } : c)));
      await syncCrewToLinkedUsers({
        crewMember: updated,
        prevCrewMember: docsCrew,
        users,
        setUsers,
        currentUser: user,
        setCurrentUser: setUser,
        actorUser: user,
        syncDocs: true,
        sourceLabel: "Settings:Crew (Docs)",
      });
      setDocsCrew(null);
      setDocsDraft([]);
      setDocsUpdateReason("");
      setSyncStatus?.("synced");
      showToast(lbl("تم تحديث مرفقات الطاقم ومزامنتها وحفظ السجل", "Crew attachments updated, synced & logged"), "success");
    } catch (e) {
      setSyncStatus?.("error");
      showToast(e.message, "error");
    } finally {
      setDocsSaving(false);
    }
  };

  const expiryBadgeColor = (d) => {
    const st = docStatus(d);
    if (st === "expired") return "#ef4444";
    if (st === "critical" || st === "expiring") return "#f59e0b";
    return d ? "#10b981" : "var(--text-muted)";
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
            style={{ backgroundColor: "rgba(16,185,129,0.12)", color: "#059669" }}
          >
            <Users className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
              <span>{lbl("إدارة سجل الأطقم والكادر المركزي (إضافة / حذف / البيانات الموسعة)", "Master Crew Registry (Add / Delete / Extended Profiles)")}</span>
              <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                {filtered.length}/{crew.length}
              </span>
            </div>
            <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "الإضافة والحذف متاحان من الإعدادات فقط · جميع التحديثات تحفظ سجل التغييرات والقائم بالتحديث",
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
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="w-auto h-7 text-[11px] py-0"
          >
            <option value="">{lbl("كل المسميات", "All Roles")}</option>
            {roleChoices.map((r) => {
              const pos = dynamicPositions.find((p) => p.key === r);
              return (
                <option key={r} value={r}>
                  {pos ? `${pos.short || ""} — ${lbl(pos.ar || pos.en || r, pos.en || pos.ar || r)}` : t[r] || r}
                </option>
              );
            })}
          </Select>
          {canCreate && (
            <button
              type="button"
              onClick={openNew}
              className="h-7 px-2.5 rounded-md text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lbl("إضافة عضو طاقم", "Add Crew Member")}</span>
            </button>
          )}
        </div>
      </div>

      {!canCreate && !canDelete && !canEdit && (
        <div className="p-2 rounded-lg text-[11px] font-bold bg-amber-500/15 border border-amber-500/35 text-amber-500 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" />
          <span>{lbl("صلاحية عرض فقط لإعدادات الأطقم", "Read-only Crew Setup view")}</span>
        </div>
      )}

      {/* Compact PC Table */}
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
                lbl("العضو والوظيفة", "Member & Role"),
                lbl("الرقم الوظيفي · E-NO", "Emp No · E-NO"),
                lbl("التواصل والقاعدة", "Contact & Base"),
                lbl("الطائرات المؤهلة", "Assigned Fleet"),
                lbl("الرخصة والفحص الطبي", "License & Medical"),
                lbl("الجواز والتعيين", "Passport & Hire"),
                lbl("الحالة", "Status"),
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
                <td colSpan={9} className="text-center py-6 text-xs" style={{ color: "var(--text-muted)" }}>
                  {lbl("لا يوجد أعضاء مطابقون", "No matching crew members")}
                </td>
              </tr>
            ) : (
              filtered.map((c, idx) => {
                const assigned = getAssignedAircrafts(c);
                const docs = Array.isArray(c.attachments) ? c.attachments : [];
                return (
                  <tr
                    key={c.id || idx}
                    className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                    style={{ borderTop: "1px solid var(--border-default)" }}
                  >
                    <td className="px-2.5 py-1.5 font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                      {idx + 1}
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-7 h-7 rounded-full overflow-hidden shrink-0 border flex items-center justify-center text-[10px] font-bold"
                          style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}
                        >
                          {toDisplayImageUrl(c.avatar) ? (
                            <img src={toDisplayImageUrl(c.avatar)} alt="" className="w-full h-full object-cover" />
                          ) : (
                            initials(c.fullName)
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold truncate max-w-[160px]" style={{ color: "var(--text-primary)" }}>
                            {c.fullName}
                          </div>
                          <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                            {t[c.role] || c.role}
                            {c.contractType ? ` · ${c.contractType}` : ""}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-2.5 py-1.5 font-mono whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
                      <div>#{c.empNo || "—"}</div>
                      <div className="text-[9.5px]">{c.eNumber ? `E: ${c.eNumber}` : "—"}</div>
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
                      <div className="font-mono text-[10.5px]">{c.phone || "—"}</div>
                      <div className="text-[9.5px] truncate max-w-[140px]">
                        {c.base || "—"} {c.email ? `· ${c.email}` : ""}
                      </div>
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      <div className="flex flex-wrap gap-1 max-w-[130px]">
                        {assigned.length === 0 ? (
                          <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>—</span>
                        ) : (
                          assigned.slice(0, 3).map((r) => (
                            <span
                              key={r}
                              className="px-1 py-0.2 rounded bg-amber-500/12 text-amber-600 dark:text-amber-400 font-mono text-[9.5px] font-bold"
                            >
                              {r}
                            </span>
                          ))
                        )}
                        {assigned.length > 3 && (
                          <span className="text-[9.5px] font-mono">+{assigned.length - 3}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-2.5 py-1.5 font-mono text-[10px] whitespace-nowrap">
                      <div>
                        LIC {c.licenseType ? `(${c.licenseType})` : ""}:{" "}
                        <b style={{ color: expiryBadgeColor(c.licenseExpiry) }}>
                          {c.licenseExpiry ? fmtDate(c.licenseExpiry).slice(2) : "—"}
                        </b>
                      </div>
                      <div>
                        MED {c.medicalClass ? `(${c.medicalClass})` : ""}:{" "}
                        <b style={{ color: expiryBadgeColor(c.medicalExpiry) }}>
                          {c.medicalExpiry ? fmtDate(c.medicalExpiry).slice(2) : "—"}
                        </b>
                      </div>
                    </td>
                    <td className="px-2.5 py-1.5 font-mono text-[10px] whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
                      <div>PP: {c.passportNo || "—"}</div>
                      <div>{c.hireDate ? `Hire: ${fmtDate(c.hireDate).slice(2)}` : c.nationality || "—"}</div>
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      <Badge kind={c.status}>{t[c.status] || c.status}</Badge>
                    </td>
                    <td className="px-2.5 py-1.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openDocs(c)}
                          className="h-6 px-1.5 rounded bg-purple-500/12 text-purple-500 hover:bg-purple-500/20 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          title={lbl("المرفقات", "Attachments")}
                        >
                          <Paperclip className="w-3 h-3" />
                          <span>{docs.length}</span>
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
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
                            onClick={() => setHistoryCrew(c)}
                            className="h-6 px-1.5 rounded bg-sky-500/12 text-sky-500 hover:bg-sky-500/20 text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                            title={lbl("سجل التحديثات", "Update History")}
                          >
                            <History className="w-3 h-3" />
                            {(c.updateHistory || []).length > 0 && (
                              <span className="font-mono">{(c.updateHistory || []).length}</span>
                            )}
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => removeMember(c)}
                            className="h-6 w-6 rounded bg-rose-500/12 text-rose-500 hover:bg-rose-500/20 flex items-center justify-center cursor-pointer"
                            title={lbl("حذف عضو الطاقم", "Delete Crew")}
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

      {/* Full-Page Crew Add/Update Screen */}
      <Modal
        open={!!editing}
        title={
          editing === "new"
            ? lbl("إضافة عضو طاقم جديد", "Add New Crew Member")
            : `${lbl("تحديث الملف الشامل للطاقم", "Update Extended Crew Data")} — ${draft.fullName || ""}`
        }
        onClose={() => setEditing(null)}
        size="screen"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-3 py-1 rounded-md text-[11px] font-bold border cursor-pointer whitespace-nowrap"
              style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
            >
              {t.cancel || lbl("إلغاء", "Cancel")}
            </button>
            <button
              type="button"
              onClick={saveMember}
              disabled={saving}
              className="px-3.5 py-1 rounded-md text-[11px] font-bold text-white flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? "…" : t.save || lbl("حفظ", "Save")}</span>
            </button>
          </>
        }
      >
        <div className="w-full grid grid-cols-1 xl:grid-cols-12 gap-2 items-start">
          {/* Left Column: Personal, Licensing & HR */}
          <div className="xl:col-span-8 space-y-2">
            {/* Section 1: Personal & Primary Role */}
            <section
              className="p-2 rounded-lg border space-y-1.5"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div className="flex items-center justify-between gap-2 pb-1 border-b" style={{ borderColor: "var(--border-default)" }}>
                <div className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                  <User className="w-3.5 h-3.5 text-sky-500" />
                  <span>{lbl("البيانات الشخصية والوظيفة الأساسية", "Personal Information & Primary Role")}</span>
                </div>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-500 tabular-nums">
                  {editing === "new" ? lbl("عضو جديد", "NEW") : `#${draft.empNo || editing}`}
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
                  <Field compact label={lbl("الاسم الكامل *", "Full Name *")} className="col-span-2">
                    <Input
                      value={draft.fullName || ""}
                      onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
                      className="h-7 text-[11px] px-2"
                    />
                  </Field>
                  <Field compact label={lbl("الرقم الوظيفي", "Employee No")}>
                    <Input
                      value={draft.empNo || ""}
                      onChange={(e) => setDraft({ ...draft, empNo: e.target.value })}
                      className="font-mono h-7 text-[11px] px-2"
                    />
                  </Field>
                  <Field compact label="E-NUMBER">
                    <Input
                      value={draft.eNumber || ""}
                      onChange={(e) => setDraft({ ...draft, eNumber: e.target.value })}
                      placeholder="2119035"
                      className="font-mono h-7 text-[11px] px-2"
                    />
                  </Field>
                  <Field compact label={lbl("الوظيفة الأساسية", "Primary Role")}>
                    <Select
                      value={draft.role || ""}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          role: e.target.value,
                          secondaryRoles: (draft.secondaryRoles || []).filter((r) => r !== e.target.value),
                        })
                      }
                      className="h-7 text-[11px] py-0 px-1.5"
                    >
                      {roleChoices.map((r) => {
                        const pos = dynamicPositions.find((p) => p.key === r);
                        return (
                          <option key={r} value={r}>
                            {pos ? `${pos.short || ""} — ${lbl(pos.ar || pos.en || r, pos.en || pos.ar || r)}` : t[r] || r}
                          </option>
                        );
                      })}
                      {draft.role && !roleChoices.includes(draft.role) && (
                        <option value={draft.role}>{t[draft.role] || draft.role}</option>
                      )}
                    </Select>
                  </Field>
                  <Field compact label={lbl("الحالة", "Status")}>
                    <Select
                      value={draft.status || "active"}
                      onChange={(e) => setDraft({ ...draft, status: e.target.value })}
                      className="h-7 text-[11px] py-0 px-1.5"
                    >
                      <option value="active">{t.active || lbl("نشط", "Active")}</option>
                      <option value="inactive">{t.inactive || lbl("غير نشط", "Inactive")}</option>
                    </Select>
                  </Field>
                  <Field compact label={lbl("القاعدة (Base)", "Home Base")}>
                    <Input
                      value={draft.base || ""}
                      onChange={(e) => setDraft({ ...draft, base: e.target.value.toUpperCase() })}
                      placeholder="HLLT / MJI"
                      className="font-mono h-7 text-[11px] px-2"
                    />
                  </Field>
                  <Field compact label={lbl("الجنسية", "Nationality")}>
                    <Input
                      value={draft.nationality || ""}
                      onChange={(e) => setDraft({ ...draft, nationality: e.target.value })}
                      className="h-7 text-[11px] px-2"
                    />
                  </Field>
                  <Field compact label={lbl("تاريخ الميلاد", "Date of Birth")}>
                    <Input
                      type="date"
                      value={draft.dob || ""}
                      onChange={(e) => setDraft({ ...draft, dob: e.target.value })}
                      className="h-7 text-[11px] px-1.5 font-mono"
                    />
                  </Field>
                  <Field compact label={lbl("الجنس", "Gender")}>
                    <Select
                      value={draft.gender || "male"}
                      onChange={(e) => setDraft({ ...draft, gender: e.target.value })}
                      className="h-7 text-[11px] py-0 px-1.5"
                    >
                      <option value="male">{t.male || lbl("ذكر", "Male")}</option>
                      <option value="female">{t.female || lbl("أنثى", "Female")}</option>
                    </Select>
                  </Field>
                </div>
              </div>
            </section>

            {/* Section 2: Licenses, Medical & Passport */}
            <section
              className="p-2 rounded-lg border space-y-1.5"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div className="text-[11px] font-bold flex items-center gap-1.5 pb-1 border-b" style={{ color: "var(--text-primary)", borderColor: "var(--border-default)" }}>
                <IdCard className="w-3.5 h-3.5 text-emerald-500" />
                <span>{lbl("الرخص والشهادة الطبية وجواز السفر", "Licenses, Medical & Passport")}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                <Field compact label={lbl("نوع الرخصة", "License Type")}>
                  <Select
                    value={draft.licenseType || ""}
                    onChange={(e) => setDraft({ ...draft, licenseType: e.target.value })}
                    className="h-7 text-[11px] py-0 px-1.5"
                  >
                    <option value="">{lbl("اختر...", "Select...")}</option>
                    <option value="ATPL">ATPL</option>
                    <option value="CPL">CPL</option>
                    <option value="MPL">MPL</option>
                    <option value="Cabin Safety Attestation">Cabin Safety Attestation</option>
                    <option value="Flight Dispatcher License">Flight Dispatcher License</option>
                    <option value="Part-66 B1/B2">Part-66 B1/B2</option>
                  </Select>
                </Field>
                <Field compact label={lbl("رقم الرخصة", "License No")}>
                  <Input
                    value={draft.licenseNo || ""}
                    onChange={(e) => setDraft({ ...draft, licenseNo: e.target.value })}
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field compact label={lbl("انتهاء الرخصة", "License Expiry")}>
                  <Input
                    type="date"
                    value={draft.licenseExpiry || ""}
                    onChange={(e) => setDraft({ ...draft, licenseExpiry: e.target.value })}
                    className="h-7 text-[11px] px-1.5 font-mono"
                  />
                </Field>
                <Field compact label={lbl("الفئة الطبية", "Medical Class")}>
                  <Select
                    value={draft.medicalClass || "Class 1"}
                    onChange={(e) => setDraft({ ...draft, medicalClass: e.target.value })}
                    className="h-7 text-[11px] py-0 px-1.5"
                  >
                    <option value="Class 1">Class 1</option>
                    <option value="Class 2">Class 2</option>
                    <option value="Cabin Crew Medical">Cabin Crew Medical</option>
                    <option value="Ground / General">Ground / General</option>
                  </Select>
                </Field>
                <Field compact label={lbl("انتهاء الطبي", "Medical Expiry")}>
                  <Input
                    type="date"
                    value={draft.medicalExpiry || ""}
                    onChange={(e) => setDraft({ ...draft, medicalExpiry: e.target.value })}
                    className="h-7 text-[11px] px-1.5 font-mono"
                  />
                </Field>
                <Field compact label={lbl("رقم الجواز", "Passport No")}>
                  <Input
                    value={draft.passportNo || ""}
                    onChange={(e) => setDraft({ ...draft, passportNo: e.target.value })}
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field compact label={lbl("انتهاء الجواز", "Passport Expiry")}>
                  <Input
                    type="date"
                    value={draft.passportExpiry || ""}
                    onChange={(e) => setDraft({ ...draft, passportExpiry: e.target.value })}
                    className="h-7 text-[11px] px-1.5 font-mono"
                  />
                </Field>
                <Field compact label={lbl("ساعات 28 يوم", "FTL 28d Base")}>
                  <Input
                    type="number"
                    value={draft.ftl28 || 0}
                    onChange={(e) => setDraft({ ...draft, ftl28: +e.target.value })}
                    className="font-mono h-7 text-[11px] px-2 tabular-nums"
                  />
                </Field>
              </div>
            </section>

            {/* Section 3: Contact, HR, Emergency & Notes */}
            <section
              className="p-2 rounded-lg border space-y-1.5"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div className="text-[11px] font-bold flex items-center gap-1.5 pb-1 border-b" style={{ color: "var(--text-primary)", borderColor: "var(--border-default)" }}>
                <Phone className="w-3.5 h-3.5 text-purple-500" />
                <span>{lbl("الاتصال والتوظيف والطوارئ والملاحظات", "Contact, Employment, Emergency & Notes")}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                <Field compact label={lbl("البريد الإلكتروني", "Email")} className="col-span-2 sm:col-span-2">
                  <Input
                    type="email"
                    value={draft.email || ""}
                    onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field compact label={lbl("رقم الهاتف", "Phone")}>
                  <Input
                    value={draft.phone || ""}
                    onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field compact label={lbl("نوع العقد", "Contract Type")}>
                  <Select
                    value={draft.contractType || "Full-Time"}
                    onChange={(e) => setDraft({ ...draft, contractType: e.target.value })}
                    className="h-7 text-[11px] py-0 px-1.5"
                  >
                    <option value="Full-Time">{lbl("دوام كامل", "Full-Time")}</option>
                    <option value="Part-Time">{lbl("دوام جزئي", "Part-Time")}</option>
                    <option value="Freelance">{lbl("عقد حر / مؤقت", "Freelance / Contractor")}</option>
                    <option value="Secondment">{lbl("إعارة / تدريب", "Secondment / Training")}</option>
                  </Select>
                </Field>
                <Field compact label={lbl("تاريخ التعيين", "Hire Date")}>
                  <Input
                    type="date"
                    value={draft.hireDate || ""}
                    onChange={(e) => setDraft({ ...draft, hireDate: e.target.value })}
                    className="h-7 text-[11px] px-1.5 font-mono"
                  />
                </Field>
                <Field compact label={lbl("جهة الطوارئ", "Emergency Contact")}>
                  <Input
                    value={draft.emergencyContact || ""}
                    onChange={(e) => setDraft({ ...draft, emergencyContact: e.target.value })}
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field compact label={lbl("هاتف الطوارئ", "Emergency Phone")}>
                  <Input
                    value={draft.emergencyPhone || ""}
                    onChange={(e) => setDraft({ ...draft, emergencyPhone: e.target.value })}
                    className="font-mono h-7 text-[11px] px-2"
                  />
                </Field>
                <Field compact label={lbl("العنوان", "Address")}>
                  <Input
                    value={draft.address || ""}
                    onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                    placeholder={lbl("المدينة - الحي", "City - District")}
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
                <Field compact label={lbl("ملاحظات إضافية", "HR / Ops Notes")} className="col-span-2">
                  <Input
                    value={draft.notes || ""}
                    onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                    placeholder={lbl("ملاحظات تأهيل أو ملاحظات إدارية...", "Training or admin remarks...")}
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
              </div>
            </section>
          </div>

          {/* Right Column: Aircraft Fleet Qualifications & Secondary Roles */}
          <div className="xl:col-span-4 space-y-2">
            {/* Assigned Aircraft */}
            <section
              className="p-2 rounded-lg border space-y-1.5"
              style={{ backgroundColor: "rgba(245,158,11,0.06)", borderColor: "rgba(245,158,11,0.3)" }}
            >
              <div className="flex items-center justify-between gap-1.5 pb-1 border-b" style={{ borderColor: "rgba(245,158,11,0.2)" }}>
                <div className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                  <Plane className="w-3.5 h-3.5 text-amber-500" />
                  <span>{lbl("الطائرات المؤهل عليها", "Qualified Aircraft")}</span>
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-amber-500/20 text-amber-500 font-mono tabular-nums">
                    {(draft.assignedAircraft || []).length}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, assignedAircraft: fleet.map((a) => a.reg).filter(Boolean) })}
                    className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                  >
                    {lbl("الكل", "All")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, assignedAircraft: [] })}
                    className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                  >
                    {lbl("مسح", "Clear")}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1">
                {fleet.map((a) => {
                  const sel = (draft.assignedAircraft || []).includes(a.reg);
                  return (
                    <button
                      key={a.id || a.reg}
                      type="button"
                      title={a.type || a.reg}
                      onClick={() => toggleAcft(a.reg)}
                      className="flex items-center justify-between gap-1 px-1.5 py-1 rounded border text-start text-[10.5px] cursor-pointer"
                      style={{
                        backgroundColor: sel ? "rgba(245,158,11,0.15)" : "var(--bg-card)",
                        borderColor: sel ? "#f59e0b" : "var(--border-default)",
                        color: sel ? "#f59e0b" : "var(--text-primary)",
                      }}
                    >
                      <span className="font-mono font-bold truncate">{a.reg}</span>
                      {sel && <Check className="w-3 h-3 text-amber-500 shrink-0" />}
                    </button>
                  );
                })}
                {(draft.assignedAircraft || [])
                  .filter((reg) => !fleet.some((f) => f.reg === reg))
                  .map((reg) => (
                    <button
                      key={reg}
                      type="button"
                      onClick={() => toggleAcft(reg)}
                      className="flex items-center justify-between gap-1 px-1.5 py-1 rounded border text-start text-[10.5px] cursor-pointer"
                      style={{
                        backgroundColor: "rgba(245,158,11,0.15)",
                        borderColor: "#f59e0b",
                        color: "#f59e0b",
                      }}
                    >
                      <span className="font-mono font-bold truncate">{reg}</span>
                      <Check className="w-3 h-3 text-amber-500 shrink-0" />
                    </button>
                  ))}
              </div>
              <div className="flex gap-1 pt-0.5">
                <Input
                  value={customAcftInput}
                  onChange={(e) => setCustomAcftInput(e.target.value.toUpperCase())}
                  placeholder="5A-XXX"
                  className="h-7 text-[11px] px-2 font-mono"
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCustomAcft())}
                />
                <button
                  type="button"
                  onClick={addCustomAcft}
                  className="px-2.5 h-7 rounded text-[10.5px] font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
                  style={{ background: "var(--brand-gradient)" }}
                >
                  + {lbl("إضافة", "Add")}
                </button>
              </div>
            </section>

            {/* Secondary Roles */}
            <section
              className="p-2 rounded-lg border space-y-1.5"
              style={{ backgroundColor: "rgba(99,102,241,0.06)", borderColor: "rgba(99,102,241,0.3)" }}
            >
              <div className="flex items-center justify-between gap-1.5 pb-1 border-b" style={{ borderColor: "rgba(99,102,241,0.2)" }}>
                <div className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                  <UserCheck className="w-3.5 h-3.5 text-indigo-500" />
                  <span>{lbl("الأدوار الثانوية (Dual Qualified)", "Secondary Roles")}</span>
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-indigo-500/20 text-indigo-400 font-mono tabular-nums">
                    {(draft.secondaryRoles || []).length}
                  </span>
                </div>
                {(draft.secondaryRoles || []).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, secondaryRoles: [] })}
                    className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10px] font-bold cursor-pointer whitespace-nowrap"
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
                    const sel = (draft.secondaryRoles || []).includes(r);
                    return (
                      <button
                        key={r}
                        type="button"
                        title={pos?.en || t[r] || r}
                        onClick={() => toggleSecRole(r)}
                        className="flex items-center justify-between gap-1 px-1.5 py-1 rounded border text-start text-[10.5px] cursor-pointer"
                        style={{
                          backgroundColor: sel ? "rgba(99,102,241,0.15)" : "var(--bg-card)",
                          borderColor: sel ? "var(--brand-primary)" : "var(--border-default)",
                          color: sel ? "var(--brand-primary)" : "var(--text-primary)",
                        }}
                      >
                        <span className="truncate font-mono font-bold">{pos?.short || pos?.en || r}</span>
                        {sel && <Check className="w-3 h-3 shrink-0" style={{ color: "var(--brand-primary)" }} />}
                      </button>
                    );
                  })}
              </div>
            </section>

            {editing && editing !== "new" && (
              <section
                className="p-2 rounded-lg border"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              >
                <Field compact label={lbl("سبب / ملاحظة التحديث (اختياري — يُحفظ في السجل)", "Update Reason / Note (Optional — saved to history)")}>
                  <Input
                    value={updateReason}
                    onChange={(e) => setUpdateReason(e.target.value)}
                    placeholder={lbl("مثال: تحديث الرخصة أو الطائرات المؤهلة", "e.g. License renewal or aircraft qualification")}
                    className="h-7 text-[11px] px-2"
                  />
                </Field>
              </section>
            )}
          </div>
        </div>
      </Modal>

      {/* Full-Screen Crew Docs Manager */}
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
            ? `${t[docsCrew.role] || docsCrew.role || ""}${docsCrew.empNo ? ` · #${docsCrew.empNo}` : ""}`
            : ""
        }
        entityType="crew"
        docs={docsDraft}
        canEdit={canDocsEdit}
        saving={docsSaving}
        folder="crew-docs"
        reason={docsUpdateReason}
        onChangeReason={setDocsUpdateReason}
        onSave={({ docs: nextDocs, reason: nextReason }) =>
          saveDocs(nextDocs, nextReason)
        }
      />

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

export default SettingsCrewManager;
