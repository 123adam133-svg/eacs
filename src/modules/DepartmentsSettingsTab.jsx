/* ═══════════════════════════════════════════════════════════
 * DEPARTMENTS SETTINGS TAB — Theme-aware (CSS Variables)
 * إدارة أقسام الشركة / المستخدمين من الإعدادات
 * ═══════════════════════════════════════════════════════════ */
import React, { useEffect, useMemo, useState } from "react";
import {
  Building2,
  Plus,
  Edit2,
  Trash2,
  Save,
  RotateCcw,
  Check,
  X,
  Users,
  Search,
} from "lucide-react";
import { settingsAPI } from "../api";
import { showToast, confirmAction } from "../utils/dialog";
import { useBiText, useLangMode } from "../contexts";
import {
  DEFAULT_DEPARTMENTS,
  getDepartments,
  makeDepartmentId,
  syncDepartmentsCache,
  departmentMatchesUser,
} from "../utils/departments";

const EMPTY_DRAFT = {
  id: "",
  code: "",
  ar: "",
  en: "",
  active: true,
};

export function DepartmentsSettingsTab({
  settings,
  setSettings,
  users = [],
  setSyncStatus,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();

  const [departments, setDepartments] = useState(() => getDepartments(settings));
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [editingIdx, setEditingIdx] = useState(null); // null = closed, -1 = new, >=0 = edit
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setDepartments(getDepartments(settings));
    setDirty(false);
  }, [settings?.departments]);

  const userCountsByDept = useMemo(() => {
    const counts = {};
    departments.forEach((d) => {
      counts[d.id] = (users || []).filter((u) =>
        departmentMatchesUser(u?.department, d.id, departments)
      ).length;
    });
    return counts;
  }, [departments, users]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return departments.map((d, idx) => ({ d, idx }));
    return departments
      .map((d, idx) => ({ d, idx }))
      .filter(({ d }) =>
        String(d.ar || "").toLowerCase().includes(q) ||
        String(d.en || "").toLowerCase().includes(q) ||
        String(d.code || "").toLowerCase().includes(q)
      );
  }, [departments, search]);

  const openNew = () => {
    setEditingIdx(-1);
    setDraft({ ...EMPTY_DRAFT });
  };

  const openEdit = (idx) => {
    setEditingIdx(idx);
    setDraft({ ...departments[idx] });
  };

  const cancelEdit = () => {
    setEditingIdx(null);
    setDraft(EMPTY_DRAFT);
  };

  const persistDepartments = async (nextList, successMsg) => {
    setSaving(true);
    try {
      setSyncStatus?.("syncing");
      const synced = syncDepartmentsCache(nextList);
      await settingsAPI.save({ departments: synced });
      const fresh = await settingsAPI.get().catch(() => null);
      if (fresh && setSettings) setSettings(fresh);
      else if (setSettings) setSettings((prev) => ({ ...(prev || {}), departments: synced }));
      setDepartments(synced);
      setDirty(false);
      setSyncStatus?.("synced");
      if (successMsg) showToast(successMsg, "success");
    } catch (e) {
      showToast(lbl("فشل حفظ الأقسام: ", "Failed to save departments: ") + e.message, "error");
      setSyncStatus?.("error");
    } finally {
      setSaving(false);
    }
  };

  const handleApplyDraft = async () => {
    const ar = String(draft.ar || "").trim();
    const en = String(draft.en || "").trim();
    const code = String(draft.code || "").trim().toUpperCase();
    if (!ar && !en) {
      showToast(lbl("يرجى إدخال اسم القسم", "Please enter a department name"), "warning");
      return;
    }

    const finalAr = ar || en;
    const finalEn = en || ar;
    const duplicate = departments.some((d, i) => {
      if (i === editingIdx) return false;
      return (
        String(d.ar || "").trim().toLowerCase() === finalAr.toLowerCase() ||
        String(d.en || "").trim().toLowerCase() === finalEn.toLowerCase()
      );
    });
    if (duplicate) {
      showToast(lbl("هذا القسم موجود بالفعل", "This department already exists"), "warning");
      return;
    }

    let next;
    if (editingIdx === -1) {
      const id = `${makeDepartmentId(finalEn || finalAr)}`;
      const uniqueId = departments.some((d) => d.id === id) ? `${id}_${Date.now()}` : id;
      next = [
        ...departments,
        { id: uniqueId, code, ar: finalAr, en: finalEn, active: draft.active !== false },
      ];
    } else {
      next = departments.map((d, i) =>
        i === editingIdx
          ? { ...d, code, ar: finalAr, en: finalEn, active: draft.active !== false }
          : d
      );
    }

    cancelEdit();
    await persistDepartments(
      next,
      editingIdx === -1
        ? lbl("تمت إضافة القسم وحفظه", "Department added and saved")
        : lbl("تم تحديث القسم وحفظه", "Department updated and saved")
    );
  };

  const handleToggleActive = async (idx) => {
    const next = departments.map((d, i) =>
      i === idx ? { ...d, active: d.active === false } : d
    );
    setDepartments(next);
    setDirty(true);
    await persistDepartments(next);
  };

  const handleDelete = async (idx) => {
    const target = departments[idx];
    if (!target) return;
    const ok = await confirmAction(
      lbl(
        `حذف قسم "${target.ar || target.en}"؟ لن تُحذف حسابات المستخدمين المرتبطة به.`,
        `Delete department "${target.en || target.ar}"? Users assigned to it will not be deleted.`
      )
    );
    if (!ok) return;
    const next = departments.filter((_, i) => i !== idx);
    await persistDepartments(next, lbl("تم حذف القسم", "Department deleted"));
  };

  const handleResetDefaults = async () => {
    const ok = await confirmAction(
      lbl(
        "استعادة قائمة الأقسام الافتراضية؟ سيتم استبدال التعديلات الحالية.",
        "Reset departments to default list? Custom changes will be replaced."
      )
    );
    if (!ok) return;
    await persistDepartments(
      DEFAULT_DEPARTMENTS.map((d) => ({ ...d })),
      lbl("تمت استعادة الأقسام الافتراضية", "Default departments restored")
    );
  };

  const activeCount = departments.filter((d) => d.active !== false).length;

  return (
    <div
      dir={langMode === "en" ? "ltr" : "rtl"}
      className="w-full space-y-3 fade-in"
    >
      {/* Header */}
      <div
        className="rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
        style={{
          backgroundColor: "var(--bg-card)",
          border: "1px solid var(--border-default)",
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Building2 className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <h2
              className="text-sm font-bold leading-tight truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {lbl("إدارة الأقسام", "Departments")}
            </h2>
            <p className="text-[11.5px] mt-0.5 truncate" style={{ color: "var(--text-muted)" }}>
              {lbl(
                `تظهر هذه الأقسام تلقائياً في شاشة المستخدمين (${activeCount} نشط من ${departments.length})`,
                `Used in Users forms and department filters (${activeCount} active of ${departments.length})`
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative w-44">
            <Search
              className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lbl("بحث في الأقسام...", "Search departments...")}
              className="w-full h-8 rounded-lg ps-8 pe-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
              style={{
                backgroundColor: "var(--bg-app)",
                border: "1px solid var(--border-default)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          <button
            type="button"
            onClick={handleResetDefaults}
            disabled={saving}
            className="h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition hover:opacity-85 disabled:opacity-50 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
            title={lbl("استعادة الافتراضي", "Reset defaults")}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{lbl("الافتراضي", "Defaults")}</span>
          </button>

          {dirty && (
            <button
              type="button"
              onClick={() => persistDepartments(departments, lbl("تم حفظ التغييرات", "Changes saved"))}
              disabled={saving}
              className="h-8 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{lbl("حفظ", "Save")}</span>
            </button>
          )}

          <button
            type="button"
            onClick={openNew}
            disabled={saving}
            className="h-8 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lbl("إضافة قسم", "Add Department")}</span>
          </button>
        </div>
      </div>

      {/* Inline Add / Edit Form */}
      {editingIdx !== null && (
        <div
          className="rounded-xl p-3.5 space-y-3"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px solid var(--brand-primary)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {editingIdx === -1
                ? lbl("إضافة قسم جديد", "New Department")
                : lbl("تعديل القسم", "Edit Department")}
            </span>
            <button
              type="button"
              onClick={cancelEdit}
              className="p-1 rounded-md hover:opacity-75 cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <label className="sm:col-span-5 space-y-1">
              <span className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("الاسم بالعربية", "Arabic Name")}
              </span>
              <input
                type="text"
                dir="rtl"
                value={draft.ar}
                onChange={(e) => setDraft({ ...draft, ar: e.target.value })}
                placeholder={lbl("مثال: قسم خدمات الطيران", "e.g. قسم خدمات الطيران")}
                className="w-full h-8 px-2.5 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                style={{
                  backgroundColor: "var(--bg-app)",
                  border: "1px solid var(--border-default)",
                  color: "var(--text-primary)",
                }}
              />
            </label>

            <label className="sm:col-span-5 space-y-1">
              <span className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("الاسم بالإنجليزية", "English Name")}
              </span>
              <input
                type="text"
                dir="ltr"
                value={draft.en}
                onChange={(e) => setDraft({ ...draft, en: e.target.value })}
                placeholder="e.g. Flight Services"
                className="w-full h-8 px-2.5 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                style={{
                  backgroundColor: "var(--bg-app)",
                  border: "1px solid var(--border-default)",
                  color: "var(--text-primary)",
                }}
              />
            </label>

            <label className="sm:col-span-2 space-y-1">
              <span className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("رمز مختصر", "Code")}
              </span>
              <input
                type="text"
                dir="ltr"
                maxLength={8}
                value={draft.code}
                onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })}
                placeholder="FSV"
                className="w-full h-8 px-2.5 rounded-lg text-xs font-mono uppercase focus:outline-none focus:ring-1 focus:ring-sky-500"
                style={{
                  backgroundColor: "var(--bg-app)",
                  border: "1px solid var(--border-default)",
                  color: "var(--text-primary)",
                }}
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: "var(--text-primary)" }}>
              <input
                type="checkbox"
                checked={draft.active !== false}
                onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                className="rounded border-slate-300"
              />
              <span>{lbl("نشط (يظهر في القوائم)", "Active (shown in dropdowns)")}</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cancelEdit}
                className="h-8 px-3 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                {lbl("إلغاء", "Cancel")}
              </button>
              <button
                type="button"
                onClick={handleApplyDraft}
                disabled={saving}
                className="h-8 px-3.5 rounded-lg text-xs font-bold flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{lbl("حفظ القسم", "Save Department")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Departments Table / List */}
      <div
        className="rounded-xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-card)",
          border: "1px solid var(--border-default)",
        }}
      >
        {filtered.length === 0 ? (
          <div className="py-10 text-center text-xs" style={{ color: "var(--text-muted)" }}>
            {lbl("لا توجد أقسام مطابقة", "No matching departments")}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr
                  className="border-b text-[11px]"
                  style={{
                    borderColor: "var(--border-default)",
                    backgroundColor: "var(--bg-app)",
                    color: "var(--text-muted)",
                  }}
                >
                  <th className="py-2.5 px-3 text-start font-semibold w-20">{lbl("الرمز", "Code")}</th>
                  <th className="py-2.5 px-3 text-start font-semibold">{lbl("اسم القسم (عربي)", "Department (AR)")}</th>
                  <th className="py-2.5 px-3 text-start font-semibold">{lbl("اسم القسم (إنجليزي)", "Department (EN)")}</th>
                  <th className="py-2.5 px-3 text-center font-semibold w-28">{lbl("المستخدمون", "Users")}</th>
                  <th className="py-2.5 px-3 text-center font-semibold w-24">{lbl("الحالة", "Status")}</th>
                  <th className="py-2.5 px-3 text-end font-semibold w-24">{lbl("إجراء", "Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(({ d, idx }) => {
                  const count = userCountsByDept[d.id] || 0;
                  const isActive = d.active !== false;
                  return (
                    <tr
                      key={d.id}
                      className="border-b last:border-b-0 transition-colors hover:bg-sky-500/[0.03]"
                      style={{ borderColor: "var(--border-default)" }}
                    >
                      <td className="py-2.5 px-3 font-mono text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                        {d.code || "—"}
                      </td>
                      <td className="py-2.5 px-3 font-semibold" style={{ color: "var(--text-primary)" }}>
                        {d.ar}
                      </td>
                      <td className="py-2.5 px-3" style={{ color: "var(--text-muted)" }}>
                        {d.en}
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums">
                        <span
                          className="inline-flex items-center gap-1 text-[11px] font-semibold"
                          style={{ color: count > 0 ? "var(--text-primary)" : "var(--text-muted)" }}
                        >
                          <Users className="w-3 h-3 opacity-60" />
                          {count}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(idx)}
                          disabled={saving}
                          className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold transition cursor-pointer ${
                            isActive
                              ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                              : "bg-slate-500/12 text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          {isActive ? lbl("نشط", "Active") : lbl("معطل", "Inactive")}
                        </button>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(idx)}
                            className="p-1.5 rounded-md hover:bg-sky-500/10 text-sky-600 dark:text-sky-400 cursor-pointer"
                            title={lbl("تعديل", "Edit")}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(idx)}
                            disabled={saving}
                            className="p-1.5 rounded-md hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 disabled:opacity-40 cursor-pointer"
                            title={lbl("حذف", "Delete")}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default DepartmentsSettingsTab;
