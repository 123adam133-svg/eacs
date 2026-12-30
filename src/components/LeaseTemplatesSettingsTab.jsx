/* ═══════════════════════════════════════════════════════════
 * LEASE TEMPLATES SETTINGS TAB
 * Configure leased / charter flight models (ACMI, Wet/Dry Lease, Charter)
 * that link directly from Schedule flights into separate commercial data.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo } from "react";
import {
  Briefcase,
  Plus,
  Edit2,
  Trash2,
  RotateCcw,
  Check,
  X,
  FileText,
  DollarSign,
  Plane,
  Palette,
  Power,
} from "lucide-react";
import {
  LEASE_TYPES,
  LEASE_BILLING_MODES,
  LEASE_COLOR_THEMES,
  LEASE_TEMPLATES_EVENT,
  getLeaseTemplatesSync,
  saveLeaseTemplate,
  deleteLeaseTemplate,
  resetLeaseTemplatesToDefault,
  getLeaseColorTheme,
  getLeaseTypeMeta,
} from "../utils/leasedFlightsService";
import { readSheetCache } from "../api";
import { showToast, confirmAction } from "../utils/dialog";
import { useBiText } from "../contexts";

const CURRENCIES = ["USD", "EUR", "GBP", "LYD", "AED", "SAR", "EGP"];
const FLIGHT_TYPE_CHOICES = [
  { key: "CHARTER", labelAr: "تأجير / خاص (CHARTER)", labelEn: "CHARTER" },
  { key: "PAX", labelAr: "ركاب (PAX)", labelEn: "PAX" },
  { key: "CARGO", labelAr: "شحن (CARGO)", labelEn: "CARGO" },
  { key: "AMBULANCE", labelAr: "إسعاف جوي (AMBULANCE)", labelEn: "AMBULANCE" },
  { key: "FERRY", labelAr: "نقل / فيري (FERRY)", labelEn: "FERRY" },
];

const EMPTY_DRAFT = {
  id: "",
  code: "",
  nameAr: "",
  nameEn: "",
  leaseType: "ACMI",
  lesseeName: "",
  lesseeContact: "",
  contractRef: "",
  billingMode: "PER_HOUR",
  rate: 0,
  currency: "USD",
  defaultFlightType: "CHARTER",
  defaultAcft: "",
  color: "amber",
  includedServices: "",
  notes: "",
  active: true,
};

export function LeaseTemplatesSettingsTab({ fleet: fleetProp }) {
  const lbl = useBiText();
  const [templates, setTemplates] = useState(() => getLeaseTemplatesSync());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(EMPTY_DRAFT);

  const fleetList = useMemo(() => {
    if (Array.isArray(fleetProp) && fleetProp.length > 0) return fleetProp;
    return readSheetCache("Fleet", []);
  }, [fleetProp]);

  const reload = () => setTemplates(getLeaseTemplatesSync());

  useEffect(() => {
    const handler = () => reload();
    window.addEventListener(LEASE_TEMPLATES_EVENT, handler);
    return () => window.removeEventListener(LEASE_TEMPLATES_EVENT, handler);
  }, []);

  const openNew = () => {
    setDraft({
      ...EMPTY_DRAFT,
      id: `tpl_${Date.now()}`,
      code: `LEASE-${String(templates.length + 1).padStart(2, "0")}`,
    });
    setEditingId(null);
    setIsModalOpen(true);
  };

  const openEdit = (tpl) => {
    setDraft({
      ...EMPTY_DRAFT,
      ...tpl,
      rate: tpl.rate ?? 0,
      active: tpl.active !== false,
    });
    setEditingId(tpl.id);
    setIsModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!String(draft.code || "").trim() || !String(draft.nameAr || "").trim()) {
      showToast(
        lbl("يرجى إدخال رمز النموذج والاسم بالعربية", "Please enter template code and Arabic name"),
        "warning"
      );
      return;
    }
    const saved = saveLeaseTemplate({
      ...draft,
      id: editingId || draft.id || `tpl_${Date.now()}`,
      isDefault: draft.isDefault && editingId ? true : false,
    });
    if (saved) {
      reload();
      setIsModalOpen(false);
      showToast(
        lbl(`تم حفظ نموذج التأجير: ${saved.code}`, `Lease template saved: ${saved.code}`),
        "success"
      );
    }
  };

  const handleToggleActive = (tpl) => {
    saveLeaseTemplate({
      ...tpl,
      active: tpl.active === false,
    });
    reload();
  };

  const handleDelete = async (tpl) => {
    const ok = await confirmAction(
      lbl(
        `هل تريد حذف نموذج التأجير (${tpl.code} — ${tpl.nameAr})؟ لن تتأثر بيانات الرحلات المحفوظة سابقاً.`,
        `Delete lease template (${tpl.code})? Existing leased flight records will be preserved.`
      )
    );
    if (!ok) return;
    deleteLeaseTemplate(tpl.id);
    reload();
    showToast(lbl("تم حذف النموذج بنجاح", "Template deleted"), "success");
  };

  const handleReset = async () => {
    const ok = await confirmAction(
      lbl(
        "استعادة نماذج التأجير الافتراضية (ACMI-01, WET-01, CHT-VIP)؟",
        "Restore default lease templates (ACMI-01, WET-01, CHT-VIP)?"
      )
    );
    if (!ok) return;
    resetLeaseTemplatesToDefault();
    reload();
    showToast(lbl("تمت استعادة النماذج الافتراضية", "Default templates restored"), "success");
  };

  const previewTheme = getLeaseColorTheme(draft.color);
  const previewType = getLeaseTypeMeta(draft.leaseType);

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div
        className="p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-white"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Briefcase className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3
              className="text-sm font-bold flex items-center gap-2"
              style={{ color: "var(--text-primary)" }}
            >
              <span>{lbl("نماذج الرحلات المؤجرة والتشغيل للغير", "Leased & Charter Flight Templates")}</span>
              <span
                className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded border"
                style={{
                  borderColor: "var(--border-default)",
                  color: "var(--text-secondary)",
                }}
              >
                {templates.length}
              </span>
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "إنشاء نماذج عقود (ACMI / Wet / Dry / Charter) لربطها بالرحلات في الجدول وحفظ بياناتها في سجل منفصل للتقارير",
                "Define lease & charter models to link from Schedule flights with isolated reporting records"
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-secondary)",
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{lbl("استعادة الافتراضي", "Reset Default")}</span>
          </button>

          <button
            type="button"
            onClick={openNew}
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 transition hover:opacity-90"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lbl("إضافة نموذج تأجير", "Add Lease Template")}</span>
          </button>
        </div>
      </div>

      {/* Templates Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {templates.map((tpl) => {
          const theme = getLeaseColorTheme(tpl.color);
          const typeMeta = getLeaseTypeMeta(tpl.leaseType);
          const billingMeta =
            LEASE_BILLING_MODES.find((b) => b.key === tpl.billingMode) || LEASE_BILLING_MODES[0];
          const isActive = tpl.active !== false;

          return (
            <div
              key={tpl.id}
              className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 transition ${
                isActive ? "" : "opacity-60"
              }`}
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-default)",
              }}
            >
              <div className="space-y-2.5">
                {/* Top row: Code + Type + Actions */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: theme.dotHex }}
                    />
                    <span
                      className={`font-mono tabular-nums text-xs font-extrabold px-2 py-0.5 rounded border ${theme.softBgClass} ${theme.borderClass} ${theme.textClass}`}
                    >
                      {tpl.code}
                    </span>
                    <span
                      className="text-[11px] font-semibold truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {lbl(typeMeta.labelAr, typeMeta.labelEn)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(tpl)}
                      className={`p-1 rounded border transition ${
                        isActive
                          ? "text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10"
                          : "text-slate-400 border-slate-500/20"
                      }`}
                      title={isActive ? lbl("مفعّل (انقر للتعطيل)", "Active") : lbl("معطّل (انقر للتفعيل)", "Inactive")}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(tpl)}
                      className="p-1 rounded text-slate-400 hover:text-sky-600 transition"
                      title={lbl("تعديل", "Edit")}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(tpl)}
                      className="p-1 rounded text-slate-400 hover:text-rose-600 transition"
                      title={lbl("حذف", "Delete")}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Names */}
                <div>
                  <div className="text-sm font-bold leading-snug" style={{ color: "var(--text-primary)" }}>
                    {tpl.nameAr}
                  </div>
                  {tpl.nameEn && (
                    <div className="text-[11px] font-medium mt-0.5" style={{ color: "var(--text-muted)" }}>
                      {tpl.nameEn}
                    </div>
                  )}
                </div>

                {/* Key Commercial Parameters */}
                <div
                  className="grid grid-cols-2 gap-x-3 gap-y-1.5 p-2.5 rounded-lg border text-xs"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                  }}
                >
                  <div>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>
                      {lbl("آلية الاحتساب", "Billing")}
                    </span>
                    <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                      {lbl(billingMeta.labelAr, billingMeta.labelEn)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>
                      {lbl("التعريفة الافتراضية", "Default Rate")}
                    </span>
                    <span className="font-mono tabular-nums font-bold" style={{ color: "var(--text-primary)" }}>
                      {tpl.billingMode === "NONE"
                        ? "—"
                        : `${Number(tpl.rate || 0).toLocaleString()} ${tpl.currency || "USD"}`}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>
                      {lbl("الجهة / المستأجر", "Lessee / Client")}
                    </span>
                    <span className="font-medium truncate block" style={{ color: "var(--text-primary)" }}>
                      {tpl.lesseeName || lbl("يُحدد عند الرحلة", "Set per flight")}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] block" style={{ color: "var(--text-muted)" }}>
                      {lbl("رقم العقد / الطائرة", "Contract / A/C")}
                    </span>
                    <span className="font-mono tabular-nums font-medium truncate block" style={{ color: "var(--text-primary)" }}>
                      {tpl.contractRef || "—"}
                      {tpl.defaultAcft ? ` · ${tpl.defaultAcft}` : ""}
                    </span>
                  </div>
                </div>

                {tpl.includedServices && (
                  <div className="text-[11px] leading-snug" style={{ color: "var(--text-secondary)" }}>
                    <span className="font-semibold" style={{ color: "var(--text-muted)" }}>
                      {lbl("الخدمات المشمولة: ", "Included: ")}
                    </span>
                    {tpl.includedServices}
                  </div>
                )}
              </div>

              {/* Live Row Preview in Schedule */}
              <div className="pt-2 border-t" style={{ borderColor: "var(--border-default)" }}>
                <div className="text-[10px] mb-1" style={{ color: "var(--text-muted)" }}>
                  {lbl("شكل السطر في جدول الرحلات:", "Schedule Row Preview:")}
                </div>
                <div
                  className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-[11px] ${theme.rowClass}`}
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: theme.dotHex }}
                    />
                    <span className="font-mono tabular-nums font-bold" style={{ color: "var(--text-primary)" }}>
                      FLT-901
                    </span>
                    <span className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border ${theme.softBgClass} ${theme.borderClass} ${theme.textClass}`}>
                      {lbl("مؤجرة", "LEASED")} · {tpl.code}
                    </span>
                  </div>
                  <span className="truncate font-semibold" style={{ color: "var(--text-secondary)" }}>
                    {tpl.lesseeName || tpl.contractRef || typeMeta.key}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Template Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/50">
          <div
            className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            {/* Modal Header */}
            <div
              className="px-5 py-3.5 border-b flex items-center justify-between"
              style={{ borderColor: "var(--border-default)" }}
            >
              <div className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-amber-500" />
                <h4 className="text-sm font-bold">
                  {editingId
                    ? lbl("تعديل نموذج رحلة مؤجرة", "Edit Lease Flight Template")
                    : lbl("إضافة نموذج رحلة مؤجرة جديد", "New Lease Flight Template")}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg hover:opacity-75"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4 overflow-y-auto">
              {/* Row 1: Code, Lease Type, Color */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-secondary)" }}>
                    {lbl("رمز النموذج *", "Template Code *")}
                  </label>
                  <input
                    type="text"
                    required
                    value={draft.code}
                    onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })}
                    placeholder="ACMI-01"
                    className="w-full px-3 py-2 rounded-lg border text-xs font-mono uppercase outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-secondary)" }}>
                    {lbl("نوع التأجير", "Lease Type")}
                  </label>
                  <select
                    value={draft.leaseType}
                    onChange={(e) => setDraft({ ...draft, leaseType: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {LEASE_TYPES.map((lt) => (
                      <option key={lt.key} value={lt.key}>
                        {lbl(lt.labelAr, lt.labelEn)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-secondary)" }}>
                    {lbl("لون التمييز بالجدول", "Schedule Highlight")}
                  </label>
                  <select
                    value={draft.color}
                    onChange={(e) => setDraft({ ...draft, color: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {LEASE_COLOR_THEMES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {lbl(c.labelAr, c.labelEn)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 2: Names */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-secondary)" }}>
                    {lbl("اسم النموذج (عربي) *", "Template Name (Arabic) *")}
                  </label>
                  <input
                    type="text"
                    required
                    value={draft.nameAr}
                    onChange={(e) => setDraft({ ...draft, nameAr: e.target.value })}
                    placeholder="نموذج تأجير شامل ACMI"
                    className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-secondary)" }}>
                    {lbl("اسم النموذج (إنجليزي)", "Template Name (English)")}
                  </label>
                  <input
                    type="text"
                    value={draft.nameEn}
                    onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })}
                    placeholder="Standard ACMI Lease Model"
                    className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              </div>

              {/* Row 3: Lessee & Contract */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-secondary)" }}>
                    {lbl("الجهة المستأجرة الافتراضية", "Default Lessee / Client")}
                  </label>
                  <input
                    type="text"
                    value={draft.lesseeName}
                    onChange={(e) => setDraft({ ...draft, lesseeName: e.target.value })}
                    placeholder={lbl("مثال: شركة الطيران الشريكة", "e.g. Partner Airlines")}
                    className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-secondary)" }}>
                    {lbl("جهة الاتصال / البريد", "Lessee Contact")}
                  </label>
                  <input
                    type="text"
                    value={draft.lesseeContact}
                    onChange={(e) => setDraft({ ...draft, lesseeContact: e.target.value })}
                    placeholder="ops@client.aero"
                    className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-secondary)" }}>
                    {lbl("مرجع / رقم العقد الافتراضي", "Default Contract Ref")}
                  </label>
                  <input
                    type="text"
                    value={draft.contractRef}
                    onChange={(e) => setDraft({ ...draft, contractRef: e.target.value })}
                    placeholder="ACMI-2026-01"
                    className="w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              </div>

              {/* Row 4: Billing */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="col-span-2">
                  <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-secondary)" }}>
                    {lbl("آلية الاحتساب", "Billing Mode")}
                  </label>
                  <select
                    value={draft.billingMode}
                    onChange={(e) => setDraft({ ...draft, billingMode: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {LEASE_BILLING_MODES.map((bm) => (
                      <option key={bm.key} value={bm.key}>
                        {lbl(bm.labelAr, bm.labelEn)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-secondary)" }}>
                    {lbl("التعريفة / السعر", "Rate")}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={draft.billingMode === "NONE"}
                    value={draft.rate}
                    onChange={(e) => setDraft({ ...draft, rate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-mono tabular-nums outline-none disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-secondary)" }}>
                    {lbl("العملة", "Currency")}
                  </label>
                  <select
                    value={draft.currency}
                    disabled={draft.billingMode === "NONE"}
                    onChange={(e) => setDraft({ ...draft, currency: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {CURRENCIES.map((cur) => (
                      <option key={cur} value={cur}>
                        {cur}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-secondary)" }}>
                    {lbl("نوع الرحلة", "Flight Type")}
                  </label>
                  <select
                    value={draft.defaultFlightType}
                    onChange={(e) => setDraft({ ...draft, defaultFlightType: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {FLIGHT_TYPE_CHOICES.map((ft) => (
                      <option key={ft.key} value={ft.key}>
                        {ft.key}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 5: Default Aircraft & Included Services */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-secondary)" }}>
                    {lbl("طائرة افتراضية (اختياري)", "Default Aircraft (Optional)")}
                  </label>
                  <select
                    value={draft.defaultAcft}
                    onChange={(e) => setDraft({ ...draft, defaultAcft: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <option value="">{lbl("— بدون تحديد مسبق —", "— None —")}</option>
                    {fleetList.map((ac) => (
                      <option key={ac.id || ac.reg} value={ac.reg}>
                        {ac.reg} {ac.type ? `(${ac.type})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-secondary)" }}>
                    {lbl("الخدمات المشمولة في العقد", "Included Services")}
                  </label>
                  <input
                    type="text"
                    value={draft.includedServices}
                    onChange={(e) => setDraft({ ...draft, includedServices: e.target.value })}
                    placeholder="Aircraft, Crew, Line Maintenance, Insurance..."
                    className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              </div>

              {/* Row 6: Notes */}
              <div>
                <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-secondary)" }}>
                  {lbl("ملاحظات النموذج الافتراضية", "Default Template Notes")}
                </label>
                <textarea
                  rows={2}
                  value={draft.notes}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                  placeholder={lbl("ملاحظات تُرفق تلقائياً مع السجل المنفصل للرحلة المؤجرة...", "Notes auto-attached to linked leased flight records...")}
                  className="w-full px-3 py-2 rounded-lg border text-xs outline-none resize-none"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              {/* Live Row Preview */}
              <div
                className="p-3 rounded-xl border space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div className="text-[11px] font-bold" style={{ color: "var(--text-muted)" }}>
                  {lbl("معاينة فورية لتمييز الرحلة في الجدول:", "Live Schedule Highlight Preview:")}
                </div>
                <div
                  className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2 text-xs ${previewTheme.rowClass}`}
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: previewTheme.dotHex }}
                    />
                    <span className="font-mono font-bold">5A-ONE · FLT-905</span>
                    <span
                      className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border ${previewTheme.softBgClass} ${previewTheme.borderClass} ${previewTheme.textClass}`}
                    >
                      {lbl("مؤجرة", "LEASED")} · {draft.code || "CODE"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                    <span>{draft.lesseeName || lbl(previewType.labelAr, previewType.labelEn)}</span>
                    {draft.contractRef && (
                      <span className="font-mono opacity-80">({draft.contractRef})</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Modal Actions */}
              <div
                className="pt-3 border-t flex items-center justify-end gap-2"
                style={{ borderColor: "var(--border-default)" }}
              >
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border text-xs font-semibold"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {lbl("إلغاء", "Cancel")}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-bold text-white flex items-center gap-1.5"
                  style={{ background: "var(--brand-gradient)" }}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{lbl("حفظ النموذج", "Save Template")}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
