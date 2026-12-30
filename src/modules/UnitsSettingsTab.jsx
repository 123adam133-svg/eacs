/* ═══════════════════════════════════════════════════════════
 * UNITS SETTINGS TAB — Theme-aware (CSS Variables)
 * إدارة الوحدات التشغيلية (وحدة الترحيل، الضيافة، الفنية، إلخ)
 * مرتبطة بالمستخدمين والأطقم ودليل الاتصال في كل المنظومة
 * ═══════════════════════════════════════════════════════════ */
import React, { useEffect, useMemo, useState } from "react";
import {
  Layers,
  Plus,
  Edit2,
  Trash2,
  Save,
  RotateCcw,
  Check,
  X,
  Users,
  Search,
  Phone,
} from "lucide-react";
import { settingsAPI } from "../api";
import { showToast, confirmAction } from "../utils/dialog";
import { useBiText, useLangMode } from "../contexts";
import {
  DEFAULT_UNITS,
  getUnits,
  makeUnitId,
  syncUnitsCache,
  unitMatchesUser,
} from "../utils/units";
import { getDepartments, getDepartmentLabel } from "../utils/departments";

const EMPTY_DRAFT = {
  id: "",
  code: "",
  ar: "",
  en: "",
  phone: "",
  departmentId: "",
  active: true,
};

