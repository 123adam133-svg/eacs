/* ═══════════════════════════════════════════════════════════
 * INCIDENT REPORTS SETTINGS TAB — إعدادات التبليغات والبلاغات
 * Show/Hide, placement (Both / Crew Portal / Main Bar / Hidden),
 * switch display between Header Icon / Tab / Menu, and assign
 * Reports Officers (portal.reports_admin).
 * ═══════════════════════════════════════════════════════════ */
import React, { useMemo, useState } from "react";
import {
  Flag,
  ShieldCheck,
  UserPlus,
  Trash2,
  Eye,
  EyeOff,
  Smartphone,
  Monitor,
  Layers,
  Menu,
  PanelTop,
  Bell,
} from "lucide-react";
import { useBiText } from "../contexts";
import { settingsAPI, usersAPI } from "../api";
import { showToast, confirmAction } from "../utils/dialog";

const PLACEMENT_OPTIONS = [
  { id: "both", icon: Layers, ar: "الشريط الرئيسي + بوابة الطاقم", en: "Main Bar & Crew Portal" },
  { id: "crew_portal", icon: Smartphone, ar: "بوابة الطاقم فقط", en: "Crew Portal Only" },
  { id: "main_bar", icon: Monitor, ar: "النظام الرئيسي فقط", en: "Main System Only" },
  { id: "hidden", icon: EyeOff, ar: "مخفي بالكامل", en: "Hidden Everywhere" },
];

const DISPLAY_MODE_OPTIONS = [
  { id: "header_icon", icon: Bell, ar: "أيقونة في الشريط العلوي", en: "Header Icon" },
  { id: "tab", icon: PanelTop, ar: "تبويب رئيسي (Tab)", en: "Navigation Tab" },
  { id: "menu", icon: Menu, ar: "داخل القائمة المنسدلة (Menu)", en: "Dropdown Menu" },
];

