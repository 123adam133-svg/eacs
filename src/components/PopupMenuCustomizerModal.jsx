/* ═══════════════════════════════════════════════════════════
 * POPUP MENU CUSTOMIZER MODAL & PANEL
 * Provides full granular control over FlightContextMenu:
 * - Enable/disable & reorder all popup actions
 * - Custom naming for Form categories / sections (أقسام الفورمز)
 * - Scope matching for route-linked forms (route / destination / all)
 * - Operation type filter (ALL / LANDING / OVERFLIGHT)
 * - Individual Operational Form show/hide publish toggles
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  FileText,
  SlidersHorizontal,
  Search,
  Eye,
  Edit,
  CheckCircle2,
  Stamp,
  FileX,
  MessageSquare,
  Send,
  Trash2,
  FolderTree,
  Tag,
  Check,
  Share2,
} from "lucide-react";
import { useBiText, useLangMode } from "../contexts";
import { Input } from "./ui/Input";
import {
  DEFAULT_FLIGHT_CONTEXT_MENU_ITEMS,
  DEFAULT_PERMIT_POPUP_DISPLAY_CONFIG,
  DEFAULT_FORM_SECTION_NAMES,
  getFlightContextMenuConfig,
  saveFlightContextMenuConfig,
  getPermitPopupDisplayConfig,
  savePermitPopupDisplayConfig,
  FLIGHT_CONTEXT_MENU_EVENT,
} from "../utils/flightContextMenuConfig";
import {
  listOperationalFormsSync,
  fetchOperationalForms,
  saveOperationalForm,
  parseTemplateCountries,
  getLocalizedFormName,
} from "../utils/operationalFormsService";
import { showToast } from "../utils/dialog";

const STANDARD_CATEGORIES = [
  "Ground Ops",
  "Permits",
  "Dispatch",
  "Handling",
  "Crew & GenDec",
  "Load & Fuel",
  "Safety & Security",
  "General",
];

export function PopupMenuCustomizerPanel({ embedded = false }) {
  const lbl = useBiText();
  const langMode = useLangMode();
  const [menuItems, setMenuItems] = useState(() => getFlightContextMenuConfig());
  const [popupCfg, setPopupCfg] = useState(() => getPermitPopupDisplayConfig());
  const [opForms, setOpForms] = useState(() => listOperationalFormsSync());
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("sections"); // "sections" | "items" | "actions"

  useEffect(() => {
    const syncMenu = () => {
      setMenuItems(getFlightContextMenuConfig());
      setPopupCfg(getPermitPopupDisplayConfig());
    };
    const syncForms = () => setOpForms(listOperationalFormsSync());

    window.addEventListener(FLIGHT_CONTEXT_MENU_EVENT, syncMenu);
    window.addEventListener("aeroops:forms-updated", syncForms);

    fetchOperationalForms()
      .then((list) => Array.isArray(list) && setOpForms(list))
      .catch(() => {});

    return () => {
      window.removeEventListener(FLIGHT_CONTEXT_MENU_EVENT, syncMenu);
      window.removeEventListener("aeroops:forms-updated", syncForms);
    };
  }, []);

  const updateMenuItems = (next) => {
    setMenuItems(next);
    saveFlightContextMenuConfig(next);
  };

  const toggleMenuItem = (id) => {
    const next = menuItems.map((it) =>
      it.id === id ? { ...it, enabled: it.enabled === false } : it
    );
    updateMenuItems(next);
  };

  const moveMenuItem = (idx, dir) => {
    const target = dir === "up" ? idx - 1 : idx + 1;
    if (target < 0 || target >= menuItems.length) return;
    const copy = [...menuItems];
    const tmp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = tmp;
    updateMenuItems(copy.map((it, i) => ({ ...it, order: i + 1 })));
  };

  const updatePopupCfg = (patch) => {
    const next = { ...popupCfg, ...patch };
    setPopupCfg(next);
    savePermitPopupDisplayConfig(next);
  };

  const updateSectionName = (catKey, lang, value) => {
    const currentSections = {
      ...DEFAULT_FORM_SECTION_NAMES,
      ...(popupCfg.formSectionNames || {}),
    };
    const existing = currentSections[catKey] || { ar: catKey, en: catKey };
    const updated = {
      ...currentSections,
      [catKey]: {
        ...existing,
        [lang]: value,
      },
    };
    updatePopupCfg({ formSectionNames: updated });
  };

  const resetAll = () => {
    updateMenuItems(DEFAULT_FLIGHT_CONTEXT_MENU_ITEMS);
    setPopupCfg(DEFAULT_PERMIT_POPUP_DISPLAY_CONFIG);
    savePermitPopupDisplayConfig(DEFAULT_PERMIT_POPUP_DISPLAY_CONFIG);
    showToast(lbl("تمت استعادة إعدادات القائمة المنبثقة الافتراضية", "Popup menu defaults restored"), "info");
  };

  const handleToggleOpForm = async (form) => {
    const nextShow = form.showInContextMenu === false;
    try {
      await saveOperationalForm({ ...form, showInContextMenu: nextShow });
      setOpForms(listOperationalFormsSync());
    } catch (e) {
      showToast("❌ " + (e?.message || e), "error");
    }
  };

  const setAllFormsVisible = async (flag) => {
    try {
      for (const form of opForms) {
        if ((form.showInContextMenu !== false) !== flag) {
          await saveOperationalForm({ ...form, showInContextMenu: flag });
        }
      }
      setOpForms(listOperationalFormsSync());
      showToast(
        flag
          ? lbl("تم تفعيل جميع النماذج في القائمة", "All forms enabled in popup")
          : lbl("تم إخفاء جميع النماذج من القائمة", "All forms hidden from popup"),
        "info"
      );
    } catch (e) {
      showToast("❌ " + (e?.message || e), "error");
    }
  };

  const isFormsSectionEnabled =
    menuItems.find((i) => i.id === "operational_forms")?.enabled !== false;

  // Collect all distinct categories currently present in forms
  const allCategories = useMemo(() => {
    const set = new Set(STANDARD_CATEGORIES);
    opForms.forEach((f) => {
      if (f.category && f.category.trim()) set.add(f.category.trim());
    });
    return Array.from(set);
  }, [opForms]);

  const q = search.trim().toLowerCase();
  const filteredForms = useMemo(
    () =>
      opForms.filter(
        (f) =>
          !q ||
          String(f.name || "").toLowerCase().includes(q) ||
          String(f.category || "").toLowerCase().includes(q) ||
          String(f.permitOperationType || "").toLowerCase().includes(q)
      ),
    [opForms, q]
  );

  const PREVIEW_ICONS = {
    edit: Edit,
    complete_flight: CheckCircle2,
    gendec: FileText,
    print_gendec_stamped: Stamp,
    print_gendec_nostamp: FileX,
    open_notes_modal: MessageSquare,
    send_flight_email: Send,
    send_flight_whatsapp: Share2,
    delete: Trash2,
  };

  const previewActions = menuItems.filter(
    (it) => it.enabled !== false && PREVIEW_ICONS[it.id]
  );

  const sectionNameMap = {
    ...DEFAULT_FORM_SECTION_NAMES,
    ...(popupCfg.formSectionNames || {}),
  };

  // Preview grouped forms
  const previewGroupedForms = useMemo(() => {
    const active = opForms.filter((f) => f.showInContextMenu !== false);
    if (!popupCfg.groupFormsBySection) {
      return [{ category: null, items: active.slice(0, 5) }];
    }
    const groups = {};
    active.forEach((form) => {
      const cat = form.category || "General";
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(form);
    });
    return Object.entries(groups).map(([cat, items]) => ({
      category: cat,
      label: sectionNameMap[cat]
        ? lbl(sectionNameMap[cat].ar, sectionNameMap[cat].en)
        : cat,
      items: items.slice(0, 3),
    }));
  }, [opForms, popupCfg.groupFormsBySection, sectionNameMap, lbl]);

  return (
    <div dir={langMode === "en" ? "ltr" : "rtl"} className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
      {/* LEFT: Controls (8 cols) */}
      <div className="lg:col-span-8 space-y-3">
        {/* Top Sub-Tab Bar + Reset */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl border"
          style={{
            backgroundColor: "var(--bg-app)",
            borderColor: "var(--border-default)",
          }}
        >
          <div className="flex flex-wrap gap-1">
            {[
              { id: "sections", ar: "أقسام الفورمز وتسميتها", en: "Forms Sections & Labels" },
              { id: "items", ar: "التحكم بكل نموذج", en: "Individual Forms" },
              { id: "actions", ar: "ترتيب وعناصر القائمة", en: "Menu Actions & Order" },
            ].map((tb) => {
              const active = activeTab === tb.id;
              return (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setActiveTab(tb.id)}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
                  style={
                    active
                      ? { background: "var(--brand-gradient)", color: "#ffffff" }
                      : { color: "var(--text-muted)" }
                  }
                >
                  {lbl(tb.ar, tb.en)}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={resetAll}
            className="px-2.5 py-1 rounded-lg text-xs font-bold border flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
              color: "var(--text-muted)",
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{lbl("الافتراضي", "Reset")}</span>
          </button>
        </div>

        {/* TAB 1: FORMS SECTIONS & LABELS */}
        {activeTab === "sections" && (
          <div className="space-y-3">
            {/* Master Forms Section Switch */}
            <div
              className="p-3 rounded-xl border flex items-center justify-between gap-3"
              style={{
                backgroundColor: isFormsSectionEnabled ? "rgba(16, 185, 129, 0.06)" : "var(--bg-app)",
                borderColor: isFormsSectionEnabled ? "rgba(16, 185, 129, 0.35)" : "var(--border-default)",
              }}
            >
              <div>
                <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                  {lbl("إظهار قسم النماذج والمستندات في القائمة المنبثقة للرحلة", "Show Operational Forms in Popup Menu")}
                </div>
                <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  {lbl(
                    "المفتاح الرئيسي لإظهار النماذج والمستندات التشغيلية عند الضغط بالزر الأيمن أو ⋮ على الرحلة",
                    "Master switch for Forms & Documents inside the flight dropdown menu"
                  )}
                </div>
              </div>
              <input
                type="checkbox"
                checked={isFormsSectionEnabled}
                onChange={() => toggleMenuItem("operational_forms")}
                className="w-4 h-4 accent-emerald-600 cursor-pointer shrink-0"
              />
            </div>

            {/* Scope & Operation Filter */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div
                className="p-3 rounded-xl border space-y-2"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                  {lbl("نطاق مطابقة النماذج المربوطة بالمسار", "Route-Linked Forms Scope")}
                </div>
                <div className="space-y-1">
                  {[
                    {
                      id: "route",
                      ar: "دول مسار الرحلة (المغادرة والوصول والبدائل)",
                      en: "Route Countries (DEP, ARR, Alternates)",
                    },
                    {
                      id: "destination_only",
                      ar: "دولة مطار الوصول فقط (الوجهة)",
                      en: "Destination Country Only",
                    },
                    {
                      id: "all",
                      ar: "جميع النماذج المفعلة (تجاهل تصفية الدولة)",
                      en: "All Active Forms (Ignore Country Filter)",
                    },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className="flex items-center gap-2 p-1.5 rounded-lg text-xs cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <input
                        type="radio"
                        name="popupMatchMode"
                        checked={(popupCfg.matchMode || "route") === opt.id}
                        onChange={() => updatePopupCfg({ matchMode: opt.id })}
                        className="accent-emerald-600"
                      />
                      <span style={{ color: "var(--text-primary)" }}>
                        {lbl(opt.ar, opt.en)}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div
                className="p-3 rounded-xl border space-y-2"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                  {lbl("تصفية حسب نوع العملية", "Operation Filter")}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { id: "ALL", ar: "الكل", en: "All" },
                    { id: "LANDING", ar: "هبوط", en: "Landing" },
                    { id: "OVERFLIGHT", ar: "عبور", en: "Overflight" },
                  ].map((op) => {
                    const active = (popupCfg.operationFilter || "ALL") === op.id;
                    return (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => updatePopupCfg({ operationFilter: op.id })}
                        className="py-1.5 px-2 rounded-lg text-xs font-bold border transition cursor-pointer"
                        style={
                          active
                            ? { background: "var(--brand-gradient)", color: "#fff", borderColor: "transparent" }
                            : {
                                backgroundColor: "var(--bg-app)",
                                borderColor: "var(--border-default)",
                                color: "var(--text-primary)",
                              }
                        }
                      >
                        {lbl(op.ar, op.en)}
                      </button>
                    );
                  })}
                </div>

                {/* Main Header Title */}
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <div>
                    <label className="text-[10px] font-bold block mb-0.5" style={{ color: "var(--text-muted)" }}>
                      {lbl("عنوان القسم الرئيسي (AR)", "Main Header (AR)")}
                    </label>
                    <Input
                      value={popupCfg.formsTitleAr || ""}
                      onChange={(e) => updatePopupCfg({ formsTitleAr: e.target.value })}
                      className="h-7 text-xs py-0.5"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold block mb-0.5" style={{ color: "var(--text-muted)" }}>
                      {lbl("عنوان القسم الرئيسي (EN)", "Main Header (EN)")}
                    </label>
                    <Input
                      value={popupCfg.formsTitleEn || ""}
                      onChange={(e) => updatePopupCfg({ formsTitleEn: e.target.value })}
                      className="h-7 text-xs py-0.5"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Display Checkboxes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {[
                { key: "groupFormsBySection", ar: "تقسيم النماذج في مجموعات حسب الأقسام", en: "Group Forms by Sections" },
                { key: "showFormsHeader", ar: "إظهار عنوان النماذج في القائمة", en: "Show Forms Header" },
                { key: "showCountryBadge", ar: "إظهار رمز الدولة المربوطة", en: "Show Linked Country Badge" },
                { key: "showOperationType", ar: "إظهار نوع العملية (LND / OVF)", en: "Show Type (LND / OVF)" },
              ].map((opt) => {
                const checked = popupCfg[opt.key] !== false;
                return (
                  <label
                    key={opt.key}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs cursor-pointer"
                    style={{
                      backgroundColor: checked ? "rgba(16, 185, 129, 0.06)" : "var(--bg-app)",
                      borderColor: checked ? "rgba(16, 185, 129, 0.35)" : "var(--border-default)",
                    }}
                  >
                    <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                      {lbl(opt.ar, opt.en)}
                    </span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => updatePopupCfg({ [opt.key]: e.target.checked })}
                      className="w-4 h-4 accent-emerald-600 cursor-pointer shrink-0"
                    />
                  </label>
                );
              })}
            </div>

            {/* Per-Section Custom Naming (امكانية تسميت اقسام الفورمز في القائمة المنبثقة) */}
            <div
              className="p-3 rounded-xl border space-y-2.5"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-default)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <FolderTree className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                    {lbl(
                      "تسمية أقسام وتصنيفات النماذج في القائمة المنبثقة (Custom Section Names)",
                      "Customize Form Section Names in Dropdown Menu"
                    )}
                  </span>
                </div>
                <span className="text-[10px] text-muted-foreground font-mono">
                  {allCategories.length} {lbl("أقسام", "sections")}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                {allCategories.map((catKey) => {
                  const entry = sectionNameMap[catKey] || { ar: catKey, en: catKey };
                  return (
                    <div
                      key={catKey}
                      className="p-2 rounded-lg border space-y-1.5"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        borderColor: "var(--border-default)",
                      }}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="font-mono text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                          <Tag className="w-3 h-3" />
                          <span>{catKey}</span>
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <Input
                          value={entry.ar || ""}
                          onChange={(e) => updateSectionName(catKey, "ar", e.target.value)}
                          placeholder={lbl("الاسم بالعربي", "Name (AR)")}
                          className="h-7 text-xs py-0.5"
                        />
                        <Input
                          value={entry.en || ""}
                          onChange={(e) => updateSectionName(catKey, "en", e.target.value)}
                          placeholder={lbl("الاسم بالإنجليزية", "Name in English")}
                          className="h-7 text-xs py-0.5"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: INDIVIDUAL FORMS */}
        {activeTab === "items" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 opacity-50" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={lbl("ابحث عن نموذج أو تصنيف...", "Search form by name or category...")}
                  className="ps-8 h-8 text-xs"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAllFormsVisible(true)}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {lbl("إظهار كل النماذج", "Show All Forms")}
                </button>
                <button
                  type="button"
                  onClick={() => setAllFormsVisible(false)}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-muted)",
                  }}
                >
                  {lbl("إخفاء كل النماذج", "Hide All Forms")}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[420px] overflow-y-auto pr-1">
              {filteredForms.map((form) => {
                const shown = form.showInContextMenu !== false;
                const countries = parseTemplateCountries(form);
                const catLabel = sectionNameMap[form.category || "General"]
                  ? lbl(sectionNameMap[form.category || "General"].ar, sectionNameMap[form.category || "General"].en)
                  : form.category || "General";

                return (
                  <label
                    key={form.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition"
                    style={{
                      backgroundColor: shown ? "rgba(16, 185, 129, 0.06)" : "var(--bg-app)",
                      borderColor: shown ? "rgba(16, 185, 129, 0.35)" : "var(--border-default)",
                      opacity: shown ? 1 : 0.65,
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold truncate" style={{ color: "var(--text-primary)" }}>
                        {getLocalizedFormName(form, langMode)}
                      </div>
                      <div className="text-[10.5px] font-mono flex items-center gap-1.5 mt-0.5 truncate" style={{ color: "var(--text-muted)" }}>
                        <span className="font-bold text-sky-600">{catLabel}</span>
                        <span>·</span>
                        <span>{form.format === "pdf" ? "PDF" : "HTML"}</span>
                        {countries.length > 0 && (
                          <>
                            <span>·</span>
                            <span className="text-emerald-600 font-bold">
                              {countries.slice(0, 2).join(", ")}
                              {countries.length > 2 ? ` +${countries.length - 2}` : ""}
                            </span>
                          </>
                        )}
                        {form.permitOperationType && (
                          <>
                            <span>·</span>
                            <span>{form.permitOperationType}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={shown}
                      onChange={() => handleToggleOpForm(form)}
                      className="w-4 h-4 accent-emerald-600 cursor-pointer shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: ACTIONS & ORDER */}
        {activeTab === "actions" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[380px] overflow-y-auto pr-1">
            {menuItems.map((item, idx) => {
              const isEnabled = item.enabled !== false;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 p-2 rounded-xl border transition"
                  style={{
                    backgroundColor: isEnabled ? "var(--bg-card)" : "var(--bg-app)",
                    borderColor: isEnabled ? "rgba(37, 99, 235, 0.35)" : "var(--border-default)",
                    opacity: isEnabled ? 1 : 0.65,
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div className="flex flex-col gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveMenuItem(idx, "up")}
                        className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === menuItems.length - 1}
                        onClick={() => moveMenuItem(idx, "down")}
                        className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                        {lbl(item.label_ar, item.label_en)}
                      </div>
                      {(item.desc_ar || item.desc_en) && (
                        <div className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                          {lbl(item.desc_ar || item.label_ar, item.desc_en || item.label_en)}
                        </div>
                      )}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={isEnabled}
                    onChange={() => toggleMenuItem(item.id)}
                    className="w-4 h-4 accent-blue-600 cursor-pointer shrink-0"
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* RIGHT: Modern Live Preview of FlightContextMenu (4 cols) */}
      <div
        className="lg:col-span-4 rounded-xl border p-3 space-y-2.5 sticky top-2"
        style={{
          backgroundColor: "var(--bg-app)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="flex items-center justify-between text-xs font-bold pb-1.5 border-b" style={{ borderColor: "var(--border-default)" }}>
          <span className="flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
            <Eye className="w-3.5 h-3.5 text-sky-500" />
            {lbl("معاينة القائمة المنسدلة الحديثة", "Modern Menu Preview")}
          </span>
          <span className="text-[10px] font-mono text-muted-foreground">
            {popupCfg.matchMode || "route"}
          </span>
        </div>

        {/* Mock Context Menu with Modern Look */}
        <div
          className="rounded-xl border shadow-xl overflow-hidden text-xs"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-default)",
          }}
        >
          {/* Header */}
          {popupCfg.showHeaderMeta !== false && (
            <div
              className="px-3 py-2 border-b flex items-center justify-between gap-2"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
              }}
            >
              <div>
                <div className="font-mono font-bold text-xs" style={{ color: "var(--text-primary)" }}>
                  GAK881
                </div>
                <div className="font-mono text-[10px]" style={{ color: "var(--text-muted)" }}>
                  HLLM → HECA
                </div>
              </div>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 font-bold">
                A320
              </span>
            </div>
          )}

          {/* Standard Actions */}
          <div className="py-1">
            {previewActions.map((act) => {
              const Icon = PREVIEW_ICONS[act.id];
              return (
                <div
                  key={act.id}
                  className="flex items-center gap-2 px-3 py-1 text-[11px] hover:bg-black/5 dark:hover:bg-white/5 transition"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Icon className="w-3 h-3 opacity-70 shrink-0" />
                  <span className="truncate">{lbl(act.label_ar, act.label_en)}</span>
                </div>
              );
            })}
          </div>

          {/* Forms Section Grouped by Section */}
          {isFormsSectionEnabled && previewGroupedForms.length > 0 && (
            <div className="border-t pt-1" style={{ borderColor: "var(--border-default)" }}>
              {popupCfg.showFormsHeader !== false && (
                <div
                  className="px-3 py-0.5 text-[9.5px] font-bold uppercase tracking-wider"
                  style={{ color: "var(--brand-primary)" }}
                >
                  {lbl(popupCfg.formsTitleAr, popupCfg.formsTitleEn)}
                </div>
              )}
              {previewGroupedForms.map((grp, gi) => (
                <div key={gi} className="py-0.5">
                  {grp.label && (
                    <div
                      className="px-3 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {grp.label}
                    </div>
                  )}
                  {grp.items.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-1.5 px-3 py-1 text-[11px] text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-default"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <FileText className="w-3 h-3 shrink-0" />
                        <span className="truncate">{getLocalizedFormName(f, langMode)}</span>
                      </span>
                      {popupCfg.showCountryBadge !== false && parseTemplateCountries(f)[0] && (
                        <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-emerald-500/15 text-emerald-600 font-bold shrink-0">
                          {parseTemplateCountries(f)[0]}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function PopupMenuCustomizerModal({ open = true, onClose }) {
  const lbl = useBiText();
  const langMode = useLangMode();
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-2 sm:p-4 bg-black/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        dir={langMode === "en" ? "ltr" : "rtl"}
        className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl(
                "التحكم الكامل بالقائمة المنبثقة وتسمية أقسام النماذج",
                "Full Popup Menu Control & Custom Form Sections"
              )}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1">
          <PopupMenuCustomizerPanel />
        </div>

        <div
          className="px-4 py-2.5 border-t flex justify-end shrink-0"
          style={{ borderColor: "var(--border-default)" }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer"
            style={{ background: "var(--brand-gradient)" }}
          >
            {lbl("تم وإغلاق", "Done")}
          </button>
        </div>
      </div>
    </div>
  );
}

export default PopupMenuCustomizerModal;
