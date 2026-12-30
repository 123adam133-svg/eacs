/* ═══════════════════════════════════════════════════════════
 * FLIGHT SETTINGS TAB — Flight Types, Flight Statuses & Aircraft Statuses
 * Full CRUD (Add / Edit / Delete / Reset) with live badge previews,
 * localStorage persistence, instant window events, and cloud sync.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo } from "react";
import {
  Plane,
  Plus,
  Edit2,
  Trash2,
  RotateCcw,
  Tag,
  Activity,
  X,
} from "lucide-react";
import {
  FLIGHT_COLOR_PRESETS,
  FLIGHT_TYPES_EVENT,
  FLIGHT_STATUSES_EVENT,
  getFlightTypes,
  saveFlightType,
  deleteFlightType,
  resetFlightTypes,
  getFlightStatuses,
  saveFlightStatus,
  deleteFlightStatus,
  resetFlightStatuses,
  getAircraftStatuses,
  saveAircraftStatus,
  deleteAircraftStatus,
  resetAircraftStatuses,
} from "../utils/flightSettings";
import { showToast, confirmAction } from "../utils/dialog";
import { useBiText } from "../contexts";

const AIRCRAFT_COLOR_OPTIONS = [
  { id: "emerald", labelAr: "أخضر زمردي", labelEn: "Emerald", bg: "bg-emerald-500/20", border: "border-emerald-500/40", text: "text-emerald-700 dark:text-emerald-300", dot: "#10b981" },
  { id: "blue", labelAr: "أزرق قياسي", labelEn: "Blue", bg: "bg-blue-500/20", border: "border-blue-500/40", text: "text-blue-700 dark:text-blue-300", dot: "#2563eb" },
  { id: "sky", labelAr: "سماوي جوي", labelEn: "Sky", bg: "bg-sky-500/20", border: "border-sky-500/40", text: "text-sky-700 dark:text-sky-300", dot: "#0284c7" },
  { id: "indigo", labelAr: "نيلي", labelEn: "Indigo", bg: "bg-indigo-500/20", border: "border-indigo-500/40", text: "text-indigo-700 dark:text-indigo-300", dot: "#6366f1" },
  { id: "amber", labelAr: "كهرماني", labelEn: "Amber", bg: "bg-amber-500/20", border: "border-amber-500/40", text: "text-amber-700 dark:text-amber-300", dot: "#f59e0b" },
  { id: "orange", labelAr: "برتقالي", labelEn: "Orange", bg: "bg-orange-500/20", border: "border-orange-500/40", text: "text-orange-700 dark:text-orange-300", dot: "#f97316" },
  { id: "rose", labelAr: "أحمر تحذيري", labelEn: "Rose / AOG", bg: "bg-rose-500/20", border: "border-rose-500/40", text: "text-rose-700 dark:text-rose-300", dot: "#dc2626" },
  { id: "purple", labelAr: "بنفسجي", labelEn: "Purple", bg: "bg-purple-500/20", border: "border-purple-500/40", text: "text-purple-700 dark:text-purple-300", dot: "#a855f7" },
  { id: "teal", labelAr: "تركوازي", labelEn: "Teal", bg: "bg-teal-500/20", border: "border-teal-500/40", text: "text-teal-700 dark:text-teal-300", dot: "#0d9488" },
  { id: "slate", labelAr: "رمادي", labelEn: "Slate", bg: "bg-slate-500/20", border: "border-slate-500/40", text: "text-slate-700 dark:text-slate-300", dot: "#64748b" },
];

function sanitizeKey(raw) {
  return String(raw || "")
    .toUpperCase()
    .replace(/\s+/g, "_")
    .replace(/[^A-Z0-9_-]/g, "");
}

export function FlightSettingsTab() {
  const lbl = useBiText();
  const [activeTab, setActiveTab] = useState("types"); // "types" | "statuses" | "aircraft"

  const [flightTypes, setFlightTypes] = useState(() => getFlightTypes());
  const [flightStatuses, setFlightStatuses] = useState(() => getFlightStatuses());
  const [aircraftStatuses, setAircraftStatuses] = useState(() => getAircraftStatuses());

  // Shared modal state for Flight Types / Flight Statuses
  const [ftModal, setFtModal] = useState(null); // { mode: "types"|"statuses", originalKey: string|null }
  const [ftDraft, setFtDraft] = useState({
    key: "",
    ar: "",
    en: "",
    colorName: "sky",
  });

  // Aircraft status modal state
  const [acModalOpen, setAcModalOpen] = useState(false);
  const [acEditingId, setAcEditingId] = useState(null);
  const [acDraft, setAcDraft] = useState({
    id: "",
    code: "",
    labelAr: "",
    labelEn: "",
    color: "emerald",
  });

  useEffect(() => {
    const syncTypes = () => setFlightTypes(getFlightTypes());
    const syncStatuses = () => setFlightStatuses(getFlightStatuses());
    const syncAc = () => setAircraftStatuses(getAircraftStatuses());
    window.addEventListener(FLIGHT_TYPES_EVENT, syncTypes);
    window.addEventListener(FLIGHT_STATUSES_EVENT, syncStatuses);
    window.addEventListener("aeroops:aircraftStatusesChanged", syncAc);
    return () => {
      window.removeEventListener(FLIGHT_TYPES_EVENT, syncTypes);
      window.removeEventListener(FLIGHT_STATUSES_EVENT, syncStatuses);
      window.removeEventListener("aeroops:aircraftStatusesChanged", syncAc);
    };
  }, []);

  const tabs = useMemo(
    () => [
      {
        id: "types",
        label: lbl("نوع الرحلة", "Type of Flight"),
        count: flightTypes.length,
        icon: Tag,
      },
      {
        id: "statuses",
        label: lbl("حالة الرحلة", "Status of Flight"),
        count: flightStatuses.length,
        icon: Activity,
      },
      {
        id: "aircraft",
        label: lbl("أوضاع الطائرة", "Aircraft Statuses"),
        count: aircraftStatuses.length,
        icon: Plane,
      },
    ],
    [lbl, flightTypes.length, flightStatuses.length, aircraftStatuses.length]
  );

  /* ── Flight Types & Flight Statuses handlers ── */
  const openNewEntry = (mode) => {
    setFtDraft({
      key: "",
      ar: "",
      en: "",
      colorName: mode === "types" ? "sky" : "emerald",
    });
    setFtModal({ mode, originalKey: null });
  };

  const openEditEntry = (mode, item) => {
    const preset =
      FLIGHT_COLOR_PRESETS.find((p) => p.id === item.colorName) ||
      FLIGHT_COLOR_PRESETS.find((p) => p.dot === item.dot) ||
      FLIGHT_COLOR_PRESETS[0];
    setFtDraft({
      key: item.key || "",
      ar: item.ar || "",
      en: item.en || "",
      colorName: preset.id,
    });
    setFtModal({ mode, originalKey: item.key });
  };

  const handleSaveEntry = (e) => {
    e.preventDefault();
    if (!ftModal) return;
    const isTypes = ftModal.mode === "types";
    const cleanKey = sanitizeKey(ftDraft.key);
    const cleanAr = ftDraft.ar.trim();
    const cleanEn = ftDraft.en.trim();

    if (!cleanKey || (!cleanAr && !cleanEn)) {
      showToast(
        lbl("يرجى إدخال الرمز الإنجليزي والاسم", "Please enter the code and name"),
        "warning"
      );
      return;
    }

    const list = isTypes ? flightTypes : flightStatuses;
    const originalUpper = ftModal.originalKey
      ? String(ftModal.originalKey).toUpperCase().trim()
      : null;
    const duplicate = list.some(
      (item) =>
        String(item.key).toUpperCase() === cleanKey &&
        String(item.key).toUpperCase() !== originalUpper
    );
    if (duplicate) {
      showToast(
        lbl(`الرمز (${cleanKey}) موجود مسبقاً`, `Code (${cleanKey}) already exists`),
        "warning"
      );
      return;
    }

    const preset =
      FLIGHT_COLOR_PRESETS.find((p) => p.id === ftDraft.colorName) ||
      FLIGHT_COLOR_PRESETS[0];
    const payload = {
      key: cleanKey,
      ar: cleanAr || cleanEn,
      en: cleanEn || cleanAr,
      colorName: preset.id,
      color: preset.badge,
      dot: preset.dot,
    };

    const ok = isTypes
      ? saveFlightType(payload, ftModal.originalKey)
      : saveFlightStatus(payload, ftModal.originalKey);

    if (!ok) {
      showToast(lbl("تعذر الحفظ", "Failed to save"), "error");
      return;
    }

    if (isTypes) {
      setFlightTypes(getFlightTypes());
      showToast(lbl("تم حفظ نوع الرحلة وتطبيقه على النظام", "Flight type saved and applied"), "success");
    } else {
      setFlightStatuses(getFlightStatuses());
      showToast(lbl("تم حفظ حالة الرحلة وتطبيقها على النظام", "Flight status saved and applied"), "success");
    }
    setFtModal(null);
  };

  const handleDeleteEntry = async (mode, item) => {
    const isTypes = mode === "types";
    const list = isTypes ? flightTypes : flightStatuses;
    if (list.length <= 1) {
      showToast(
        lbl("لا يمكن حذف آخر عنصر في القائمة", "Cannot delete the last remaining item"),
        "warning"
      );
      return;
    }
    const okConfirm = await confirmAction(
      lbl(
        `هل تريد حذف ${isTypes ? "نوع الرحلة" : "حالة الرحلة"} (${item.ar || item.key})؟`,
        `Delete ${isTypes ? "flight type" : "flight status"} (${item.en || item.key})?`
      )
    );
    if (!okConfirm) return;

    const deleted = isTypes
      ? deleteFlightType(item.key)
      : deleteFlightStatus(item.key);
    if (!deleted) return;

    if (isTypes) {
      setFlightTypes(getFlightTypes());
      showToast(lbl("تم حذف نوع الرحلة", "Flight type deleted"), "success");
    } else {
      setFlightStatuses(getFlightStatuses());
      showToast(lbl("تم حذف حالة الرحلة", "Flight status deleted"), "success");
    }
  };

  const handleResetEntries = async (mode) => {
    const isTypes = mode === "types";
    const okConfirm = await confirmAction(
      lbl(
        isTypes
          ? "هل تريد استعادة قائمة أنواع الرحلات الافتراضية؟"
          : "هل تريد استعادة قائمة حالات الرحلات الافتراضية؟",
        isTypes
          ? "Restore default flight types?"
          : "Restore default flight statuses?"
      )
    );
    if (!okConfirm) return;
    if (isTypes) {
      resetFlightTypes();
      setFlightTypes(getFlightTypes());
      showToast(lbl("تمت استعادة أنواع الرحلات الافتراضية", "Default flight types restored"), "success");
    } else {
      resetFlightStatuses();
      setFlightStatuses(getFlightStatuses());
      showToast(lbl("تمت استعادة حالات الرحلات الافتراضية", "Default flight statuses restored"), "success");
    }
  };

  /* ── Aircraft Statuses handlers ── */
  const openNewAircraft = () => {
    setAcDraft({ id: "", code: "", labelAr: "", labelEn: "", color: "emerald" });
    setAcEditingId(null);
    setAcModalOpen(true);
  };

  const openEditAircraft = (st) => {
    setAcDraft({
      id: st.id,
      code: st.code || st.id.slice(0, 3),
      labelAr: st.labelAr || "",
      labelEn: st.labelEn || "",
      color: st.color || "emerald",
    });
    setAcEditingId(st.id);
    setAcModalOpen(true);
  };

  const handleSaveAircraft = (e) => {
    e.preventDefault();
    const cleanId = sanitizeKey(acDraft.id);
    if (!cleanId || !acDraft.labelAr.trim()) {
      showToast(
        lbl("يرجى ملء معرف الحالة والاسم بالعربية", "Please fill ID and Arabic name"),
        "warning"
      );
      return;
    }
    const col =
      AIRCRAFT_COLOR_OPTIONS.find((c) => c.id === acDraft.color) ||
      AIRCRAFT_COLOR_OPTIONS[0];
    saveAircraftStatus({
      id: cleanId,
      code: (acDraft.code || cleanId.slice(0, 3)).toUpperCase().trim(),
      labelAr: acDraft.labelAr.trim(),
      labelEn: acDraft.labelEn.trim() || acDraft.labelAr.trim(),
      color: acDraft.color,
      badgeBg: col.bg,
      badgeBorder: col.border,
      badgeText: col.text,
    });
    setAcModalOpen(false);
    setAircraftStatuses(getAircraftStatuses());
    showToast(lbl("تم حفظ وضع الطائرة", "Aircraft status saved"), "success");
  };

  const handleDeleteAircraft = async (st) => {
    if (aircraftStatuses.length <= 1) {
      showToast(
        lbl("لا يمكن حذف آخر عنصر في القائمة", "Cannot delete the last remaining item"),
        "warning"
      );
      return;
    }
    const okConfirm = await confirmAction(
      lbl(
        `هل تريد حذف وضع الطائرة (${st.labelAr || st.id})؟`,
        `Delete aircraft status (${st.labelEn || st.id})?`
      )
    );
    if (!okConfirm) return;
    deleteAircraftStatus(st.id);
    setAircraftStatuses(getAircraftStatuses());
    showToast(lbl("تم حذف وضع الطائرة", "Aircraft status deleted"), "success");
  };

  const handleResetAircraft = async () => {
    const okConfirm = await confirmAction(
      lbl("هل تريد استعادة أوضاع الطائرات الافتراضية؟", "Restore default aircraft statuses?")
    );
    if (!okConfirm) return;
    resetAircraftStatuses();
    setAircraftStatuses(getAircraftStatuses());
    showToast(lbl("تمت استعادة أوضاع الطائرات الافتراضية", "Default aircraft statuses restored"), "success");
  };

  const activePreset =
    FLIGHT_COLOR_PRESETS.find((p) => p.id === ftDraft.colorName) ||
    FLIGHT_COLOR_PRESETS[0];
  const activeAcColor =
    AIRCRAFT_COLOR_OPTIONS.find((c) => c.id === acDraft.color) ||
    AIRCRAFT_COLOR_OPTIONS[0];

  const isTypeTab = activeTab === "types";
  const currentList = isTypeTab ? flightTypes : flightStatuses;

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Sub-navigation bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b pb-3"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className="relative px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: active ? "var(--bg-card)" : "transparent",
                  color: active ? "var(--brand-primary)" : "var(--text-muted)",
                  border: active ? "1px solid var(--border-default)" : "1px solid transparent",
                }}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
                <span
                  className="text-[11px] font-mono tabular-nums opacity-75"
                  style={{ color: active ? "var(--brand-primary)" : "var(--text-muted)" }}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              activeTab === "aircraft"
                ? handleResetAircraft()
                : handleResetEntries(activeTab)
            }
            className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-muted)",
            }}
            title={lbl("استعادة القائمة الافتراضية", "Restore default list")}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{lbl("استعادة الافتراضي", "Reset Default")}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              activeTab === "aircraft"
                ? openNewAircraft()
                : openNewEntry(activeTab)
            }
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-white transition flex items-center gap-1.5 cursor-pointer hover:opacity-90"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {activeTab === "types"
                ? lbl("إضافة نوع رحلة", "Add Flight Type")
                : activeTab === "statuses"
                ? lbl("إضافة حالة رحلة", "Add Flight Status")
                : lbl("إضافة وضع طائرة", "Add Aircraft Status")}
            </span>
          </button>
        </div>
      </div>

      {/* Flight Types / Flight Statuses Panel */}
      {(activeTab === "types" || activeTab === "statuses") && (
        <div
          className="rounded-xl border overflow-hidden"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-default)",
          }}
        >
          <div
            className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2"
            style={{ borderColor: "var(--border-default)" }}
          >
            <div>
              <h3
                className="text-sm font-bold"
                style={{ color: "var(--text-primary)" }}
              >
                {isTypeTab
                  ? lbl("أنواع الرحلات (Type of Flight)", "Types of Flight")
                  : lbl("حالات الرحلات (Status of Flight)", "Statuses of Flight")}
              </h3>
              <p
                className="text-xs mt-0.5"
                style={{ color: "var(--text-muted)" }}
              >
                {isTypeTab
                  ? lbl(
                      "تُطبّق التغييرات فوراً على جدول الرحلات ودرج العمليات وإنشاء الرحلات السريع والبطاقات",
                      "Changes apply instantly to Schedule Board, Ops Drawer, Quick Hub, and Hover Cards"
                    )
                  : lbl(
                      "تُطبّق التغييرات فوراً على جدول الرحلات ودرج العمليات وإنشاء الرحلات وإكمال الرحلة",
                      "Changes apply instantly to Schedule Board, Ops Drawer, Quick Hub, and Complete Flight"
                    )}
              </p>
            </div>
            <span
              className="text-xs font-mono tabular-nums font-semibold"
              style={{ color: "var(--text-muted)" }}
            >
              {currentList.length} {lbl("عنصر", "items")}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr
                  className="border-b text-[11px] font-bold uppercase tracking-wide"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-muted)",
                  }}
                >
                  <th className="py-2.5 px-4 text-start">{lbl("المعاينة", "Preview")}</th>
                  <th className="py-2.5 px-3 text-start">{lbl("الرمز", "Key")}</th>
                  <th className="py-2.5 px-3 text-start">{lbl("الاسم بالعربية", "Arabic Name")}</th>
                  <th className="py-2.5 px-3 text-start">{lbl("الاسم بالإنجليزية", "English Name")}</th>
                  <th className="py-2.5 px-3 text-start">{lbl("اللون", "Color")}</th>
                  <th className="py-2.5 px-4 text-end">{lbl("إجراءات", "Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {currentList.map((item) => {
                  const preset =
                    FLIGHT_COLOR_PRESETS.find((p) => p.id === item.colorName) ||
                    FLIGHT_COLOR_PRESETS.find((p) => p.dot === item.dot) ||
                    FLIGHT_COLOR_PRESETS[0];
                  const canDelete = currentList.length > 1;
                  return (
                    <tr
                      key={item.key}
                      className="border-b last:border-b-0 transition"
                      style={{ borderColor: "var(--border-default)" }}
                    >
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-bold ${item.color || preset.badge}`}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.dot || preset.dot }}
                          />
                          <span>{lbl(item.ar || item.key, item.en || item.key)}</span>
                        </span>
                      </td>
                      <td
                        className="py-2.5 px-3 font-mono font-bold tabular-nums whitespace-nowrap"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {item.key}
                      </td>
                      <td
                        className="py-2.5 px-3 font-semibold"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {item.ar}
                      </td>
                      <td
                        className="py-2.5 px-3"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {item.en}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                            style={{ backgroundColor: item.dot || preset.dot }}
                          />
                          <span>{lbl(preset.labelAr, preset.labelEn)}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditEntry(activeTab, item)}
                            className="p-1.5 rounded-lg transition cursor-pointer hover:bg-sky-500/15"
                            style={{ color: "var(--text-muted)" }}
                            title={lbl("تعديل", "Edit")}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!canDelete}
                            onClick={() => handleDeleteEntry(activeTab, item)}
                            className="p-1.5 rounded-lg transition cursor-pointer hover:bg-rose-500/15 hover:text-rose-500 disabled:opacity-30 disabled:cursor-not-allowed"
                            style={{ color: "var(--text-muted)" }}
                            title={
                              canDelete
                                ? lbl("حذف", "Delete")
                                : lbl("يجب الإبقاء على عنصر واحد على الأقل", "At least one item is required")
                            }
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
        </div>
      )}

      {/* Aircraft Statuses Panel */}
      {activeTab === "aircraft" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {aircraftStatuses.map((st) => {
            const canDelete = aircraftStatuses.length > 1;
            const colObj =
              AIRCRAFT_COLOR_OPTIONS.find((c) => c.id === st.color) ||
              AIRCRAFT_COLOR_OPTIONS[0];
            return (
              <div
                key={st.id}
                className="p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 transition"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold font-mono border ${st.badgeBg || "bg-slate-500/20"} ${st.badgeText || "text-slate-700 dark:text-slate-300"} ${st.badgeBorder || "border-slate-500/40"}`}
                    >
                      {st.code} · {st.labelAr}
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => openEditAircraft(st)}
                        className="p-1.5 rounded-lg transition cursor-pointer hover:bg-sky-500/15"
                        style={{ color: "var(--text-muted)" }}
                        title={lbl("تعديل", "Edit")}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={!canDelete}
                        onClick={() => handleDeleteAircraft(st)}
                        className="p-1.5 rounded-lg transition cursor-pointer hover:bg-rose-500/15 hover:text-rose-500 disabled:opacity-30 disabled:cursor-not-allowed"
                        style={{ color: "var(--text-muted)" }}
                        title={lbl("حذف", "Delete")}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div
                    className="text-xs font-semibold mt-2"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {st.labelEn}
                  </div>
                  <div
                    className="text-[11px] font-mono mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    ID: {st.id}
                  </div>
                </div>

                <div
                  className="pt-2 border-t flex items-center justify-between text-[11px]"
                  style={{
                    borderColor: "var(--border-default)",
                    color: "var(--text-muted)",
                  }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: colObj.dot }}
                    />
                    <span>{lbl(colObj.labelAr, colObj.labelEn)}</span>
                  </span>
                  <span>
                    {st.isDefault
                      ? lbl("أساسي", "Default")
                      : lbl("مخصص", "Custom")}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal for Flight Types & Flight Statuses */}
      {ftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs animate-in fade-in duration-150">
          <div
            className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden p-5 space-y-4"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
            }}
          >
            <div
              className="flex items-center justify-between pb-3 border-b"
              style={{ borderColor: "var(--border-default)" }}
            >
              <h3
                className="text-sm font-bold flex items-center gap-2"
                style={{ color: "var(--text-primary)" }}
              >
                {ftModal.mode === "types" ? (
                  <Tag className="w-4 h-4" style={{ color: "var(--brand-primary)" }} />
                ) : (
                  <Activity className="w-4 h-4" style={{ color: "var(--brand-primary)" }} />
                )}
                <span>
                  {ftModal.mode === "types"
                    ? ftModal.originalKey
                      ? lbl("تعديل نوع الرحلة", "Edit Flight Type")
                      : lbl("إضافة نوع رحلة جديد", "Add New Flight Type")
                    : ftModal.originalKey
                    ? lbl("تعديل حالة الرحلة", "Edit Flight Status")
                    : lbl("إضافة حالة رحلة جديدة", "Add New Flight Status")}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setFtModal(null)}
                className="p-1 rounded-lg transition cursor-pointer hover:opacity-70"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="space-y-3 text-xs">
              <div>
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  {lbl("الرمز الإنجليزي (Key)", "Code / Key (English)")}
                </label>
                <input
                  type="text"
                  required
                  value={ftDraft.key}
                  onChange={(e) =>
                    setFtDraft({ ...ftDraft, key: sanitizeKey(e.target.value) })
                  }
                  placeholder={ftModal.mode === "types" ? "e.g. FERRY" : "e.g. ON_GROUND"}
                  className="w-full px-3 py-2 rounded-lg border font-mono font-bold outline-none"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    className="block text-[11px] font-bold mb-1"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {lbl("الاسم بالعربية", "Arabic Name")}
                  </label>
                  <input
                    type="text"
                    required
                    value={ftDraft.ar}
                    onChange={(e) => setFtDraft({ ...ftDraft, ar: e.target.value })}
                    placeholder={ftModal.mode === "types" ? "مثال: رحلة نقل" : "مثال: على الأرض"}
                    className="w-full px-3 py-2 rounded-lg border font-semibold outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
                <div>
                  <label
                    className="block text-[11px] font-bold mb-1"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {lbl("الاسم بالإنجليزية", "English Name")}
                  </label>
                  <input
                    type="text"
                    value={ftDraft.en}
                    onChange={(e) => setFtDraft({ ...ftDraft, en: e.target.value })}
                    placeholder={ftModal.mode === "types" ? "e.g. Ferry Flight" : "e.g. On Ground"}
                    className="w-full px-3 py-2 rounded-lg border outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              </div>

              <div>
                <label
                  className="block text-[11px] font-bold mb-1.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  {lbl("اللون", "Badge Color")}
                </label>
                <div className="grid grid-cols-6 gap-1.5">
                  {FLIGHT_COLOR_PRESETS.map((preset) => {
                    const selected = ftDraft.colorName === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          setFtDraft({ ...ftDraft, colorName: preset.id })
                        }
                        title={lbl(preset.labelAr, preset.labelEn)}
                        className="h-8 rounded-lg border flex items-center justify-center transition cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-app)",
                          borderColor: selected
                            ? "var(--brand-primary)"
                            : "var(--border-default)",
                          boxShadow: selected
                            ? "0 0 0 1px var(--brand-primary)"
                            : "none",
                        }}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-black/10"
                          style={{ backgroundColor: preset.dot }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Preview */}
              <div
                className="p-3 rounded-xl border flex items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                }}
              >
                <span
                  className="text-[11px] font-semibold"
                  style={{ color: "var(--text-muted)" }}
                >
                  {lbl("معاينة:", "Preview:")}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-xs font-bold ${activePreset.badge}`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: activePreset.dot }}
                  />
                  <span>
                    {lbl(
                      ftDraft.ar || ftDraft.key || "معاينة",
                      ftDraft.en || ftDraft.key || "Preview"
                    )}
                  </span>
                </span>
              </div>

              <div
                className="flex items-center justify-end gap-2 pt-3 border-t"
                style={{ borderColor: "var(--border-default)" }}
              >
                <button
                  type="button"
                  onClick={() => setFtModal(null)}
                  className="px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer hover:opacity-80"
                  style={{
                    borderColor: "var(--border-default)",
                    color: "var(--text-muted)",
                  }}
                >
                  {lbl("إلغاء", "Cancel")}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg text-xs font-bold text-white transition cursor-pointer hover:opacity-90"
                  style={{ background: "var(--brand-gradient)" }}
                >
                  {lbl("حفظ وتطبيق", "Save & Apply")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Modal for Aircraft Statuses */}
      {acModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs animate-in fade-in duration-150">
          <div
            className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden p-5 space-y-4"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
            }}
          >
            <div
              className="flex items-center justify-between pb-3 border-b"
              style={{ borderColor: "var(--border-default)" }}
            >
              <h3
                className="text-sm font-bold flex items-center gap-2"
                style={{ color: "var(--text-primary)" }}
              >
                <Plane className="w-4 h-4" style={{ color: "var(--brand-primary)" }} />
                <span>
                  {acEditingId
                    ? lbl("تعديل وضع الطائرة", "Edit Aircraft Status")
                    : lbl("إضافة وضع طائرة جديد", "Add New Aircraft Status")}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setAcModalOpen(false)}
                className="p-1 rounded-lg transition cursor-pointer hover:opacity-70"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAircraft} className="space-y-3 text-xs">
              <div>
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  {lbl("معرف الحالة (ID)", "Status ID")}
                </label>
                <input
                  type="text"
                  required
                  disabled={!!acEditingId}
                  value={acDraft.id}
                  onChange={(e) =>
                    setAcDraft({ ...acDraft, id: sanitizeKey(e.target.value) })
                  }
                  placeholder="e.g. VIP_STANDBY"
                  className="w-full px-3 py-2 rounded-lg border font-mono font-bold outline-none disabled:opacity-60"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    className="block text-[11px] font-bold mb-1"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {lbl("الرمز المختصر", "Short Code")}
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={acDraft.code}
                    onChange={(e) =>
                      setAcDraft({ ...acDraft, code: e.target.value.toUpperCase() })
                    }
                    placeholder="e.g. VST"
                    className="w-full px-3 py-2 rounded-lg border font-mono font-bold outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
                <div>
                  <label
                    className="block text-[11px] font-bold mb-1"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {lbl("اللون", "Color")}
                  </label>
                  <select
                    value={acDraft.color}
                    onChange={(e) => setAcDraft({ ...acDraft, color: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border font-semibold outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {AIRCRAFT_COLOR_OPTIONS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {lbl(c.labelAr, c.labelEn)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  {lbl("الاسم بالعربية", "Arabic Name")}
                </label>
                <input
                  type="text"
                  required
                  value={acDraft.labelAr}
                  onChange={(e) => setAcDraft({ ...acDraft, labelAr: e.target.value })}
                  placeholder="مثال: جاهزة لكبار الشخصيات"
                  className="w-full px-3 py-2 rounded-lg border font-semibold outline-none"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div>
                <label
                  className="block text-[11px] font-bold mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  {lbl("الاسم بالإنجليزية", "English Name")}
                </label>
                <input
                  type="text"
                  value={acDraft.labelEn}
                  onChange={(e) => setAcDraft({ ...acDraft, labelEn: e.target.value })}
                  placeholder="e.g. VIP Standby Ready"
                  className="w-full px-3 py-2 rounded-lg border outline-none"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div
                className="p-3 rounded-xl border flex items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                }}
              >
                <span
                  className="text-[11px] font-semibold"
                  style={{ color: "var(--text-muted)" }}
                >
                  {lbl("معاينة:", "Preview:")}
                </span>
                <span
                  className={`inline-block px-2 py-0.5 rounded-md text-xs font-bold font-mono border ${activeAcColor.bg} ${activeAcColor.text} ${activeAcColor.border}`}
                >
                  {(acDraft.code || acDraft.id.slice(0, 3) || "COD").toUpperCase()} ·{" "}
                  {acDraft.labelAr || lbl("معاينة", "Preview")}
                </span>
              </div>

              <div
                className="flex items-center justify-end gap-2 pt-3 border-t"
                style={{ borderColor: "var(--border-default)" }}
              >
                <button
                  type="button"
                  onClick={() => setAcModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer hover:opacity-80"
                  style={{
                    borderColor: "var(--border-default)",
                    color: "var(--text-muted)",
                  }}
                >
                  {lbl("إلغاء", "Cancel")}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg text-xs font-bold text-white transition cursor-pointer hover:opacity-90"
                  style={{ background: "var(--brand-gradient)" }}
                >
                  {lbl("حفظ الوضع", "Save Status")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