export function ReportsSettingsTab({
  settings = {},
  setSettings,
  users = [],
  setUsers,
}) {
  const lbl = useBiText();
  const [saving, setSaving] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [busyUserId, setBusyUserId] = useState("");

  const enabled = settings?.reportsEnabled !== false;
  const placement = settings?.reportsPlacement || "both";
  const displayMode = settings?.reportsDisplayMode || "header_icon";
  const showHeaderIcon = settings?.reportsHeaderIcon !== false;
  const showPortalTile = settings?.reportsPortalTile !== false;

  const updateSetting = async (patch) => {
    if (typeof setSettings === "function") {
      setSettings((prev) => ({ ...(prev || {}), ...patch }));
    }
    setSaving(true);
    try {
      await settingsAPI.save(patch);
      showToast(lbl("تم حفظ إعدادات التبليغات", "Reports settings saved"), "success");
    } catch {
      showToast(lbl("تم الحفظ محلياً فقط", "Saved locally only"), "warning");
    } finally {
      setSaving(false);
    }
  };

  const officers = useMemo(
    () =>
      (Array.isArray(users) ? users : []).filter(
        (u) => Array.isArray(u?.permissions) && u.permissions.includes("portal.reports_admin")
      ),
    [users]
  );

  const availableUsers = useMemo(
    () =>
      (Array.isArray(users) ? users : [])
        .filter((u) => u && u.id && u.disabled !== true && u.active !== false)
        .filter((u) => !(Array.isArray(u?.permissions) && u.permissions.includes("portal.reports_admin")))
        .sort((a, b) => String(a.name || a.email || "").localeCompare(String(b.name || b.email || ""))),
    [users]
  );

  const handleAssignOfficer = async (e) => {
    e.preventDefault();
    const u = (Array.isArray(users) ? users : []).find((x) => String(x.id) === String(selectedUserId));
    if (!u) return;
    const prevPerms = Array.isArray(u.permissions) ? u.permissions : [];
    const nextPerms = Array.from(new Set([...prevPerms, "portal.reports", "portal.reports_admin"]));
    setBusyUserId(String(u.id));
    try {
      await usersAPI.update(u.id, { ...u, permissions: nextPerms });
      if (typeof setUsers === "function") {
        setUsers((prev = []) =>
          prev.map((item) => (String(item.id) === String(u.id) ? { ...item, permissions: nextPerms } : item))
        );
      }
      setSelectedUserId("");
      showToast(lbl("تم تعيين مسؤول التبليغات بنجاح", "Reports Officer assigned"), "success");
    } catch {
      showToast(lbl("تعذر تحديث صلاحية المستخدم", "Failed to update user permission"), "error");
    } finally {
      setBusyUserId("");
    }
  };

  const handleRemoveOfficer = async (u) => {
    const ok = await confirmAction(
      lbl(
        `هل تريد إزالة «${u.name || u.email}» من مسؤولي التبليغات؟`,
        `Remove "${u.name || u.email}" as Reports Officer?`
      )
    );
    if (!ok) return;
    const prevPerms = Array.isArray(u.permissions) ? u.permissions : [];
    const nextPerms = prevPerms.filter((p) => p !== "portal.reports_admin");
    setBusyUserId(String(u.id));
    try {
      await usersAPI.update(u.id, { ...u, permissions: nextPerms });
      if (typeof setUsers === "function") {
        setUsers((prev = []) =>
          prev.map((item) => (String(item.id) === String(u.id) ? { ...item, permissions: nextPerms } : item))
        );
      }
      showToast(lbl("تمت إزالة مسؤول التبليغات", "Reports Officer removed"), "success");
    } catch {
      showToast(lbl("تعذر إزالة الصلاحية", "Failed to update permission"), "error");
    } finally {
      setBusyUserId("");
    }
  };

  return (
    <div className="space-y-3">
      {/* Header */}
      <div
        className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2.5"
        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white"
            style={{ background: "linear-gradient(135deg,#dc2626,#991b1b)" }}
          >
            <Flag className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl("إعدادات التبليغات والبلاغات", "Reports & Incidents Settings")}
            </h3>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "إظهار/إخفاء أيقونة التبليغ، تحويلها بين أيقونة/تبويب/قائمة، وتعيين المسؤولين",
                "Show/hide Reports, switch between Icon / Tab / Menu, and assign officers"
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => updateSetting({ reportsEnabled: !enabled })}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
            enabled ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "bg-slate-500/20 text-slate-600 dark:text-slate-300"
          }`}
        >
          {enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>{enabled ? lbl("مفعّل", "Enabled") : lbl("مخفي", "Disabled")}</span>
        </button>
      </div>

      {/* Placement Controls */}
      <div
        className="rounded-xl border p-3 sm:p-4 space-y-3"
        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
      >
        <h4 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
          {lbl("مكان ظهور التبليغات", "Reports Placement")}
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {PLACEMENT_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = placement === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={saving}
                onClick={() => updateSetting({ reportsPlacement: opt.id, reportsEnabled: opt.id !== "hidden" })}
                className={`p-3 rounded-xl border text-start flex items-center gap-2.5 transition cursor-pointer ${
                  active ? "ring-2 ring-rose-500 border-rose-500" : "hover:bg-black/5 dark:hover:bg-white/5"
                }`}
                style={{
                  backgroundColor: active ? "rgba(220,38,38,0.08)" : "var(--bg-app)",
                  borderColor: active ? "#dc2626" : "var(--border-default)",
                }}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-rose-500" : ""}`} style={active ? undefined : { color: "var(--text-muted)" }} />
                <span className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                  {lbl(opt.ar, opt.en)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Display Mode: Header Icon / Tab / Menu */}
        <div className="pt-2 border-t space-y-2" style={{ borderColor: "var(--border-default)" }}>
          <h4 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
            {lbl("طريقة العرض في النظام الرئيسي (أيقونة / تبويب / قائمة)", "Main System Display Mode (Icon / Tab / Menu)")}
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {DISPLAY_MODE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = displayMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={saving}
                  onClick={() => updateSetting({ reportsDisplayMode: opt.id })}
                  className={`p-2.5 rounded-xl border text-start flex items-center gap-2 transition cursor-pointer ${
                    active ? "ring-2 ring-sky-500 border-sky-500" : "hover:bg-black/5 dark:hover:bg-white/5"
                  }`}
                  style={{
                    backgroundColor: active ? "rgba(2,132,199,0.08)" : "var(--bg-app)",
                    borderColor: active ? "#0284c7" : "var(--border-default)",
                  }}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? "text-sky-500" : ""}`} style={active ? undefined : { color: "var(--text-muted)" }} />
                  <span className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                    {lbl(opt.ar, opt.en)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sub-toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t" style={{ borderColor: "var(--border-default)" }}>
          <label
            className="p-2.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
          >
            <span className="flex items-center gap-2 text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              <Bell className="w-3.5 h-3.5 text-rose-500" />
              {lbl("إظهار بجانب الإشعارات في رأس بوابة الطاقم", "Show in Crew Portal header")}
            </span>
            <input
              type="checkbox"
              checked={showHeaderIcon}
              onChange={(e) => updateSetting({ reportsHeaderIcon: e.target.checked })}
              className="w-4 h-4 accent-rose-600 cursor-pointer"
            />
          </label>
          <label
            className="p-2.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
          >
            <span className="flex items-center gap-2 text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              <Smartphone className="w-3.5 h-3.5 text-sky-500" />
              {lbl("إظهار كأيقونة داخل شبكة بوابة الطاقم", "Show as tile in Crew Portal grid")}
            </span>
            <input
              type="checkbox"
              checked={showPortalTile}
              onChange={(e) => updateSetting({ reportsPortalTile: e.target.checked })}
              className="w-4 h-4 accent-rose-600 cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* Assign Reports Officers */}
      <div
        className="rounded-xl border p-3 sm:p-4 space-y-3"
        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
          <h4 className="text-xs font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
            <ShieldCheck className="w-4 h-4 text-amber-500" />
            <span>{lbl("مسؤولو التبليغات (عرض ومراجعة جميع البلاغات)", "Reports Officers (View & Review All Reports)")}</span>
          </h4>
          <span className="text-[10.5px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
            ({officers.length})
          </span>
        </div>

        <form onSubmit={handleAssignOfficer} className="flex flex-col sm:flex-row gap-2">
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="flex-1 px-3 py-2 rounded-lg border text-xs outline-none"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          >
            <option value="">
              {lbl("اختر مستخدماً لتعيينه كمسؤول تبليغات...", "Select user to assign as Reports Officer...")}
            </option>
            {availableUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name || u.username || u.email} {u.role ? `— ${u.role}` : ""}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!selectedUserId || Boolean(busyUserId)}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{lbl("تعيين كمسؤول", "Assign Officer")}</span>
          </button>
        </form>

        {officers.length === 0 ? (
          <div className="py-4 text-center text-[11px]" style={{ color: "var(--text-muted)" }}>
            {lbl(
              "لم يُعيَّن مسؤول مخصص بعد — المدراء بصلاحية (*) يمكنهم عرض البلاغات افتراضياً، بينما المستخدمون العاديون للتبليغ فقط.",
              "No dedicated officer assigned yet — full admins (*) can view reports by default; regular users can only submit."
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {officers.map((u) => (
              <div
                key={u.id}
                className="p-2.5 rounded-lg border flex items-center justify-between gap-2"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                    {u.name || u.username || u.email}
                  </div>
                  <div className="text-[10px] font-mono truncate" style={{ color: "var(--text-muted)" }}>
                    {u.email || u.role || "—"}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyUserId === String(u.id)}
                  onClick={() => handleRemoveOfficer(u)}
                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15 cursor-pointer"
                  title={lbl("إزالة", "Remove")}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default ReportsSettingsTab;
