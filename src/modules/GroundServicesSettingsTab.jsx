/* ═══════════════════════════════════════════════════════════
 * GROUND SERVICES SETTINGS TAB — خدمات الطيران والمناولة
 * Manage custom service catalog items AND Flight Services
 * admins / supervisors / staff permissions in one place.
 * ═══════════════════════════════════════════════════════════ */
import React, { useMemo, useState, useEffect } from "react";
import {
  Wrench,
  Plus,
  Trash2,
  Shield,
  UserPlus,
  Users,
  Sparkles,
  CheckCircle2,
  Search,
} from "lucide-react";
import { showToast, confirmAction } from "../utils/dialog";
import { useBiText } from "../contexts";
import { settingsAPI, usersAPI } from "../api";
import { GROUND_SERVICE_DEFS } from "../utils/groundHandlingSheet";

const GS_PERM_KEYS = [
  "portal.ground_services",
  "portal.ground_services_manage",
  "portal.ground_services_manager",
  "portal.ground_services_notify",
];

const ROLE_LEVELS = [
  {
    id: "manager",
    ar: "مدير / أدمن الخدمات",
    en: "Services Admin / Manager",
    perms: [
      "portal.ground_services",
      "portal.ground_services_manage",
      "portal.ground_services_manager",
      "portal.ground_services_notify",
    ],
    badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  {
    id: "supervisor",
    ar: "مشرف مناولة",
    en: "Supervisor",
    perms: [
      "portal.ground_services",
      "portal.ground_services_manage",
      "portal.ground_services_notify",
    ],
    badgeClass: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  },
  {
    id: "staff",
    ar: "موظف عرض/متابعة",
    en: "Field Staff",
    perms: ["portal.ground_services"],
    badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
];

function detectGsLevel(u) {
  const perms = Array.isArray(u?.permissions) ? u.permissions : [];
  if (perms.includes("portal.ground_services_manager")) return "manager";
  if (perms.includes("portal.ground_services_manage")) return "supervisor";
  if (perms.includes("portal.ground_services")) return "staff";
  return null;
}

export function GroundServicesSettingsTab({
  settings,
  setSettings,
  users = [],
  setUsers,
}) {
  const lbl = useBiText();
  const [customServices, setCustomServices] = useState(() =>
    Array.isArray(settings?.customGroundServices)
      ? settings.customGroundServices
      : []
  );
  const [newAr, setNewAr] = useState("");
  const [newEn, setNewEn] = useState("");
  const [saving, setSaving] = useState(false);

  // Keep synced when settings reload
  useEffect(() => {
    if (Array.isArray(settings?.customGroundServices)) {
      setCustomServices(settings.customGroundServices);
    }
  }, [settings?.customGroundServices]);

  // Admin / Supervisor Management state
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedLevel, setSelectedLevel] = useState("manager");
  const [memberSearch, setMemberSearch] = useState("");
  const [updatingUserId, setUpdatingUserId] = useState("");

  const assignedMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return (Array.isArray(users) ? users : [])
      .map((u) => ({ user: u, level: detectGsLevel(u) }))
      .filter((item) => item.level !== null)
      .filter((item) => {
        if (!q) return true;
        const text = `${item.user.name || ""} ${item.user.email || ""} ${item.user.username || ""} ${item.user.role || ""} ${item.user.department || ""}`.toLowerCase();
        return text.includes(q);
      })
      .sort((a, b) => {
        const rank = { manager: 0, supervisor: 1, staff: 2 };
        return (rank[a.level] ?? 9) - (rank[b.level] ?? 9);
      });
  }, [users, memberSearch]);

  const availableUsers = useMemo(() => {
    return (Array.isArray(users) ? users : [])
      .filter((u) => u && u.id && u.disabled !== true && u.active !== false)
      .filter((u) => detectGsLevel(u) === null)
      .sort((a, b) => String(a.name || a.email || "").localeCompare(String(b.name || b.email || "")));
  }, [users]);

  const persistServices = async (next, successMsg) => {
    setCustomServices(next);
    if (typeof setSettings === "function") {
      setSettings((prev) => ({ ...(prev || {}), customGroundServices: next }));
    }
    setSaving(true);
    try {
      await settingsAPI.save({ customGroundServices: next });
      showToast(successMsg, "success");
    } catch {
      showToast(lbl("تعذر الحفظ على الخادم، تم التحديث محلياً", "Failed to save remotely; updated locally"), "warning");
    } finally {
      setSaving(false);
    }
  };

  const handleAddService = async (e) => {
    e.preventDefault();
    const ar = newAr.trim();
    const en = newEn.trim();
    if (!ar && !en) {
      showToast(
        lbl("يرجى إدخال اسم الخدمة بالعربية أو الإنجليزية", "Please enter service name"),
        "warning"
      );
      return;
    }
    const slug = (en || ar)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    const key = `custom_${slug || "svc"}_${Date.now().toString(36).slice(-4)}`;
    if (customServices.some((s) => s.key === key || (en && s.en?.toUpperCase() === en.toUpperCase()))) {
      showToast(lbl("الخدمة موجودة مسبقاً", "Service already exists"), "warning");
      return;
    }
    const next = [...customServices, { key, ar: ar || en, en: (en || ar).toUpperCase() }];
    setNewAr("");
    setNewEn("");
    await persistServices(
      next,
      lbl("تمت إضافة الخدمة وتطبيقها على كامل المنظومة", "Service added and applied system-wide")
    );
  };

  const handleDeleteService = async (key) => {
    const ok = await confirmAction(
      lbl("هل أنت متأكد من حذف هذه الخدمة؟", "Delete this custom service?")
    );
    if (!ok) return;
    const next = customServices.filter((s) => s.key !== key);
    await persistServices(next, lbl("تم حذف الخدمة بنجاح", "Service deleted"));
  };

  const updateUserGroundServiceLevel = async (targetUser, levelId) => {
    if (!targetUser?.id) return;
    const currentPerms = Array.isArray(targetUser.permissions) ? targetUser.permissions : [];
    const stripped = currentPerms.filter((p) => !GS_PERM_KEYS.includes(p));
    const levelDef = ROLE_LEVELS.find((l) => l.id === levelId);
    const nextPerms = levelDef ? Array.from(new Set([...stripped, ...levelDef.perms])) : stripped;

    setUpdatingUserId(String(targetUser.id));
    try {
      await usersAPI.update(targetUser.id, { ...targetUser, permissions: nextPerms });
      if (typeof setUsers === "function") {
        setUsers((prev = []) =>
          prev.map((u) =>
            String(u.id) === String(targetUser.id) ? { ...u, permissions: nextPerms } : u
          )
        );
      }
      showToast(
        levelDef
          ? lbl("تم تحديث صلاحية خدمات الطيران بنجاح", "Flight Services access updated")
          : lbl("تمت إزالة صلاحية خدمات الطيران", "Flight Services access removed"),
        "success"
      );
      if (levelDef && String(selectedUserId) === String(targetUser.id)) {
        setSelectedUserId("");
      }
    } catch {
      showToast(lbl("تعذر تحديث صلاحيات المستخدم", "Failed to update user permissions"), "error");
    } finally {
      setUpdatingUserId("");
    }
  };

  const handleAssignMember = async (e) => {
    e.preventDefault();
    const u = (Array.isArray(users) ? users : []).find(
      (item) => String(item.id) === String(selectedUserId)
    );
    if (!u) {
      showToast(lbl("اختر مستخدماً أولاً", "Select a user first"), "warning");
      return;
    }
    await updateUserGroundServiceLevel(u, selectedLevel);
  };

  const handleRemoveMember = async (targetUser) => {
    const ok = await confirmAction(
      lbl(
        `هل تريد إزالة «${targetUser.name || targetUser.email}» من قائمة مشرفي خدمات الطيران؟`,
        `Remove "${targetUser.name || targetUser.email}" from Flight Services?`
      )
    );
    if (!ok) return;
    await updateUserGroundServiceLevel(targetUser, null);
  };

  return (
    <div className="space-y-3">
      {/* Compact Header */}
      <div
        className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2.5"
        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Wrench className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold truncate" style={{ color: "var(--text-primary)" }}>
              {lbl("خدمات الطيران والمناولة الأرضية", "Flight Services & Ground Handling")}
            </h3>
            <p className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "إدارة قائمة الخدمات وإضافة مشرفي وأدمن قسم خدمات الطيران",
                "Manage service catalog and assign Flight Services admins & supervisors"
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums shrink-0" style={{ color: "var(--text-muted)" }}>
          <span>{GROUND_SERVICE_DEFS.length + customServices.length} {lbl("خدمة", "services")}</span>
          <span>·</span>
          <span>{assignedMembers.length} {lbl("مسؤول", "members")}</span>
        </div>
      </div>

      {/* 1. Custom Services Catalog */}
      <div
        className="rounded-xl border p-3 sm:p-4 space-y-3"
        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
          <h4 className="text-xs font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
            <Sparkles className="w-3.5 h-3.5 text-sky-500" />
            <span>{lbl("إضافة وإدارة الخدمات الإضافية", "Add & Manage Custom Services")}</span>
          </h4>
          <span className="text-[10.5px] font-mono tabular-nums font-semibold" style={{ color: "var(--text-muted)" }}>
            +{customServices.length} {lbl("مخصصة", "custom")}
          </span>
        </div>

        <form onSubmit={handleAddService} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={newAr}
            onChange={(e) => setNewAr(e.target.value)}
            placeholder={lbl("اسم الخدمة بالعربي (مثال: تكييف أرضي)", "Arabic Name (e.g. AC Unit)")}
            className="px-3 py-2 rounded-lg border text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          />
          <input
            type="text"
            value={newEn}
            onChange={(e) => setNewEn(e.target.value)}
            placeholder={lbl("الاسم بالإنجليزي (مثال: ASU / ACU)", "English Name (e.g. ACU)")}
            className="px-3 py-2 rounded-lg border text-xs font-mono outline-none"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          />
          <button
            type="submit"
            disabled={saving}
            className="px-3 py-2 rounded-lg text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer hover:opacity-90 disabled:opacity-50"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{saving ? "…" : lbl("إضافة الخدمة", "Add Service")}</span>
          </button>
        </form>

        {customServices.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {customServices.map((s) => (
              <div
                key={s.key}
                className="px-3 py-2 rounded-lg border flex items-center justify-between gap-2"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                    {s.ar}
                  </div>
                  <div className="text-[10px] font-mono truncate" style={{ color: "var(--text-muted)" }}>
                    {s.en}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleDeleteService(s.key)}
                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15 transition cursor-pointer shrink-0 disabled:opacity-40"
                  title={lbl("حذف", "Delete")}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-3 text-center text-[11px]" style={{ color: "var(--text-muted)" }}>
            {lbl(
              "لا توجد خدمات مخصصة حالياً — الخدمات الأساسية مفعلة افتراضياً أدناه.",
              "No custom services added yet — standard services are listed below."
            )}
          </div>
        )}

        {/* Built-in Standard Services (Read-only reference) */}
        <div className="pt-2.5 border-t space-y-1.5" style={{ borderColor: "var(--border-default)" }}>
          <div className="text-[10.5px] font-semibold flex items-center gap-1" style={{ color: "var(--text-muted)" }}>
            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
            <span>{lbl("الخدمات الأساسية المدمجة:", "Built-in Standard Services:")}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {GROUND_SERVICE_DEFS.map((d) => (
              <span
                key={d.key}
                className="px-2 py-1 rounded-md border text-[10.5px] font-semibold"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                {lbl(d.ar, d.en)}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Flight Services Admins & Supervisors */}
      <div
        className="rounded-xl border p-3 sm:p-4 space-y-3"
        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
          <h4 className="text-xs font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
            <Shield className="w-3.5 h-3.5 text-amber-500" />
            <span>{lbl("إضافة وإدارة أدمن ومشرفي خدمات الطيران", "Flight Services Admins & Supervisors")}</span>
          </h4>
          <span className="text-[10.5px] font-mono tabular-nums font-semibold" style={{ color: "var(--text-muted)" }}>
            {assignedMembers.length} {lbl("مستخدم", "users")}
          </span>
        </div>

        {/* Add Admin / Supervisor Form */}
        <form onSubmit={handleAssignMember} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="sm:col-span-5 px-3 py-2 rounded-lg border text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            <option value="">
              {availableUsers.length > 0
                ? lbl("اختر مستخدماً لإضافته...", "Select user to assign...")
                : lbl("لا يوجد مستخدمون غير مضافين", "All users already assigned")}
            </option>
            {availableUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name || u.username || u.email} {u.role ? `— ${u.role}` : ""}
              </option>
            ))}
          </select>

          <select
            value={selectedLevel}
            onChange={(e) => setSelectedLevel(e.target.value)}
            className="sm:col-span-4 px-3 py-2 rounded-lg border text-xs outline-none font-semibold"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            {ROLE_LEVELS.map((r) => (
              <option key={r.id} value={r.id}>
                {lbl(r.ar, r.en)}
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={!selectedUserId || Boolean(updatingUserId)}
            className="sm:col-span-3 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{lbl("إضافة للمسؤولين", "Assign User")}</span>
          </button>
        </form>

        {/* Search assigned members */}
        {assignedMembers.length > 3 && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute start-2.5 top-2.5 opacity-50" style={{ color: "var(--text-muted)" }} />
            <input
              type="text"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder={lbl("بحث في المسؤولين المضافين...", "Search assigned members...")}
              className="w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            />
          </div>
        )}

        {/* Assigned Members List */}
        {assignedMembers.length === 0 ? (
          <div
            className="py-5 px-3 rounded-lg border border-dashed text-center text-[11px] flex flex-col items-center gap-1.5"
            style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
          >
            <Users className="w-5 h-5 opacity-40" />
            <span>
              {lbl(
                "لم تتم إضافة أدمن أو مشرفين مخصصين بعد — اختر مستخدماً أعلاه لإضافته فوراً.",
                "No dedicated admins or supervisors assigned yet — select a user above."
              )}
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {assignedMembers.map(({ user: u, level }) => {
              const levelMeta = ROLE_LEVELS.find((r) => r.id === level) || ROLE_LEVELS[2];
              const isBusy = updatingUserId === String(u.id);
              return (
                <div
                  key={u.id}
                  className="p-2.5 rounded-lg border flex items-center justify-between gap-2"
                  style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                      {u.name || u.username || u.email}
                    </div>
                    <div className="text-[10px] truncate font-mono" style={{ color: "var(--text-muted)" }}>
                      {u.email || u.username || u.role || "—"}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      value={level}
                      disabled={isBusy}
                      onChange={(e) => updateUserGroundServiceLevel(u, e.target.value)}
                      className={`px-2 py-1 rounded-md border text-[10.5px] font-bold outline-none cursor-pointer ${levelMeta.badgeClass}`}
                    >
                      {ROLE_LEVELS.map((r) => (
                        <option key={r.id} value={r.id} style={{ color: "#111827", backgroundColor: "#ffffff" }}>
                          {lbl(r.ar, r.en)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRemoveMember(u)}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15 transition cursor-pointer disabled:opacity-40"
                      title={lbl("إزالة الصلاحية", "Remove Access")}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
