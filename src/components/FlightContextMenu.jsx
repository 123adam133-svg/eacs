/* ═══════════════════════════════════════════════════════════
 * FLIGHT CONTEXT MENU — Modern Flight Dropdown (القائمة المنبثقة للرحلة)
 * Ultra-clean, modern theme-native dropdown:
 * - GenDec (Preview / Stamped / No Stamp)
 * - Journey Log (JL) / Completed Flight
 * - Flight Notes & Crew Email
 * - Operational Forms grouped under custom-named sections
 * - Configurable via PopupMenuCustomizer & Settings
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Edit,
  Trash2,
  CheckCircle2,
  FileText,
  Stamp,
  FileX,
  MessageSquare,
  Send,
  SlidersHorizontal,
  ChevronRight,
  Plane,
  Coins,
  Share2,
  Navigation,
} from "lucide-react";
import { useT, useAuth, useBiText, useLangMode } from "../contexts";
import { can as checkPerm } from "../config/permissions";
import { showToast } from "../utils/dialog";
import {
  getContextMenuFormsSync,
  fetchOperationalForms,
  extractFlightRouteCountries,
  parseTemplateCountries,
  CREW_ALLOWANCE_RECEIPT_FORM_ID,
  getLocalizedFormName,
} from "../utils/operationalFormsService";
import {
  getFlightContextMenuConfig,
  getPermitPopupDisplayConfig,
  DEFAULT_FORM_SECTION_NAMES,
  FLIGHT_CONTEXT_MENU_EVENT,
} from "../utils/flightContextMenuConfig";

function countryMatches(a, b) {
  const ca = String(a || "").toLowerCase().trim();
  const cb = String(b || "").toLowerCase().trim();
  if (!ca || !cb) return false;
  return ca === cb || ca.includes(cb) || cb.includes(ca);
}

function matchesOperationFilter(rawOpType, filterMode) {
  if (!filterMode || filterMode === "ALL") return true;
  const upper = String(rawOpType || "BOTH").toUpperCase();
  if (upper === "BOTH" || upper === "ALL" || !upper) return true;
  if (filterMode === "LANDING") {
    return upper.includes("LANDING") || upper.includes("LND") || upper.includes("PPR");
  }
  if (filterMode === "OVERFLIGHT") {
    return upper.includes("OVERFLIGHT") || upper.includes("OVF");
  }
  return true;
}

export function FlightContextMenu({
  flight,
  legIdx = -1,
  x,
  y,
  user: userProp,
  onClose,
  onAction,
}) {
  const t = useT();
  const lbl = useBiText();
  const langMode = useLangMode();
  const { user: authUser } = useAuth();
  const user = userProp || authUser;
  const menuRef = useRef(null);

  const [contextForms, setContextForms] = useState(() =>
    getContextMenuFormsSync()
  );
  const [menuConfig, setMenuConfig] = useState(() =>
    getFlightContextMenuConfig()
  );
  const [popupCfg, setPopupCfg] = useState(() =>
    getPermitPopupDisplayConfig()
  );

  useEffect(() => {
    const syncForms = () => setContextForms(getContextMenuFormsSync());
    const syncMenuCfg = () => {
      setMenuConfig(getFlightContextMenuConfig());
      setPopupCfg(getPermitPopupDisplayConfig());
    };
    window.addEventListener("aeroops:forms-updated", syncForms);
    window.addEventListener(FLIGHT_CONTEXT_MENU_EVENT, syncMenuCfg);
    fetchOperationalForms()
      .then(() => setContextForms(getContextMenuFormsSync()))
      .catch(() => {});
    return () => {
      window.removeEventListener("aeroops:forms-updated", syncForms);
      window.removeEventListener(FLIGHT_CONTEXT_MENU_EVENT, syncMenuCfg);
    };
  }, []);

  /* Close on outside click / ESC */
  useEffect(() => {
    const handleClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) onClose();
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [onClose]);

  const isBulk = flight?.bulk === true;

  /* Permissions */
  const canEdit = checkPerm(user, "schedule.edit");
  const canDelete = checkPerm(user, "schedule.delete");
  const canViewForms = checkPerm(user, "forms.view");
  const canCustomizePopup =
    checkPerm(user, "forms.edit") ||
    checkPerm(user, "settings.appearance_edit");
  const canGenDecStamp = checkPerm(user, "schedule.gendec_stamp");
  const canGenDecNoStamp = checkPerm(user, "schedule.gendec_no_stamp");
  const canGenDecView =
    checkPerm(user, "schedule.gendec_view") || canGenDecStamp || canGenDecNoStamp;

  const isFormsSectionEnabled = useMemo(() => {
    const cfg = menuConfig.find((c) => c.id === "operational_forms");
    return cfg ? cfg.enabled !== false : true;
  }, [menuConfig]);

  const activeSector =
    !isBulk && legIdx >= 0 && Array.isArray(flight?.legs) && flight.legs[legIdx]
      ? flight.legs[legIdx]
      : flight;

  /* Route and country extraction for matching forms */
  const { filteredForms, groupedFormSections } = useMemo(() => {
    if (!canViewForms || !isFormsSectionEnabled) {
      return { filteredForms: [], groupedFormSections: [] };
    }

    const routeInput =
      !isBulk && flight
        ? {
            ...(activeSector || flight),
            altn: activeSector?.altn || flight.altn,
            altn2: activeSector?.altn2 || flight.altn2,
            legs: legIdx >= 0 ? [] : flight.legs,
          }
        : null;

    const { destinationCountries, allCountries } = routeInput
      ? extractFlightRouteCountries(routeInput)
      : { destinationCountries: [], allCountries: [] };

    const matchMode = popupCfg.matchMode || "route";
    const opFilter = popupCfg.operationFilter || "ALL";

    const candidateCountries =
      matchMode === "destination_only"
        ? destinationCountries
        : [
            ...destinationCountries,
            ...allCountries.filter(
              (c) => !destinationCountries.some((d) => countryMatches(d, c))
            ),
          ];

    const matched = contextForms.filter((form) => {
      if (form.showInContextMenu === false) return false;
      const linkedCountries = parseTemplateCountries(form);

      // Operation filter check
      if (form.permitOperationType && !matchesOperationFilter(form.permitOperationType, opFilter)) {
        return false;
      }

      // If form is not linked to any specific country, it is always available
      if (linkedCountries.length === 0) return true;

      // If scope is 'all', show regardless of flight route
      if (matchMode === "all") return true;

      // Check if any linked country matches candidate route countries
      if (candidateCountries.length > 0) {
        return candidateCountries.some((rc) =>
          linkedCountries.some((lc) => countryMatches(lc, rc))
        );
      }

      // If no route countries extracted, show if bulk or fallback
      return isBulk;
    });

    const sectionNames = {
      ...DEFAULT_FORM_SECTION_NAMES,
      ...(popupCfg.formSectionNames || {}),
    };

    if (!popupCfg.groupFormsBySection) {
      return {
        filteredForms: matched,
        groupedFormSections: [{ category: null, label: null, forms: matched }],
      };
    }

    const groups = {};
    matched.forEach((form) => {
      const cat = form.category || "General";
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(form);
    });

    const sections = Object.entries(groups).map(([cat, forms]) => {
      const meta = sectionNames[cat];
      const label = meta ? lbl(meta.ar, meta.en) : cat;
      return { category: cat, label, forms };
    });

    return { filteredForms: matched, groupedFormSections: sections };
  }, [
    canViewForms,
    isFormsSectionEnabled,
    contextForms,
    popupCfg,
    isBulk,
    flight,
    activeSector,
    legIdx,
    lbl,
  ]);

  /* Adjust position to viewport */
  useEffect(() => {
    if (!menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const menu = menuRef.current;
    if (x + rect.width > window.innerWidth) {
      menu.style.left = `${Math.max(10, window.innerWidth - rect.width - 10)}px`;
    }
    if (y + rect.height > window.innerHeight) {
      menu.style.top = `${Math.max(10, window.innerHeight - rect.height - 10)}px`;
    }
  }, [x, y, filteredForms.length, menuConfig, popupCfg]);

  /* Modern Action Items Catalog */
  const singleItemCatalog = {
    edit: {
      id: "edit",
      label:
        legIdx >= 0
          ? lbl(`تعديل السكتر ${legIdx + 2}`, `Edit Sector ${legIdx + 2}`)
          : t.edit || lbl("تعديل الرحلة", "Edit Flight"),
      icon: Edit,
      show: canEdit,
      iconBg: "rgba(245, 158, 11, 0.12)",
      iconColor: "#d97706",
    },
    complete_flight: {
      id: "complete_flight",
      label: lbl(
        "الرحلة المكتملة · سجل الرحلة (JL)",
        "Completed Flight · Journey Log (JL)"
      ),
      icon: CheckCircle2,
      show: canEdit,
      iconBg: "rgba(16, 185, 129, 0.12)",
      iconColor: "#059669",
    },
    simulate_2d: {
      id: "simulate_2d",
      label: lbl("محاكاة الرحلة", "Flight Simulation"),
      icon: Navigation,
      show: true,
      iconBg: "rgba(2, 132, 199, 0.12)",
      iconColor: "#0284c7",
    },
    gendec: {
      id: "gendec",
      label: lbl("معاينة الإقرار العام (GenDec)", "Preview GenDec (GD)"),
      icon: FileText,
      show: canGenDecView,
      iconBg: "rgba(14, 165, 233, 0.12)",
      iconColor: "#0284c7",
    },
    print_gendec_stamped: {
      id: "print_gendec_stamped",
      label: lbl("طباعة GenDec بالختم الرسمي", "Print GenDec (With Stamp)"),
      icon: Stamp,
      show: canGenDecStamp,
      iconBg: "rgba(16, 185, 129, 0.12)",
      iconColor: "#059669",
    },
    print_gendec_nostamp: {
      id: "print_gendec_nostamp",
      label: lbl("طباعة GenDec بدون ختم", "Print GenDec (No Stamp)"),
      icon: FileX,
      show: canGenDecNoStamp,
      iconBg: "rgba(100, 116, 139, 0.12)",
      iconColor: "#64748b",
    },
    open_notes_modal: {
      id: "open_notes_modal",
      label: lbl("ملاحظات الرحلة والمناولة", t.notes || "Flight Notes"),
      icon: MessageSquare,
      show: canEdit,
      iconBg: "rgba(168, 85, 247, 0.12)",
      iconColor: "#9333ea",
    },
    send_flight_email: {
      id: "send_flight_email",
      label: lbl(
        "إرسال تفاصيل الرحلة للطاقم",
        t.sendFlightEmail || "Send Flight Email"
      ),
      icon: Send,
      show: canEdit,
      iconBg: "rgba(59, 130, 246, 0.12)",
      iconColor: "#2563eb",
    },
    send_flight_whatsapp: {
      id: "send_flight_whatsapp",
      label: lbl("نموذج الرحلة · واتساب", "WhatsApp Schedule"),
      icon: Share2,
      show: checkPerm(user, "schedule.whatsapp_schedule") || checkPerm(user, "schedule.view") || canEdit,
      iconBg: "rgba(16, 185, 129, 0.12)",
      iconColor: "#059669",
    },
    delete: {
      id: "delete",
      label: t.delete || lbl("حذف الرحلة", "Delete Flight"),
      icon: Trash2,
      show: canDelete,
      isDestructive: true,
      iconBg: "rgba(239, 68, 68, 0.12)",
      iconColor: "#dc2626",
    },
  };

  const GENDEC_ITEM_IDS = new Set([
    "gendec",
    "print_gendec_stamped",
    "print_gendec_nostamp",
  ]);

  const orderedSingleItems = menuConfig
    .filter((cfg) => cfg.enabled !== false && singleItemCatalog[cfg.id])
    .map((cfg) => singleItemCatalog[cfg.id])
    .filter((it) => it.show);

  /* Bulk items */
  const bulkItems = [
    {
      id: "bulk_complete",
      label: lbl("إكمال القطاعات المحددة (JL)", "Complete Selected (JL)"),
      icon: CheckCircle2,
      show: canEdit,
      iconBg: "rgba(16, 185, 129, 0.12)",
      iconColor: "#059669",
    },
    {
      id: "bulk_gendec",
      label: t.gendec || lbl("الإقرار العام (متعدد)", "General Declaration (Multi)"),
      icon: Plane,
      show: canGenDecView,
      iconBg: "rgba(14, 165, 233, 0.12)",
      iconColor: "#0284c7",
    },
  ].filter((it) => it.show);

  const regularItems = (isBulk ? bulkItems : orderedSingleItems).filter(
    (it) => !it.isDestructive && !GENDEC_ITEM_IDS.has(it.id)
  );
  const bottomGdItems = (isBulk ? [] : orderedSingleItems).filter((it) =>
    GENDEC_ITEM_IDS.has(it.id)
  );
  const destructiveItems = (isBulk ? [] : orderedSingleItems).filter(
    (it) => it.isDestructive
  );

  if (
    regularItems.length === 0 &&
    bottomGdItems.length === 0 &&
    filteredForms.length === 0 &&
    destructiveItems.length === 0 &&
    !isBulk &&
    !canCustomizePopup
  ) {
    onClose();
    return null;
  }

  return (
    <div
      ref={menuRef}
      dir={langMode === "en" ? "ltr" : "rtl"}
      className="fixed z-50 rounded-lg border shadow-2xl overflow-hidden text-[11px] select-none animate-in fade-in zoom-in-95 duration-100 min-w-[235px] max-w-[280px]"
      style={{
        top: y,
        left: x,
        backgroundColor: "var(--bg-card)",
        borderColor: "var(--border-default)",
        color: "var(--text-primary)",
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header — Single flight / sector */}
      {!isBulk && flight && popupCfg.showHeaderMeta !== false && (
        <div
          className="px-2.5 py-1.5 border-b flex items-center justify-between gap-2"
          style={{
            backgroundColor: "var(--bg-app)",
            borderColor: "var(--border-default)",
          }}
        >
          <div className="min-w-0">
            <div className="font-bold text-xs font-mono flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
              <span>{activeSector?.flightNo || flight.flightNo}</span>
              {legIdx >= 0 && (
                <span className="text-[10px] px-1 py-0.2 rounded font-bold bg-purple-500/15 text-purple-600 dark:text-purple-400">
                  S{legIdx + 2}
                </span>
              )}
            </div>
            <div className="text-[11px] font-mono mt-0.5" style={{ color: "var(--text-muted)" }}>
              {activeSector?.dep || "—"} → {activeSector?.arr || "—"}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {(activeSector?.acft || flight?.acft) && (
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10" style={{ color: "var(--text-muted)" }}>
                {activeSector?.acft || flight?.acft}
              </span>
            )}
            {canCustomizePopup && (
              <button
                type="button"
                onClick={() => {
                  onAction("customize_popup", flight, legIdx);
                  onClose();
                }}
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                title={lbl("التحكم في عناصر وأقسام القائمة", "Customize Menu & Sections")}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Header — Bulk */}
      {isBulk && (
        <div
          className="px-3 py-2 border-b flex items-center justify-between gap-2"
          style={{
            backgroundColor: "var(--bg-app)",
            borderColor: "var(--border-default)",
          }}
        >
          <div className="font-bold text-xs text-sky-600 dark:text-sky-400">
            {flight.rowKeys?.length || flight.ids?.length || 0}{" "}
            {lbl("رحلة / قطاع محدد", t.selected || "selected")}
          </div>
          {canCustomizePopup && (
            <button
              type="button"
              onClick={() => {
                onAction("customize_popup", null, legIdx);
                onClose();
              }}
              className="p-1 rounded-lg hover:bg-sky-500/10 text-sky-600 transition cursor-pointer"
              title={lbl("تخصيص القائمة", "Customize Popup Menu")}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Primary Action Items */}
      <div className="py-0.5">
        {regularItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onAction(item.id, isBulk ? null : flight, legIdx);
                onClose();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1 text-[11px] font-semibold text-start transition cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              style={{ color: "var(--text-primary)" }}
            >
              <div
                className="w-5 h-5 rounded flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: item.iconBg,
                  color: item.iconColor,
                }}
              >
                <Icon className="w-3 h-3" />
              </div>
              <span className="flex-1 truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Operational Forms & GenDec Section (GenDec positioned at the start of Forms at the bottom) */}
      {(bottomGdItems.length > 0 || (isFormsSectionEnabled && filteredForms.length > 0)) && (
        <div className="border-t" style={{ borderColor: "var(--border-default)" }}>
          {popupCfg.showFormsHeader !== false && (
            <div
              className="px-3 pt-2 pb-1 text-[9.5px] font-bold uppercase tracking-wider flex items-center justify-between"
              style={{ color: "var(--brand-primary)" }}
            >
              <span>{lbl(popupCfg.formsTitleAr, popupCfg.formsTitleEn)}</span>
              {canCustomizePopup && (
                <button
                  type="button"
                  onClick={() => {
                    onAction("customize_popup", flight, legIdx);
                    onClose();
                  }}
                  className="text-[9.5px] hover:underline cursor-pointer lowercase font-medium opacity-80"
                >
                  {lbl("تخصيص", "edit")}
                </button>
              )}
            </div>
          )}

          <div className="max-h-64 overflow-y-auto py-0.5">
            {bottomGdItems.length > 0 && (
              <div className="pb-1 mb-1 border-b border-dashed" style={{ borderColor: "var(--border-default)" }}>
                {bottomGdItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onAction(item.id, isBulk ? null : flight, legIdx);
                        onClose();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 text-[11px] font-semibold text-start transition cursor-pointer hover:bg-sky-500/10"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <div
                        className="w-6 h-6 rounded-md flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: item.iconBg,
                          color: item.iconColor,
                        }}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <span className="flex-1 truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {isFormsSectionEnabled && groupedFormSections.map((section, sIdx) => {
              const forms = section.forms || [];
              if (forms.length === 0) return null;

              return (
                <div key={section.category || sIdx} className="space-y-0.5">
                  {section.label && popupCfg.groupFormsBySection && (
                    <div
                      className="px-3 pt-1.5 pb-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 opacity-70"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <ChevronRight className="w-2.5 h-2.5 rtl:rotate-180" />
                      <span>{section.label}</span>
                    </div>
                  )}

                  {forms.map((opForm) => {
                    const countries = parseTemplateCountries(opForm);
                    const countryBadge = countries[0] || null;
                    const opTypeBadge = opForm.permitOperationType
                      ? opForm.permitOperationType === "OVERFLIGHT"
                        ? "OVF"
                        : opForm.permitOperationType === "LANDING"
                        ? "LND"
                        : "LND/OVF"
                      : null;

                    return (
                      <button
                        key={opForm.id}
                        type="button"
                        onClick={() => {
                          const hasFormPermission =
                            checkPerm(user, "forms.view") ||
                            checkPerm(user, "schedule.view") ||
                            checkPerm(user, "schedule.edit");
                          if (!hasFormPermission) {
                            showToast(
                              lbl(
                                "⚠️ ليس لديك صلاحية كافية لتعبئة أو طباعة هذا النموذج",
                                "⚠️ Insufficient permissions to fill or print this form"
                              ),
                              "warning"
                            );
                            return;
                          }
                          onAction(`open_op_form:${opForm.id}`, flight, legIdx);
                          onClose();
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-xs text-start transition cursor-pointer hover:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {String(opForm.id) === CREW_ALLOWANCE_RECEIPT_FORM_ID ||
                          opForm.isBuiltInCrewAllowance ? (
                            <div className="w-6 h-6 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                              <Coins className="w-3.5 h-3.5" />
                            </div>
                          ) : (
                            <div className="w-6 h-6 rounded-md bg-emerald-500/12 text-emerald-600 flex items-center justify-center shrink-0">
                              <FileText className="w-3.5 h-3.5" />
                            </div>
                          )}
                          <span className="truncate max-w-[170px] font-medium">
                            {getLocalizedFormName(opForm, langMode)}
                          </span>
                        </span>

                        <span className="flex items-center gap-1 shrink-0 font-mono text-[9.5px]">
                          {popupCfg.showOperationType !== false && opTypeBadge && (
                            <span className="font-bold text-slate-500 dark:text-slate-400">
                              {opTypeBadge}
                            </span>
                          )}
                          {popupCfg.showCountryBadge !== false && countryBadge && (
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">
                              {popupCfg.showOperationType !== false && opTypeBadge ? "· " : ""}
                              {countryBadge}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Destructive Item: Delete Flight */}
      {destructiveItems.length > 0 && (
        <div className="border-t py-0.5" style={{ borderColor: "var(--border-default)" }}>
          {destructiveItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onAction(item.id, isBulk ? null : flight, legIdx);
                  onClose();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 text-xs font-semibold text-start transition cursor-pointer hover:bg-rose-500/10 text-rose-600 dark:text-rose-400"
              >
                <div
                  className="w-6 h-6 rounded-md flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: item.iconBg,
                    color: item.iconColor,
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <span className="flex-1 truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default FlightContextMenu;
