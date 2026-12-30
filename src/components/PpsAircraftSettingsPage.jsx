import React, { useState, useMemo, useEffect } from "react";
import {
  Plane,
  Settings,
  Sliders,
  Save,
  Plus,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Compass,
  Fuel,
  Scale,
  Sparkles,
  Search,
  CheckCircle2,
} from "lucide-react";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";
import { Field } from "./ui/Field";
import { showToast } from "../utils/dialog";
import { logSafe } from "../utils/audit";
import {
  AIRCRAFT_WB_PRESETS,
  buildDefaultAircraftLoadsheetConfig,
  saveLoadsheetConfigs,
  calculateLoadsheet,
} from "../utils/loadsheetService";
import {
  AIRCRAFT_FP_PRESETS,
  getAircraftPerfProfile,
  saveFlightPlanAircraftProfiles,
} from "../utils/flightPlanService";
import {
  AIRCRAFT_RTOW_PRESETS,
  getAircraftRtowSpec,
} from "../utils/rtowPerformanceService";

const cardStyle = {
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-default)",
};

const innerStyle = {
  backgroundColor: "var(--bg-app)",
  border: "1px solid var(--border-default)",
};

export function PpsAircraftSettingsPage({
  fleet = [],
  selectedReg,
  onSelectReg,
  configsMap = {},
  onSaveWbConfigMap,
  fpAircraftProfiles = {},
  onSaveFpProfiles,
  user,
  setSyncStatus,
  onBackToDispatch,
  hideSidebar = false,
  hideBackButton = false,
  backButtonLabel = null,
  canEditSettings = true,
  CgEnvelopeChartComponent = null,
  lbl,
}) {
  const [activeTab, setActiveTab] = useState("perf"); // "perf" | "wb" | "rtow"
  const [fleetSearch, setFleetSearch] = useState("");
  const [activeReg, setActiveReg] = useState(() => selectedReg || fleet[0]?.reg || "");

  useEffect(() => {
    if (selectedReg && fleet.some((a) => a.reg === selectedReg)) {
      setActiveReg(selectedReg);
    } else if (!activeReg && fleet.length > 0) {
      setActiveReg(fleet[0].reg);
    }
  }, [selectedReg, fleet]);

  const activeAircraft = useMemo(
    () => fleet.find((a) => a.reg === activeReg) || fleet[0] || null,
    [fleet, activeReg]
  );

  const filteredFleet = useMemo(() => {
    const q = fleetSearch.trim().toUpperCase();
    if (!q) return fleet;
    return fleet.filter(
      (a) =>
        String(a.reg || "").toUpperCase().includes(q) ||
        String(a.type || "").toUpperCase().includes(q) ||
        String(a.icaoCode || "").toUpperCase().includes(q)
    );
  }, [fleet, fleetSearch]);

  /* ─── TAB A: Flight Plan Performance Form State ─── */
  const buildPerfFormForReg = (reg) => {
    const ac = fleet.find((a) => a.reg === reg) || fleet[0];
    const custom = fpAircraftProfiles[reg] || {};
    const preset = getAircraftPerfProfile(ac);
    return {
      cruiseTas: custom.cruiseTas ?? preset.cruiseTas,
      climbTas: custom.climbTas ?? preset.climbTas,
      descentTas: custom.descentTas ?? preset.descentTas,
      hourlyBurnKg: custom.hourlyBurnKg ?? preset.hourlyBurnKg,
      climbBurnPerHr: custom.climbBurnPerHr ?? preset.climbBurnPerHr,
      descentBurnPerHr: custom.descentBurnPerHr ?? preset.descentBurnPerHr,
      taxiBurnPerMin: custom.taxiBurnPerMin ?? preset.taxiBurnPerMin,
      defaultFl: custom.defaultFl ?? preset.defaultFl,
      maxCeilingFl: custom.maxCeilingFl ?? preset.maxCeilingFl,
      fuelBiasPct: custom.fuelBiasPct ?? 0,
      cruiseSpeedLabel: custom.cruiseSpeedLabel ?? preset.cruiseSpeedLabel,
      equip: custom.equip ?? preset.equip,
      pbn: custom.pbn ?? preset.pbn,
      transponder: custom.transponder ?? preset.transponder ?? "SB1",
      color: custom.color ?? preset.color ?? "WHITE",
      reserveMin: custom.reserveMin ?? preset.reserveMin ?? 30,
      contingencyPct: custom.contingencyPct ?? preset.contingencyPct ?? 5,
    };
  };

  const [perfForm, setPerfForm] = useState(() => buildPerfFormForReg(activeReg));

  /* ─── TAB B: Loadsheet W&B Config Form State ─── */
  const currentWbConfig = useMemo(() => {
    if (activeReg && configsMap[activeReg]) return configsMap[activeReg];
    return buildDefaultAircraftLoadsheetConfig(activeAircraft || { reg: activeReg });
  }, [configsMap, activeAircraft, activeReg]);

  const [wbDraft, setWbDraft] = useState(() =>
    JSON.parse(JSON.stringify(currentWbConfig))
  );

  /* ─── TAB C: Aircraft RTOW Performance Form State ─── */
  const buildRtowFormForReg = (reg) => {
    const ac = fleet.find((a) => a.reg === reg) || fleet[0];
    const spec = getAircraftRtowSpec(ac, fpAircraftProfiles[reg], configsMap[reg]);
    return {
      ...spec,
      flapsText: (spec.flapsOptions || []).join(", "),
    };
  };
  const [rtowForm, setRtowForm] = useState(() => buildRtowFormForReg(activeReg));

  useEffect(() => {
    setPerfForm(buildPerfFormForReg(activeReg));
    setWbDraft(JSON.parse(JSON.stringify(currentWbConfig)));
    setRtowForm(buildRtowFormForReg(activeReg));
  }, [activeReg, fpAircraftProfiles, currentWbConfig]);

  const handleChooseAircraft = (reg) => {
    setActiveReg(reg);
    onSelectReg?.(reg);
  };

  // Sample W&B calculation for live Envelope Polygon preview
  const previewResult = useMemo(() => {
    const zMap = {};
    (wbDraft.zones || []).forEach((z) => {
      zMap[z.id] = Math.round((Number(z.maxPax) || 10) * 0.6);
    });
    const hMap = {};
    (wbDraft.holds || []).forEach((h, i) => {
      hMap[h.id] = i === 0 ? 400 : 0;
    });
    return calculateLoadsheet(wbDraft, {
      cockpitCrewCount: 2,
      cabinCrewCount: 1,
      paxAvgWeight: wbDraft.stdPaxWt || 84,
      pantryWt: wbDraft.pantryWt ?? 150,
      zonePax: zMap,
      holdWeights: hMap,
      blockFuelKg: Math.round((Number(wbDraft.maxFuelKg) || 4000) * 0.45),
      taxiFuelKg: 120,
      tripFuelKg: Math.round((Number(wbDraft.maxFuelKg) || 4000) * 0.25),
    });
  }, [wbDraft]);

  const handleApplyPerfPreset = (presetKey) => {
    const p = AIRCRAFT_FP_PRESETS[presetKey];
    if (!p) return;
    setPerfForm((prev) => ({
      ...prev,
      cruiseTas: p.cruiseTas,
      climbTas: p.climbTas,
      descentTas: p.descentTas,
      hourlyBurnKg: p.hourlyBurnKg,
      climbBurnPerHr: p.climbBurnPerHr,
      descentBurnPerHr: p.descentBurnPerHr,
      taxiBurnPerMin: p.taxiBurnPerMin,
      defaultFl: p.defaultFl,
      maxCeilingFl: p.maxCeilingFl,
      cruiseSpeedLabel: p.cruiseSpeedLabel,
      equip: p.equip,
      pbn: p.pbn,
      transponder: p.transponder || "SB1",
      color: p.color || "WHITE",
    }));
    showToast(lbl(`تم تحميل قالب ${p.label}`, `Loaded ${p.label} preset`), "success");
  };

  const handleSavePerf = () => {
    if (!activeReg) return;
    if (!canEditSettings) {
      showToast(lbl("ليس لديك صلاحية تعديل إعدادات الطائرات", "No permission"), "warning");
      return;
    }
    const existing = fpAircraftProfiles[activeReg] || {};
    const updated = {
      ...fpAircraftProfiles,
      [activeReg]: {
        ...existing,
        ...perfForm,
        updatedAt: new Date().toISOString(),
        updatedBy: user?.fullName || user?.username || "",
      },
    };
    setSyncStatus?.("syncing");
    saveFlightPlanAircraftProfiles(updated);
    onSaveFpProfiles?.(updated);
    logSafe(user, "UPDATE", "FlightPlan:AircraftProfile", activeReg, activeReg, {
      defaultFl: perfForm.defaultFl,
      cruiseTas: perfForm.cruiseTas,
      fuelBiasPct: perfForm.fuelBiasPct,
    });
    setSyncStatus?.("synced");
    showToast(
      lbl(`تم حفظ إعدادات أداء الطائرة ${activeReg}`, `Saved performance profile for ${activeReg}`),
      "success"
    );
  };

  const handleApplyRtowPreset = (presetKey) => {
    const p = AIRCRAFT_RTOW_PRESETS[presetKey];
    if (!p) return;
    setRtowForm({
      ...p,
      flapsText: (p.flapsOptions || []).join(", "),
    });
    showToast(lbl(`تم تحميل قالب RTOW (${presetKey})`, `Loaded RTOW preset (${presetKey})`), "success");
  };

  const handleSaveRtow = () => {
    if (!activeReg) return;
    if (!canEditSettings) {
      showToast(lbl("ليس لديك صلاحية تعديل إعدادات الطائرات", "No permission"), "warning");
      return;
    }
    const flapsArr = String(rtowForm.flapsText || "")
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    const { flapsText: _ignore, ...cleanRtow } = rtowForm;
    const existing = fpAircraftProfiles[activeReg] || buildPerfFormForReg(activeReg);
    const updated = {
      ...fpAircraftProfiles,
      [activeReg]: {
        ...existing,
        rtow: {
          ...cleanRtow,
          flapsOptions: flapsArr.length > 0 ? flapsArr : ["FLAPS 9", "FLAPS 18"],
        },
        updatedAt: new Date().toISOString(),
        updatedBy: user?.fullName || user?.username || "",
      },
    };
    setSyncStatus?.("syncing");
    saveFlightPlanAircraftProfiles(updated);
    onSaveFpProfiles?.(updated);
    logSafe(user, "UPDATE", "RTOW:AircraftSpec", activeReg, activeReg, {
      refToraM: cleanRtow.refToraM,
      v1BaseKt: cleanRtow.v1BaseKt,
    });
    setSyncStatus?.("synced");
    showToast(
      lbl(`تم حفظ إعدادات الأداء والمدارج (RTOW) للطائرة ${activeReg}`, `Saved RTOW performance specs for ${activeReg}`),
      "success"
    );
  };

  const handleApplyWbPreset = (presetKey) => {
    const fresh = buildDefaultAircraftLoadsheetConfig(
      activeAircraft || { reg: activeReg },
      presetKey
    );
    setWbDraft(fresh);
    showToast(
      lbl("تم تحميل قالب الوزن والاتزان — اضغط حفظ لتثبيت التعديلات", "W&B preset loaded — click Save to apply"),
      "info"
    );
  };

  const handleSaveWbConfig = () => {
    if (!activeReg) return;
    if (!canEditSettings) {
      showToast(lbl("ليس لديك صلاحية تعديل إعدادات الطائرات", "No permission"), "warning");
      return;
    }
    const next = {
      ...configsMap,
      [activeReg]: {
        ...wbDraft,
        reg: activeReg,
        updatedAt: new Date().toISOString(),
        updatedBy: user?.fullName || user?.username || "",
      },
    };
    setSyncStatus?.("syncing");
    const saved = saveLoadsheetConfigs(next);
    onSaveWbConfigMap?.(saved);
    logSafe(user, "UPDATE", "Loadsheet:Config", activeReg, activeReg, {
      bew: wbDraft.bew,
      mtow: wbDraft.mtow,
    });
    setSyncStatus?.("synced");
    showToast(
      lbl(`تم حفظ إعدادات الوزن والاتزان للطائرة ${activeReg}`, `Saved W&B configuration for ${activeReg}`),
      "success"
    );
  };

  return (
    <div className="flex flex-col gap-1.5 fade-in h-full min-h-0">
      {/* Compact Header & Tab Switcher */}
      <div
        className="rounded-lg overflow-hidden shrink-0"
        style={{ border: "1px solid var(--border-default)", backgroundColor: "var(--bg-card)" }}
      >
        <div
          className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-white"
          style={{ backgroundColor: "#16325c" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {!hideBackButton && onBackToDispatch && (
              <button
                type="button"
                onClick={onBackToDispatch}
                className="px-2.5 py-1 rounded text-[11px] font-bold bg-white/15 hover:bg-white/25 text-white inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5 rtl:hidden" />
                <ArrowRight className="w-3.5 h-3.5 ltr:hidden" />
                <span>{backButtonLabel || lbl("رجوع", "Back")}</span>
              </button>
            )}

            <div className="min-w-0 flex items-center gap-2">
              <Settings className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span className="text-xs font-extrabold truncate">
                {lbl("الإعدادات الفنية للطائرة (الأداء والوزن والـ RTOW)", "Aircraft Technical Settings (Perf, W&B & RTOW)")}
              </span>
            </div>
          </div>

          {activeReg && (
            <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold bg-white/10 px-2.5 py-0.5 rounded">
              <Plane className="w-3.5 h-3.5 text-sky-300" />
              <span>{activeReg}</span>
              <span className="text-slate-300 font-normal">·</span>
              <span className="text-sky-200">{activeAircraft?.type || activeAircraft?.icaoCode || "ACFT"}</span>
            </div>
          )}
        </div>

        {/* Sub-page Tab Bar */}
        <div
          className="px-2.5 py-1 flex flex-wrap items-center justify-between gap-1.5 border-t"
          style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center gap-1">
            {[
              {
                id: "perf",
                icon: Compass,
                label: lbl("إعدادات خطة الطيران", "Flight Plan Perf"),
              },
              {
                id: "wb",
                icon: Scale,
                label: lbl("الوزن والاتزان (Loadsheet W&B)", "Loadsheet W&B"),
              },
              {
                id: "rtow",
                icon: Sliders,
                label: lbl("أداء الإقلاع (RTOW Specs)", "Runway & RTOW"),
              },
            ].map((tb) => {
              const Icon = tb.icon;
              const isAct = activeTab === tb.id;
              return (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setActiveTab(tb.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                    isAct ? "bg-[#16325c] text-white" : ""
                  }`}
                  style={isAct ? undefined : { color: "var(--text-muted)" }}
                >
                  <Icon className="w-3 h-3" />
                  <span>{tb.label}</span>
                </button>
              );
            })}
          </div>

          <div className="text-[10.5px] font-mono" style={{ color: "var(--text-muted)" }}>
            {activeTab === "perf" || activeTab === "rtow"
              ? fpAircraftProfiles[activeReg]?.updatedAt
                ? `${lbl("تحديث:", "Saved:")} ${String(fpAircraftProfiles[activeReg].updatedAt).slice(0, 16).replace("T", " ")}`
                : lbl("افتراضي الطراز", "Model defaults")
              : configsMap[activeReg]?.updatedAt
              ? `${lbl("تحديث:", "Saved:")} ${String(configsMap[activeReg].updatedAt).slice(0, 16).replace("T", " ")}`
              : lbl("افتراضي الوزن", "Default W&B")}
          </div>
        </div>
      </div>

      {/* Main Grid: Compact Fleet Sidebar + Full-Screen Settings Workspace */}
      {fleet.length === 0 ? (
        <div className="rounded-lg p-8 text-center" style={cardStyle}>
          <Plane className="w-9 h-9 mx-auto mb-2 opacity-30" style={{ color: "var(--text-muted)" }} />
          <div className="text-xs font-bold" style={{ color: "var(--text-muted)" }}>
            {lbl("لا توجد طائرات مسجلة على النظام.", "No registered fleet aircraft found.")}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-start flex-1 min-h-0">
          {/* SLIM FLEET SIDEBAR (hidden when opened for a specific aircraft from Settings -> Fleet) */}
          {!hideSidebar && (
            <div className="lg:col-span-3 xl:col-span-2 rounded-lg overflow-hidden" style={cardStyle}>
              <div
                className="px-2.5 py-1.5 text-[11px] font-bold text-white flex items-center justify-between"
                style={{ backgroundColor: "#16325c" }}
              >
                <span>{lbl("الأسطول", "Fleet")}</span>
                <span className="font-mono text-[10.5px] text-sky-200 tabular-nums">{fleet.length}</span>
              </div>
              <div className="p-1.5 border-b" style={{ borderColor: "var(--border-default)" }}>
                <div className="relative">
                  <Search className="w-3 h-3 absolute start-2 top-2 text-slate-400 pointer-events-none" />
                  <Input
                    value={fleetSearch}
                    onChange={(e) => setFleetSearch(e.target.value)}
                    placeholder={lbl("بحث...", "Search tail...")}
                    className="ps-6 h-7 text-[11px] font-mono"
                  />
                </div>
              </div>
              <div className="divide-y max-h-[calc(100vh-14rem)] overflow-y-auto" style={{ borderColor: "var(--border-default)" }}>
                {filteredFleet.map((ac) => {
                  const isSelected = ac.reg === activeReg;
                  const hasCustomPerf = Boolean(fpAircraftProfiles[ac.reg]);
                  const hasCustomWb = Boolean(configsMap[ac.reg]);
                  const unit = configsMap[ac.reg]?.weightUnit || "kg";
                  return (
                    <button
                      key={ac.id || ac.reg}
                      type="button"
                      onClick={() => handleChooseAircraft(ac.reg)}
                      className={`w-full px-2.5 py-1.5 text-start flex items-center justify-between gap-1.5 transition cursor-pointer ${
                        isSelected
                          ? "bg-sky-500/12 font-bold"
                          : "hover:bg-slate-500/5"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <Plane className={`w-3 h-3 shrink-0 ${isSelected ? "text-[#16325c] dark:text-sky-400" : "text-slate-400"}`} />
                          <span
                            className={`font-mono text-[11px] font-extrabold truncate ${
                              isSelected ? "text-[#16325c] dark:text-sky-400" : ""
                            }`}
                            style={isSelected ? undefined : { color: "var(--text-primary)" }}
                          >
                            {ac.reg}
                          </span>
                        </div>
                        <div className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                          {ac.type || ac.icaoCode || "Aircraft"} · {unit}
                        </div>
                      </div>
                      {(hasCustomPerf || hasCustomWb) && (
                        <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" title={lbl("مخصص", "Customized")} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* RIGHT SETTINGS WORKSPACE */}
          <div className={`${hideSidebar ? "lg:col-span-12" : "lg:col-span-9 xl:col-span-10"} min-w-0 space-y-2`}>
            {activeTab === "perf" ? (
              <div className="space-y-2">
                {/* Action & Preset Header */}
                <div className="rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2" style={cardStyle}>
                  <div className="min-w-0">
                    <h3 className="text-xs font-extrabold truncate" style={{ color: "var(--text-primary)" }}>
                      {lbl(`أداء ووقود الطائرة: ${activeReg}`, `Flight Plan Profile: ${activeReg}`)}
                    </h3>
                    <p className="text-[10.5px] truncate" style={{ color: "var(--text-muted)" }}>
                      {lbl("السرعات ومعدلات الوقود والـ Bias وتجهيزات ICAO", "TAS, hourly fuel burn, bias % & ICAO 10/18")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) handleApplyPerfPreset(e.target.value);
                      }}
                      className="h-7 text-[11px] py-0 min-w-[155px]"
                    >
                      <option value="">{lbl("✨ قالب طراز...", "✨ Preset...")}</option>
                      {Object.keys(AIRCRAFT_FP_PRESETS).map((k) => (
                        <option key={k} value={k}>
                          {AIRCRAFT_FP_PRESETS[k].label}
                        </option>
                      ))}
                    </Select>
                    <button
                      type="button"
                      onClick={handleSavePerf}
                      className="h-7 px-3 rounded-md text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer bg-[#16325c] hover:bg-[#1e437a] whitespace-nowrap"
                    >
                      <Save className="w-3 h-3" />
                      <span>{lbl("حفظ الأداء", "Save Perf")}</span>
                    </button>
                  </div>
                </div>

                {/* 3-Column Parameter Groups */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {/* Speeds & Altitudes */}
                  <div className="rounded-lg p-2.5 space-y-1.5" style={cardStyle}>
                    <div className="flex items-center gap-2 pb-2 border-b text-xs font-bold" style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}>
                      <Compass className="w-4 h-4 text-sky-500" />
                      <span>{lbl("السرعات والارتفاعات", "Speeds & Altitudes")}</span>
                    </div>
                    <Field label={lbl("مستوى العبور الافتراضي (Default FL)", "Default Cruise FL")}>
                      <Input type="number" value={perfForm.defaultFl} onChange={(e) => setPerfForm({ ...perfForm, defaultFl: Number(e.target.value) })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("أقصى ارتفاع معتمد (Max Ceiling FL)", "Max Ceiling FL")}>
                      <Input type="number" value={perfForm.maxCeilingFl} onChange={(e) => setPerfForm({ ...perfForm, maxCeilingFl: Number(e.target.value) })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("جدول السرعة (Cruise Mode)", "Cruise Speed Mode")}>
                      <Input value={perfForm.cruiseSpeedLabel} onChange={(e) => setPerfForm({ ...perfForm, cruiseSpeedLabel: e.target.value.toUpperCase() })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("سرعة العبور (Cruise TAS kt)", "Cruise TAS (kt)")}>
                      <Input type="number" value={perfForm.cruiseTas} onChange={(e) => setPerfForm({ ...perfForm, cruiseTas: Number(e.target.value) })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("سرعة الصعود (Climb TAS kt)", "Climb TAS (kt)")}>
                      <Input type="number" value={perfForm.climbTas} onChange={(e) => setPerfForm({ ...perfForm, climbTas: Number(e.target.value) })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("سرعة النزول (Descent TAS kt)", "Descent TAS (kt)")}>
                      <Input type="number" value={perfForm.descentTas} onChange={(e) => setPerfForm({ ...perfForm, descentTas: Number(e.target.value) })} className="h-8 text-xs font-mono" />
                    </Field>
                  </div>

                  {/* Fuel Burn & Bias */}
                  <div className="rounded-xl p-3.5 space-y-2.5" style={cardStyle}>
                    <div className="flex items-center gap-2 pb-2 border-b text-xs font-bold" style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}>
                      <Fuel className="w-4 h-4 text-emerald-500" />
                      <span>{lbl("استهلاك الوقود والـ Bias", "Fuel Burn & Bias")}</span>
                    </div>
                    <Field label={lbl("معامل انحراف الوقود (Fuel Bias %)", "Fuel Bias % (Engine Factor)")}>
                      <div className="flex items-center gap-1.5">
                        <Input type="number" step="0.5" value={perfForm.fuelBiasPct} onChange={(e) => setPerfForm({ ...perfForm, fuelBiasPct: Number(e.target.value) })} className="h-8 text-xs font-mono font-bold" />
                        <span className="text-xs font-mono font-bold">%</span>
                      </div>
                    </Field>
                    <Field label={lbl("استهلاك العبور (Cruise kg/h)", "Cruise Burn (kg/h)")}>
                      <Input type="number" value={perfForm.hourlyBurnKg} onChange={(e) => setPerfForm({ ...perfForm, hourlyBurnKg: Number(e.target.value) })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("استهلاك الصعود (Climb kg/h)", "Climb Burn (kg/h)")}>
                      <Input type="number" value={perfForm.climbBurnPerHr} onChange={(e) => setPerfForm({ ...perfForm, climbBurnPerHr: Number(e.target.value) })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("استهلاك النزول (Descent kg/h)", "Descent Burn (kg/h)")}>
                      <Input type="number" value={perfForm.descentBurnPerHr} onChange={(e) => setPerfForm({ ...perfForm, descentBurnPerHr: Number(e.target.value) })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("استهلاك التاكسي (kg/min)", "Taxi Burn (kg/min)")}>
                      <Input type="number" step="0.1" value={perfForm.taxiBurnPerMin} onChange={(e) => setPerfForm({ ...perfForm, taxiBurnPerMin: Number(e.target.value) })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("الاحتياطي النهائي (min) / الطوارئ (%)", "Final Reserve (min) / Cont (%)")}>
                      <div className="grid grid-cols-2 gap-1.5">
                        <Input type="number" value={perfForm.reserveMin} onChange={(e) => setPerfForm({ ...perfForm, reserveMin: Number(e.target.value) })} className="h-8 text-xs font-mono" title="Reserve Minutes" />
                        <Input type="number" value={perfForm.contingencyPct} onChange={(e) => setPerfForm({ ...perfForm, contingencyPct: Number(e.target.value) })} className="h-8 text-xs font-mono" title="Contingency %" />
                      </div>
                    </Field>
                  </div>

                  {/* ICAO & Equipment */}
                  <div className="rounded-xl p-3.5 space-y-2.5" style={cardStyle}>
                    <div className="flex items-center gap-2 pb-2 border-b text-xs font-bold" style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}>
                      <Sliders className="w-4 h-4 text-amber-500" />
                      <span>{lbl("معدات الـ ICAO واللون", "ICAO Equipment & Markings")}</span>
                    </div>
                    <Field label={lbl("تجهيزات الملاحة (Item 10a)", "Item 10a Equipment")}>
                      <Input value={perfForm.equip} onChange={(e) => setPerfForm({ ...perfForm, equip: e.target.value.toUpperCase() })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("قدرات الملاحة (Item 18 PBN)", "Item 18 PBN")}>
                      <Input value={perfForm.pbn} onChange={(e) => setPerfForm({ ...perfForm, pbn: e.target.value.toUpperCase() })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("جهاز الإرسال (Transponder)", "Transponder")}>
                      <Input value={perfForm.transponder} onChange={(e) => setPerfForm({ ...perfForm, transponder: e.target.value.toUpperCase() })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("لون وعلامات الطائرة (Item 19 A/)", "Color & Markings")}>
                      <Input value={perfForm.color} onChange={(e) => setPerfForm({ ...perfForm, color: e.target.value.toUpperCase() })} className="h-8 text-xs font-mono" />
                    </Field>
                  </div>
                </div>
              </div>
            ) : activeTab === "wb" ? (
              <div className="space-y-2">
                {/* W&B Header */}
                <div className="rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2" style={cardStyle}>
                  <div className="min-w-0">
                    <h3 className="text-xs font-extrabold truncate" style={{ color: "var(--text-primary)" }}>
                      {lbl(`الوزن والاتزان للطائرة: ${activeReg}`, `Loadsheet W&B Config: ${activeReg}`)}
                    </h3>
                    <p className="text-[10.5px] truncate" style={{ color: "var(--text-muted)" }}>
                      {lbl("الأوزان الهيكلية ومناطق المقصورة ومخازن الشحن ومخطط CG", "Structural limits, datum/MAC, zones, cargo holds & CG envelope")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) handleApplyWbPreset(e.target.value);
                      }}
                      className="h-7 text-[11px] py-0 min-w-[155px]"
                    >
                      <option value="">{lbl("✨ قالب وزن...", "✨ W&B Preset...")}</option>
                      {Object.values(AIRCRAFT_WB_PRESETS).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </Select>
                    <button
                      type="button"
                      onClick={handleSaveWbConfig}
                      className="h-7 px-3 rounded-md text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer bg-[#16325c] hover:bg-[#1e437a] whitespace-nowrap"
                    >
                      <Save className="w-3 h-3" />
                      <span>{lbl("حفظ الأوزان", "Save W&B")}</span>
                    </button>
                  </div>
                </div>

                {/* Structural Weights + Live Envelope Preview */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-2 items-start">
                  <div className="xl:col-span-7 rounded-lg p-2.5 space-y-2" style={cardStyle}>
                    <div className="text-xs font-bold pb-1.5 border-b" style={{ color: "var(--text-primary)", borderColor: "var(--border-default)" }}>
                      {lbl("الأوزان الهيكلية ومعاملات التوازن", "Structural Weights & CG Datum")}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <Field label={lbl("الوزن الفارغ BEW", "Basic Empty Wt")}>
                        <Input type="number" value={wbDraft.bew ?? 0} onChange={(e) => setWbDraft({ ...wbDraft, bew: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                      <Field label={lbl("ذراع BEW (m)", "BEW Arm (m)")}>
                        <Input type="number" step="0.01" value={wbDraft.bewArm ?? 0} onChange={(e) => setWbDraft({ ...wbDraft, bewArm: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                      <Field label={lbl("وحدة CG", "CG Unit")}>
                        <Select value={wbDraft.cgUnit || "%MAC"} onChange={(e) => setWbDraft({ ...wbDraft, cgUnit: e.target.value })} className="h-8 text-xs py-0">
                          <option value="%MAC">%MAC</option>
                          <option value="ARM">Arm (m)</option>
                        </Select>
                      </Field>
                      <Field label="LEMAC (m)">
                        <Input type="number" step="0.01" value={wbDraft.lemac ?? 0} onChange={(e) => setWbDraft({ ...wbDraft, lemac: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                      <Field label="MAC Length (m)">
                        <Input type="number" step="0.01" value={wbDraft.macLength ?? 0} onChange={(e) => setWbDraft({ ...wbDraft, macLength: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                      <Field label={lbl("وحدة الوزن", "Weight Unit")}>
                        <Select value={wbDraft.weightUnit || "kg"} onChange={(e) => setWbDraft({ ...wbDraft, weightUnit: e.target.value })} className="h-8 text-xs py-0">
                          <option value="kg">kg</option>
                          <option value="lbs">lbs</option>
                        </Select>
                      </Field>
                      <Field label="MZFW">
                        <Input type="number" value={wbDraft.mzfw ?? 0} onChange={(e) => setWbDraft({ ...wbDraft, mzfw: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                      <Field label="MTOW">
                        <Input type="number" value={wbDraft.mtow ?? 0} onChange={(e) => setWbDraft({ ...wbDraft, mtow: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                      <Field label="MLW">
                        <Input type="number" value={wbDraft.mlw ?? 0} onChange={(e) => setWbDraft({ ...wbDraft, mlw: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                      <Field label="MRW">
                        <Input type="number" value={wbDraft.mrw ?? 0} onChange={(e) => setWbDraft({ ...wbDraft, mrw: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                      <Field label={lbl("أقصى وقود", "Max Fuel")}>
                        <Input type="number" value={wbDraft.maxFuelKg ?? 0} onChange={(e) => setWbDraft({ ...wbDraft, maxFuelKg: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                      <Field label={lbl("ذراع الوقود / الكثافة", "Fuel Arm / Density")}>
                        <div className="flex gap-1">
                          <Input type="number" step="0.01" value={wbDraft.fuelArm ?? 0} onChange={(e) => setWbDraft({ ...wbDraft, fuelArm: +e.target.value })} className="h-8 text-xs font-mono" />
                          <Input type="number" step="0.01" value={wbDraft.fuelDensity ?? 0.8} onChange={(e) => setWbDraft({ ...wbDraft, fuelDensity: +e.target.value })} className="h-8 text-xs font-mono w-16" />
                        </div>
                      </Field>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      <Field label={lbl("وزن الكوكبت", "Cockpit Wt")}>
                        <Input type="number" value={wbDraft.cockpitCrewStdWt ?? 85} onChange={(e) => setWbDraft({ ...wbDraft, cockpitCrewStdWt: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                      <Field label={lbl("وزن الضيافة", "Cabin Crew Wt")}>
                        <Input type="number" value={wbDraft.cabinCrewStdWt ?? 75} onChange={(e) => setWbDraft({ ...wbDraft, cabinCrewStdWt: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                      <Field label={lbl("وزن الراكب", "Std PAX Wt")}>
                        <Input type="number" value={wbDraft.stdPaxWt ?? 84} onChange={(e) => setWbDraft({ ...wbDraft, stdPaxWt: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                      <Field label={lbl("ذراع الطاقم", "Crew Arm")}>
                        <Input type="number" step="0.01" value={wbDraft.crewArm ?? 0} onChange={(e) => setWbDraft({ ...wbDraft, crewArm: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                    </div>
                  </div>

                  {/* Live Envelope Preview + Polygon Points Editor */}
                  <div className="xl:col-span-5 space-y-3">
                    {CgEnvelopeChartComponent && (
                      <CgEnvelopeChartComponent config={wbDraft} result={previewResult} lbl={lbl} />
                    )}
                    <div className="rounded-xl p-3 space-y-2" style={cardStyle}>
                      <div className="flex items-center justify-between pb-1.5 border-b" style={{ borderColor: "var(--border-default)" }}>
                        <span className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                          {lbl("نقاط حدود التوازن (CG Envelope)", "CG Envelope Bounds")}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setWbDraft({
                              ...wbDraft,
                              envelope: [...(wbDraft.envelope || []), { weight: wbDraft.mtow || 30000, fwd: 15, aft: 33 }],
                            })
                          }
                          className="px-2 py-1 rounded text-[11px] font-bold bg-sky-500/15 text-sky-500 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> {lbl("نقطة", "Point")}
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {(wbDraft.envelope || []).map((pt, idx) => (
                          <div key={idx} className="grid grid-cols-4 gap-1.5 items-center p-1.5 rounded-lg" style={innerStyle}>
                            <Field label={lbl("الوزن", "Weight")}>
                              <Input
                                type="number"
                                value={pt.weight}
                                onChange={(e) => {
                                  const next = [...wbDraft.envelope];
                                  next[idx] = { ...next[idx], weight: +e.target.value };
                                  setWbDraft({ ...wbDraft, envelope: next });
                                }}
                                className="h-7 text-xs font-mono"
                              />
                            </Field>
                            <Field label="Fwd">
                              <Input
                                type="number"
                                step="0.1"
                                value={pt.fwd}
                                onChange={(e) => {
                                  const next = [...wbDraft.envelope];
                                  next[idx] = { ...next[idx], fwd: +e.target.value };
                                  setWbDraft({ ...wbDraft, envelope: next });
                                }}
                                className="h-7 text-xs font-mono"
                              />
                            </Field>
                            <Field label="Aft">
                              <Input
                                type="number"
                                step="0.1"
                                value={pt.aft}
                                onChange={(e) => {
                                  const next = [...wbDraft.envelope];
                                  next[idx] = { ...next[idx], aft: +e.target.value };
                                  setWbDraft({ ...wbDraft, envelope: next });
                                }}
                                className="h-7 text-xs font-mono"
                              />
                            </Field>
                            <div className="flex justify-end pt-4">
                              <button
                                type="button"
                                onClick={() =>
                                  setWbDraft({
                                    ...wbDraft,
                                    envelope: wbDraft.envelope.filter((_, i) => i !== idx),
                                  })
                                }
                                className="p-1.5 rounded bg-rose-500/15 text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Zones & Cargo Holds */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-xl p-3 space-y-2.5" style={cardStyle}>
                    <div className="flex items-center justify-between pb-1.5 border-b" style={{ borderColor: "var(--border-default)" }}>
                      <span className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                        {lbl("مناطق المقصورة (PAX Zones)", "Cabin PAX Zones")}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setWbDraft({
                            ...wbDraft,
                            zones: [
                              ...(wbDraft.zones || []),
                              { id: `Z${(wbDraft.zones?.length || 0) + 1}`, name: `Zone ${(wbDraft.zones?.length || 0) + 1}`, maxPax: 20, arm: wbDraft.bewArm || 15 },
                            ],
                          })
                        }
                        className="px-2 py-1 rounded text-[11px] font-bold bg-emerald-500/15 text-emerald-500 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> {lbl("منطقة", "Zone")}
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {(wbDraft.zones || []).map((z, idx) => (
                        <div key={z.id || idx} className="grid grid-cols-12 gap-1.5 items-center p-1.5 rounded-lg" style={innerStyle}>
                          <div className="col-span-5">
                            <Input
                              value={z.name}
                              onChange={(e) => {
                                const next = [...wbDraft.zones];
                                next[idx] = { ...next[idx], name: e.target.value };
                                setWbDraft({ ...wbDraft, zones: next });
                              }}
                              className="h-7 text-xs"
                              placeholder="Zone Name"
                            />
                          </div>
                          <div className="col-span-3">
                            <Input
                              type="number"
                              value={z.maxPax}
                              onChange={(e) => {
                                const next = [...wbDraft.zones];
                                next[idx] = { ...next[idx], maxPax: +e.target.value };
                                setWbDraft({ ...wbDraft, zones: next });
                              }}
                              className="h-7 text-xs font-mono"
                              title="Max PAX"
                            />
                          </div>
                          <div className="col-span-3">
                            <Input
                              type="number"
                              step="0.01"
                              value={z.arm}
                              onChange={(e) => {
                                const next = [...wbDraft.zones];
                                next[idx] = { ...next[idx], arm: +e.target.value };
                                setWbDraft({ ...wbDraft, zones: next });
                              }}
                              className="h-7 text-xs font-mono"
                              title="Arm (m)"
                            />
                          </div>
                          <div className="col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                setWbDraft({
                                  ...wbDraft,
                                  zones: wbDraft.zones.filter((_, i) => i !== idx),
                                })
                              }
                              className="p-1 rounded bg-rose-500/15 text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl p-3 space-y-2.5" style={cardStyle}>
                    <div className="flex items-center justify-between pb-1.5 border-b" style={{ borderColor: "var(--border-default)" }}>
                      <span className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                        {lbl("مخازن الشحن والحقائب (Cargo Holds)", "Cargo / Baggage Holds")}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setWbDraft({
                            ...wbDraft,
                            holds: [
                              ...(wbDraft.holds || []),
                              { id: `C${(wbDraft.holds?.length || 0) + 1}`, name: `Hold ${(wbDraft.holds?.length || 0) + 1}`, maxKg: 1000, arm: wbDraft.bewArm || 15 },
                            ],
                          })
                        }
                        className="px-2 py-1 rounded text-[11px] font-bold bg-amber-500/15 text-amber-500 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> {lbl("مخزن", "Hold")}
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {(wbDraft.holds || []).map((h, idx) => (
                        <div key={h.id || idx} className="grid grid-cols-12 gap-1.5 items-center p-1.5 rounded-lg" style={innerStyle}>
                          <div className="col-span-5">
                            <Input
                              value={h.name}
                              onChange={(e) => {
                                const next = [...wbDraft.holds];
                                next[idx] = { ...next[idx], name: e.target.value };
                                setWbDraft({ ...wbDraft, holds: next });
                              }}
                              className="h-7 text-xs"
                              placeholder="Hold Name"
                            />
                          </div>
                          <div className="col-span-3">
                            <Input
                              type="number"
                              value={h.maxKg}
                              onChange={(e) => {
                                const next = [...wbDraft.holds];
                                next[idx] = { ...next[idx], maxKg: +e.target.value };
                                setWbDraft({ ...wbDraft, holds: next });
                              }}
                              className="h-7 text-xs font-mono"
                              title="Max Weight"
                            />
                          </div>
                          <div className="col-span-3">
                            <Input
                              type="number"
                              step="0.01"
                              value={h.arm}
                              onChange={(e) => {
                                const next = [...wbDraft.holds];
                                next[idx] = { ...next[idx], arm: +e.target.value };
                                setWbDraft({ ...wbDraft, holds: next });
                              }}
                              className="h-7 text-xs font-mono"
                              title="Arm (m)"
                            />
                          </div>
                          <div className="col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                setWbDraft({
                                  ...wbDraft,
                                  holds: wbDraft.holds.filter((_, i) => i !== idx),
                                })
                              }
                              className="p-1 rounded bg-rose-500/15 text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2" style={cardStyle}>
                  <div className="min-w-0">
                    <h3 className="text-xs font-extrabold truncate" style={{ color: "var(--text-primary)" }}>
                      {lbl(`إعدادات الإقلاع والمدارج (RTOW): ${activeReg}`, `Takeoff & Runway RTOW Specs: ${activeReg}`)}
                    </h3>
                    <p className="text-[10.5px] truncate" style={{ color: "var(--text-muted)" }}>
                      {lbl(
                        "معاملات حساب RTOW والسرعات V1/VR/V2/VREF وحدود الرياح والحرارة",
                        "Reference runways, V-speeds baseline, temperature/altitude & wind limits"
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) handleApplyRtowPreset(e.target.value);
                      }}
                      className="h-7 text-[11px] py-0 min-w-[145px]"
                    >
                      <option value="">{lbl("✨ قالب RTOW...", "✨ RTOW Preset...")}</option>
                      {Object.keys(AIRCRAFT_RTOW_PRESETS).map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </Select>
                    <button
                      type="button"
                      onClick={handleSaveRtow}
                      className="h-7 px-3 rounded-md text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer bg-[#16325c] hover:bg-[#1e437a] whitespace-nowrap"
                    >
                      <Save className="w-3 h-3" />
                      <span>{lbl("حفظ RTOW", "Save RTOW")}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <div className="rounded-xl p-3.5 space-y-2" style={cardStyle}>
                    <div className="text-xs font-bold pb-1.5 border-b" style={{ color: "var(--text-primary)", borderColor: "var(--border-default)" }}>
                      {lbl("المدرج والسرعات المرجعية", "Runway & V-Speeds Baseline")}
                    </div>
                    <Field label={lbl("طول المدرج المرجعي (Ref TORA m)", "Ref TORA (m)")}>
                      <Input type="number" value={rtowForm.refToraM ?? 2200} onChange={(e) => setRtowForm({ ...rtowForm, refToraM: +e.target.value })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("مسافة الإقلاع SL (Ref TODR m)", "Ref TODR SL (m)")}>
                      <Input type="number" value={rtowForm.refTodrSlM ?? 2000} onChange={(e) => setRtowForm({ ...rtowForm, refTodrSlM: +e.target.value })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("مسافة الهبوط SL (Ref LDR m)", "Ref LDR SL (m)")}>
                      <Input type="number" value={rtowForm.refLdrSlM ?? 1500} onChange={(e) => setRtowForm({ ...rtowForm, refLdrSlM: +e.target.value })} className="h-8 text-xs font-mono" />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="V1 Base (kt)">
                        <Input type="number" value={rtowForm.v1BaseKt ?? 132} onChange={(e) => setRtowForm({ ...rtowForm, v1BaseKt: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                      <Field label="VR Base (kt)">
                        <Input type="number" value={rtowForm.vrBaseKt ?? 136} onChange={(e) => setRtowForm({ ...rtowForm, vrBaseKt: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                      <Field label="V2 Base (kt)">
                        <Input type="number" value={rtowForm.v2BaseKt ?? 142} onChange={(e) => setRtowForm({ ...rtowForm, v2BaseKt: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                      <Field label="VREF Base (kt)">
                        <Input type="number" value={rtowForm.vrefBaseKt ?? 126} onChange={(e) => setRtowForm({ ...rtowForm, vrefBaseKt: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                    </div>
                  </div>

                  <div className="rounded-xl p-3.5 space-y-2" style={cardStyle}>
                    <div className="text-xs font-bold pb-1.5 border-b" style={{ color: "var(--text-primary)", borderColor: "var(--border-default)" }}>
                      {lbl("معاملات الحرارة والارتفاع والأنظمة", "WAT Penalties & Bleeds/Anti-Ice")}
                    </div>
                    <Field label={lbl("خصم الحرارة (kg / °C)", "Temp Penalty (kg/°C)")}>
                      <Input type="number" value={rtowForm.tempPenaltyKgPerC ?? 110} onChange={(e) => setRtowForm({ ...rtowForm, tempPenaltyKgPerC: +e.target.value })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("خصم الارتفاع (kg / 1000ft)", "Alt Penalty (kg/1000ft)")}>
                      <Input type="number" value={rtowForm.altPenaltyKgPer1000ft ?? 450} onChange={(e) => setRtowForm({ ...rtowForm, altPenaltyKgPer1000ft: +e.target.value })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("مكسب إغلاق Bleeds (kg)", "Bleeds OFF Gain (kg)")}>
                      <Input type="number" value={rtowForm.bleedsOffBonusKg ?? 500} onChange={(e) => setRtowForm({ ...rtowForm, bleedsOffBonusKg: +e.target.value })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("خصم Anti-Ice (kg)", "Anti-Ice Penalty (kg)")}>
                      <Input type="number" value={rtowForm.antiIcePenaltyKg ?? 600} onChange={(e) => setRtowForm({ ...rtowForm, antiIcePenaltyKg: +e.target.value })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("خصم المدرج المبلل (WET kg)", "Wet Runway Penalty (kg)")}>
                      <Input type="number" value={rtowForm.wetRunwayPenaltyKg ?? 700} onChange={(e) => setRtowForm({ ...rtowForm, wetRunwayPenaltyKg: +e.target.value })} className="h-8 text-xs font-mono" />
                    </Field>
                  </div>

                  <div className="rounded-xl p-3.5 space-y-2" style={cardStyle}>
                    <div className="text-xs font-bold pb-1.5 border-b" style={{ color: "var(--text-primary)", borderColor: "var(--border-default)" }}>
                      {lbl("الفلابس والحدود التشغيلية", "Flaps, Tire/Brake & Wind Limits")}
                    </div>
                    <Field label={lbl("إعدادات الفلابس المتاحة", "Flaps Options (comma separated)")}>
                      <Input value={rtowForm.flapsText ?? ""} onChange={(e) => setRtowForm({ ...rtowForm, flapsText: e.target.value })} className="h-8 text-xs font-mono" placeholder="FLAPS 9, FLAPS 18, FLAPS 22" />
                    </Field>
                    <Field label={lbl("الفلاب الافتراضي", "Default Takeoff Flaps")}>
                      <Input value={rtowForm.defaultFlaps ?? ""} onChange={(e) => setRtowForm({ ...rtowForm, defaultFlaps: e.target.value.toUpperCase() })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("حد الإطارات (Tire Limit kg)", "Tire Speed Limit (kg)")}>
                      <Input type="number" value={rtowForm.tireLimitKg ?? 22600} onChange={(e) => setRtowForm({ ...rtowForm, tireLimitKg: +e.target.value })} className="h-8 text-xs font-mono" />
                    </Field>
                    <Field label={lbl("حد طاقة المكابح (Brake Energy kg)", "Brake Energy Limit (kg)")}>
                      <Input type="number" value={rtowForm.brakeEnergyLimitKg ?? 22600} onChange={(e) => setRtowForm({ ...rtowForm, brakeEnergyLimitKg: +e.target.value })} className="h-8 text-xs font-mono" />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label={lbl("أقصى رياح خلفية (kt)", "Max Tailwind (kt)")}>
                        <Input type="number" value={rtowForm.maxTailwindKt ?? 10} onChange={(e) => setRtowForm({ ...rtowForm, maxTailwindKt: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                      <Field label={lbl("أقصى رياح جانبية (kt)", "Max Crosswind (kt)")}>
                        <Input type="number" value={rtowForm.maxCrosswindKt ?? 30} onChange={(e) => setRtowForm({ ...rtowForm, maxCrosswindKt: +e.target.value })} className="h-8 text-xs font-mono" />
                      </Field>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default PpsAircraftSettingsPage;