export function UnitsSettingsTab({
  settings,
  setSettings,
  users = [],
  crew = [],
  setSyncStatus,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();

  const [units, setUnits] = useState(() => getUnits(settings));
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [editingIdx, setEditingIdx] = useState(null); // null = closed, -1 = new, >=0 = edit
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const departments = useMemo(() => getDepartments(settings), [settings]);

  useEffect(() => {
    setUnits(getUnits(settings));
    setDirty(false);
  }, [settings?.units]);

  const userCountsByUnit = useMemo(() => {
    const counts = {};
    units.forEach((u) => {
      const seenIds = new Set();
      let count = 0;
      (users || []).forEach((usr) => {
        if (unitMatchesUser(usr?.unit, u.id, units)) {
          count += 1;
          if (usr.crewId) seenIds.add(String(usr.crewId));
        }
      });
      (crew || []).forEach((c) => {
        if (seenIds.has(String(c?.id))) return;
        if (unitMatchesUser(c?.unit, u.id, units)) count += 1;
      });
      counts[u.id] = count;
    });
    return counts;
  }, [units, users, crew]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return units.map((u, idx) => ({ u, idx }));
    return units
      .map((u, idx) => ({ u, idx }))
      .filter(({ u }) =>
        String(u.ar || "").toLowerCase().includes(q) ||
        String(u.en || "").toLowerCase().includes(q) ||
        String(u.code || "").toLowerCase().includes(q) ||
        String(u.phone || "").toLowerCase().includes(q)
      );
  }, [units, search]);

  const openNew = () => {
    setEditingIdx(-1);
    setDraft({ ...EMPTY_DRAFT });
  };

  const openEdit = (idx) => {
    setEditingIdx(idx);
    setDraft({ ...EMPTY_DRAFT, ...units[idx] });
  };

  const cancelEdit = () => {
    setEditingIdx(null);
    setDraft(EMPTY_DRAFT);
  };

  const persistUnits = async (nextList, successMsg) => {
    setSaving(true);
    try {
      setSyncStatus?.("syncing");
      const synced = syncUnitsCache(nextList);
      await settingsAPI.save({ units: synced });
      const fresh = await settingsAPI.get().catch(() => null);
      if (fresh && setSettings) setSettings(fresh);
      else if (setSettings) setSettings((prev) => ({ ...(prev || {}), units: synced }));
      setUnits(synced);
      setDirty(false);
      setSyncStatus?.("synced");
      if (successMsg) showToast(successMsg, "success");
    } catch (e) {
      showToast(lbl("فشل حفظ الوحدات: ", "Failed to save units: ") + e.message, "error");
      setSyncStatus?.("error");
    } finally {
      setSaving(false);
    }
  };

  const handleApplyDraft = async () => {
    const ar = String(draft.ar || "").trim();
    const en = String(draft.en || "").trim();
    const code = String(draft.code || "").trim().toUpperCase();
    const phone = String(draft.phone || "").trim();
    const departmentId = String(draft.departmentId || "").trim();
    if (!ar && !en) {
      showToast(lbl("يرجى إدخال اسم الوحدة", "Please enter a unit name"), "warning");
      return;
    }

    const finalAr = ar || en;
    const finalEn = en || ar;
    const duplicate = units.some((u, i) => {
      if (i === editingIdx) return false;
      return (
        String(u.ar || "").trim().toLowerCase() === finalAr.toLowerCase() ||
        String(u.en || "").trim().toLowerCase() === finalEn.toLowerCase()
      );
    });
    if (duplicate) {
      showToast(lbl("هذه الوحدة موجودة بالفعل", "This unit already exists"), "warning");
      return;
    }

    let next;
    if (editingIdx === -1) {
      const id = makeUnitId(finalEn || finalAr);
      const uniqueId = units.some((u) => u.id === id) ? `${id}_${Date.now()}` : id;
      next = [
        ...units,
        { id: uniqueId, code, ar: finalAr, en: finalEn, phone, departmentId, active: draft.active !== false },
      ];
    } else {
      next = units.map((u, i) =>
        i === editingIdx
          ? { ...u, code, ar: finalAr, en: finalEn, phone, departmentId, active: draft.active !== false }
          : u
      );
    }

    cancelEdit();
    await persistUnits(
      next,
      editingIdx === -1
        ? lbl("تمت إضافة الوحدة وحفظها", "Unit added and saved")
        : lbl("تم تحديث الوحدة وحفظها", "Unit updated and saved")
    );
  };

  const handleToggleActive = async (idx) => {
    const next = units.map((u, i) =>
      i === idx ? { ...u, active: u.active === false } : u
    );
    setUnits(next);
    setDirty(true);
    await persistUnits(next);
  };

  const handleDelete = async (idx) => {
    const target = units[idx];
    if (!target) return;
    const ok = await confirmAction(
      lbl(
        `حذف وحدة "${target.ar || target.en}"؟ لن تُحذف حسابات المستخدمين المرتبطة بها.`,
        `Delete unit "${target.en || target.ar}"? Users assigned to it will not be deleted.`
      )
    );
    if (!ok) return;
    const next = units.filter((_, i) => i !== idx);
    await persistUnits(next, lbl("تم حذف الوحدة", "Unit deleted"));
  };

  const handleResetDefaults = async () => {
    const ok = await confirmAction(
      lbl(
        "استعادة قائمة الوحدات الافتراضية؟ سيتم استبدال التعديلات الحالية.",
        "Reset units to default list? Custom changes will be replaced."
      )
    );
    if (!ok) return;
    await persistUnits(
      DEFAULT_UNITS.map((u) => ({ ...u })),
      lbl("تمت استعادة الوحدات الافتراضية", "Default units restored")
    );
  };

  const activeCount = units.filter((u) => u.active !== false).length;

  const getDeptDisplay = (deptId) => {
    if (!deptId) return "—";
    const found = departments.find((d) => d.id === deptId);
    return found ? getDepartmentLabel(found, langMode) : deptId;
  };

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
            <Layers className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <h2
              className="text-sm font-bold leading-tight truncate"
              style={{ color: "var(--text-primary)" }}
            >
              {lbl("الوحدات التشغيلية", "Operational Units")}
            </h2>
            <p className="text-[11.5px] mt-0.5 truncate" style={{ color: "var(--text-muted)" }}>
              {lbl(
                `مرتبطة بالمستخدمين والأطقم وتظهر في دليل الاتصال (${activeCount} نشطة من ${units.length})`,
                `Linked to Users, Crew & Contact Directory (${activeCount} active of ${units.length})`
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
              placeholder={lbl("بحث في الوحدات...", "Search units...")}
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
              onClick={() => persistUnits(units, lbl("تم حفظ التغييرات", "Changes saved"))}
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
            <span>{lbl("إضافة وحدة", "Add Unit")}</span>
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
                ? lbl("إضافة وحدة جديدة", "New Unit")
                : lbl("تعديل الوحدة", "Edit Unit")}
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
            <label className="sm:col-span-4 space-y-1">
              <span className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("اسم الوحدة بالعربية", "Arabic Name")}
              </span>
              <input
                type="text"
                dir="rtl"
                value={draft.ar}
                onChange={(e) => setDraft({ ...draft, ar: e.target.value })}
                placeholder={lbl("مثال: وحدة الترحيل الجوي", "e.g. وحدة الترحيل الجوي")}
                className="w-full h-8 px-2.5 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                style={{
                  backgroundColor: "var(--bg-app)",
                  border: "1px solid var(--border-default)",
                  color: "var(--text-primary)",
                }}
              />
            </label>

            <label className="sm:col-span-4 space-y-1">
              <span className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("اسم الوحدة بالإنجليزية", "English Name")}
              </span>
              <input
                type="text"
                dir="ltr"
                value={draft.en}
                onChange={(e) => setDraft({ ...draft, en: e.target.value })}
                placeholder="e.g. Flight Dispatch Unit"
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
                placeholder="DSP"
                className="w-full h-8 px-2.5 rounded-lg text-xs font-mono uppercase focus:outline-none focus:ring-1 focus:ring-sky-500"
                style={{
                  backgroundColor: "var(--bg-app)",
                  border: "1px solid var(--border-default)",
                  color: "var(--text-primary)",
                }}
              />
            </label>

            <label className="sm:col-span-2 space-y-1">
              <span className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("هاتف / تحويلة الوحدة", "Phone / Ext")}
              </span>
              <input
                type="text"
                dir="ltr"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                placeholder="+218..."
                className="w-full h-8 px-2.5 rounded-lg text-xs font-mono focus:outline-none focus:ring-1 focus:ring-sky-500"
                style={{
                  backgroundColor: "var(--bg-app)",
                  border: "1px solid var(--border-default)",
                  color: "var(--text-primary)",
                }}
              />
            </label>

            <label className="sm:col-span-6 space-y-1">
              <span className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("القسم المرتبط (اختياري)", "Parent Department (optional)")}
              </span>
              <select
                value={draft.departmentId || ""}
                onChange={(e) => setDraft({ ...draft, departmentId: e.target.value })}
                className="w-full h-8 px-2.5 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                style={{
                  backgroundColor: "var(--bg-app)",
                  border: "1px solid var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">{lbl("— بدون ربط بقسم —", "— None —")}</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {getDepartmentLabel(d, langMode)}
                  </option>
                ))}
              </select>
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
              <span>{lbl("نشطة (تظهر في المستخدمين ودليل الاتصال)", "Active (shown in Users & Directory)")}</span>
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
                <span>{lbl("حفظ الوحدة", "Save Unit")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Units Table */}
      <div
        className="rounded-xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-card)",
          border: "1px solid var(--border-default)",
        }}
      >
        {filtered.length === 0 ? (
          <div className="py-10 text-center text-xs" style={{ color: "var(--text-muted)" }}>
            {lbl("لا توجد وحدات مطابقة", "No matching units")}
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
                  <th className="py-2.5 px-3 text-start font-semibold">{lbl("الوحدة (عربي)", "Unit (AR)")}</th>
                  <th className="py-2.5 px-3 text-start font-semibold">{lbl("الوحدة (إنجليزي)", "Unit (EN)")}</th>
                  <th className="py-2.5 px-3 text-start font-semibold">{lbl("القسم المرتبط", "Department")}</th>
                  <th className="py-2.5 px-3 text-start font-semibold w-32">{lbl("الهاتف", "Phone")}</th>
                  <th className="py-2.5 px-3 text-center font-semibold w-24">{lbl("الأعضاء", "Members")}</th>
                  <th className="py-2.5 px-3 text-center font-semibold w-24">{lbl("الحالة", "Status")}</th>
                  <th className="py-2.5 px-3 text-end font-semibold w-24">{lbl("إجراء", "Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(({ u, idx }) => {
                  const count = userCountsByUnit[u.id] || 0;
                  const isActive = u.active !== false;
                  return (
                    <tr
                      key={u.id}
                      className="border-b last:border-b-0 transition-colors hover:bg-sky-500/[0.03]"
                      style={{ borderColor: "var(--border-default)" }}
                    >
                      <td className="py-2.5 px-3 font-mono text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                        {u.code || "—"}
                      </td>
                      <td className="py-2.5 px-3 font-semibold" style={{ color: "var(--text-primary)" }}>
                        {u.ar}
                      </td>
                      <td className="py-2.5 px-3" style={{ color: "var(--text-muted)" }}>
                        {u.en}
                      </td>
                      <td className="py-2.5 px-3" style={{ color: "var(--text-muted)" }}>
                        {getDeptDisplay(u.departmentId)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px]" style={{ color: "var(--text-muted)" }}>
                        {u.phone ? (
                          <span className="inline-flex items-center gap-1" dir="ltr">
                            <Phone className="w-3 h-3 opacity-60" />
                            {u.phone}
                          </span>
                        ) : (
                          "—"
                        )}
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
                          {isActive ? lbl("نشطة", "Active") : lbl("معطلة", "Inactive")}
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

export default UnitsSettingsTab;
