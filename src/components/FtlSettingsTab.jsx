/* ═══════════════════════════════════════════════════════════
 * FTL REGULATION SETTINGS TAB
 * Supports: EASA (ORO.FTL), FAA (Part 117), ICAO (Annex 6), CUSTOM
 * Saves live rules into Settings + localStorage so all modules update.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect } from "react";
import {
  Clock,
  Save,
  RotateCcw,
  ShieldCheck,
  Sliders,
  CheckCircle2,
  Copy,
} from "lucide-react";
import { useBiText } from "../contexts";
import { settingsAPI } from "../api";
import { showToast } from "../utils/dialog";
import {
  FTL_STANDARD_OPTIONS,
  FTL_REGULATION_PRESETS,
  getActiveFtlConfig,
  normalizeFtlConfig,
  saveFtlConfigLocal,
} from "../utils/ftlConfig";

export function FtlSettingsTab({ settings, setSettings, setSyncStatus }) {
  const lbl = useBiText();
  const [cfg, setCfg] = useState(() => getActiveFtlConfig(settings));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCfg(getActiveFtlConfig(settings));
  }, [settings]);

  const isCustom = cfg.standard === "CUSTOM";

  const selectStandard = (stdId) => {
    if (stdId === "CUSTOM") {
      setCfg((prev) =>
        normalizeFtlConfig({
          ...prev,
          standard: "CUSTOM",
        })
      );
    } else {
      const preset = FTL_REGULATION_PRESETS[stdId] || FTL_REGULATION_PRESETS.EASA;
      setCfg(
        normalizeFtlConfig({
          ...preset,
          standard: stdId,
          acclimatisationOffset: cfg.acclimatisationOffset || preset.acclimatisationOffset,
        })
      );
    }
  };

  const clonePresetIntoCustom = (stdId) => {
    const preset = FTL_REGULATION_PRESETS[stdId] || FTL_REGULATION_PRESETS.EASA;
    setCfg(
      normalizeFtlConfig({
        ...preset,
        standard: "CUSTOM",
      })
    );
    showToast(
      lbl(
        `تم نسخ حدود ${stdId} إلى النظام المخصص للتعديل`,
        `Cloned ${stdId} limits into CUSTOM for editing`
      ),
      "info"
    );
  };

  const updateNum = (field, rawVal) => {
    const val = rawVal === "" ? "" : Number(rawVal);
    setCfg((prev) => ({
      ...prev,
      standard: "CUSTOM",
      [field]: val,
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setSyncStatus?.("syncing");
    try {
      const normalized = saveFtlConfigLocal(cfg);
      setCfg(normalized);
      setSettings?.((prev) => ({ ...(prev || {}), ftlConfig: normalized }));
      await settingsAPI.save({ ftlConfig: normalized });
      setSyncStatus?.("synced");
      showToast(
        lbl(
          `✅ تم حفظ وتطبيق نظام حساب FTL (${normalized.standard}) على كامل المنظومة`,
          `✅ Saved & applied FTL regulation (${normalized.standard}) system-wide`
        ),
        "success"
      );
    } catch (e) {
      setSyncStatus?.("error");
      showToast(
        lbl("تعذر حفظ إعدادات FTL: ", "Failed to save FTL settings: ") + e.message,
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  const NumField = ({ labelAr, labelEn, field, unit, min = 0, step = "1", hint }) => (
    <div
      className="p-2.5 rounded-lg border flex flex-col gap-1"
      style={{
        backgroundColor: "var(--bg-app)",
        borderColor: "var(--border-default)",
      }}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] font-bold leading-tight" style={{ color: "var(--text-primary)" }}>
          {lbl(labelAr, labelEn)}
        </span>
        <span className="text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>
          {unit}
        </span>
      </div>
      <input
        type="number"
        min={min}
        step={step}
        value={cfg[field] ?? ""}
        disabled={!isCustom}
        onChange={(e) => updateNum(field, e.target.value)}
        className={`w-full h-8 px-2 rounded border text-xs font-mono tabular-nums font-bold outline-none ${
          isCustom
            ? "bg-white dark:bg-slate-900 border-sky-400/70 focus:border-sky-500"
            : "bg-slate-100/80 dark:bg-slate-800/60 opacity-80 cursor-not-allowed"
        }`}
        style={{ color: "var(--text-primary)", borderColor: isCustom ? undefined : "var(--border-default)" }}
      />
      {hint && (
        <span className="text-[9.5px] leading-tight" style={{ color: "var(--text-muted)" }}>
          {hint}
        </span>
      )}
    </div>
  );

  return (
    <div className="space-y-4 fade-in">
      {/* Header */}
      <div
        className="rounded-xl p-3.5 border flex flex-wrap items-center justify-between gap-3"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-rose-600 text-white shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm md:text-base font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl("إعدادات ومعايير حساب FTL (القيادة والخدمة)", "FTL Regulation & Calculation Rules")}
            </h2>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "اختر المعيار المعتمد (EASA / FAA / ICAO) أو فعّل النظام المخصص CUSTOM لتطبيق حدودك على FTL والتقارير والجدول",
                "Choose EASA, FAA, ICAO, or CUSTOM rules applied across FTL, Schedule & Reports"
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!isCustom && (
            <button
              type="button"
              onClick={() => clonePresetIntoCustom(cfg.standard)}
              className="h-8 px-3 rounded-lg border text-xs font-bold flex items-center gap-1.5 hover:opacity-85 transition cursor-pointer"
              style={{
                borderColor: "var(--border-default)",
                backgroundColor: "var(--bg-app)",
                color: "var(--text-primary)",
              }}
            >
              <Copy className="w-3.5 h-3.5 text-sky-500" />
              <span>{lbl(`تخصيص من ${cfg.standard}`, `Customize ${cfg.standard}`)}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => selectStandard("EASA")}
            className="h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1 hover:opacity-85 transition cursor-pointer"
            style={{
              borderColor: "var(--border-default)",
              color: "var(--text-muted)",
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{lbl("افتراضي EASA", "Reset EASA")}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="h-8 px-4 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 shadow-sm transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? lbl("جاري الحفظ...", "Saving...") : lbl("حفظ وتطبيق النظام", "Save & Apply")}</span>
          </button>
        </div>
      </div>

      {/* Regulation Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {FTL_STANDARD_OPTIONS.map((opt) => {
          const active = cfg.standard === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => selectStandard(opt.id)}
              className={`p-3 rounded-xl border text-start transition cursor-pointer flex flex-col justify-between gap-2 ${
                active ? "ring-2 ring-sky-500/40" : "hover:border-sky-400/60"
              }`}
              style={{
                backgroundColor: active ? "var(--bg-app)" : "var(--bg-card)",
                borderColor: active ? "#0284c7" : "var(--border-default)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold font-mono" style={{ color: active ? "#0284c7" : "var(--text-primary)" }}>
                  {opt.id}
                </span>
                {active ? (
                  <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                ) : (
                  <ShieldCheck className="w-4 h-4 opacity-35 shrink-0" />
                )}
              </div>
              <div>
                <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                  {lbl(opt.labelAr, opt.labelEn)}
                </div>
                <div className="text-[10.5px] mt-0.5 leading-snug" style={{ color: "var(--text-muted)" }}>
                  {lbl(opt.shortDescAr, opt.shortDescEn)}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Mode Banner */}
      <div
        className="rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
        style={{
          backgroundColor: isCustom ? "rgba(2, 132, 199, 0.08)" : "var(--bg-card)",
          borderColor: isCustom ? "rgba(2, 132, 199, 0.35)" : "var(--border-default)",
        }}
      >
        <div className="flex items-center gap-2 font-semibold" style={{ color: "var(--text-primary)" }}>
          <Sliders className="w-4 h-4 text-sky-600 shrink-0" />
          <span>
            {isCustom
              ? lbl(
                  "النظام المخصص (CUSTOM) نشط — يمكنك تعديل جميع الحدود والقيم أدناه بحرية.",
                  "CUSTOM mode active — all limits and parameters below are editable."
                )
              : lbl(
                  `المعيار النشط: ${cfg.standard} — القيم مضبوطة تلقائياً وفق اللائحة المعتمدة (للتعديل اضغط "CUSTOM").`,
                  `Active Standard: ${cfg.standard} — values locked to standard regulation (switch to CUSTOM to edit).`
                )}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[11px] font-bold" style={{ color: "var(--text-muted)" }}>
            Acclimatisation:
          </label>
          <input
            type="text"
            value={cfg.acclimatisationOffset || "+02:00"}
            onChange={(e) => setCfg((prev) => ({ ...prev, acclimatisationOffset: e.target.value }))}
            className="w-20 h-7 px-2 rounded border text-xs font-mono text-center font-bold bg-white dark:bg-slate-900"
            style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          />
        </div>
      </div>

      {/* Group 1: Daily FDP, Rest & Reporting Buffers */}
      <div
        className="rounded-xl border p-3 space-y-2.5"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="text-xs font-extrabold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
          <span>1. {lbl("الراحة اليومية وفترة خدمة الطيران (Rest, FDP & Duty)", "Daily Rest, FDP & Duty Rules")}</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          <NumField labelAr="أقل راحة قبل الخدمة" labelEn="Min Rest Before" field="minRestBeforeHours" unit="hrs" min={1} />
          <NumField labelAr="أقل راحة بعد الخدمة" labelEn="Min Rest After" field="minRestAfterHours" unit="hrs" min={1} />
          <NumField labelAr="أقصى FDP أساسي" labelEn="Max FDP Base" field="maxFdpBaseHours" unit="hrs" min={1} step="0.5" />
          <NumField labelAr="أقصى FDP ذروة" labelEn="Max FDP Peak" field="maxFdpPeakHours" unit="hrs" min={1} step="0.5" />
          <NumField labelAr="أقصى FDP ليلي" labelEn="Night FDP Max" field="nightFdpMaxHours" unit="hrs" min={1} step="0.5" />
          <NumField labelAr="خصم كل قطاع إضافي" labelEn="Sector Penalty (>2)" field="fdpSectorPenaltyMin" unit="min" min={0} step="5" />
          <NumField labelAr="الحد الأدنى لـ FDP" labelEn="FDP Floor" field="fdpMinFloorHours" unit="hrs" min={1} step="0.5" />
          <NumField labelAr="قبل الإقلاع (Report On)" labelEn="Report On Before" field="reportOnBeforeMin" unit="min" min={0} step="5" />
          <NumField labelAr="بعد الوصول (Report Off)" labelEn="Report Off After" field="reportOffAfterMin" unit="min" min={0} step="5" />
          <NumField labelAr="أقصى Duty يومي" labelEn="Max Daily Duty" field="maxDailyDutyHours" unit="hrs" min={1} step="0.5" />
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1 border-t" style={{ borderColor: "var(--border-default)" }}>
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer" style={{ color: "var(--text-primary)" }}>
            <input
              type="checkbox"
              disabled={!isCustom}
              checked={Boolean(cfg.useTimeOfDayFdpTable)}
              onChange={(e) =>
                setCfg((prev) => ({ ...prev, useTimeOfDayFdpTable: e.target.checked }))
              }
              className="w-4 h-4 accent-sky-600"
            />
            <span>
              {lbl(
                "استخدام جدول توقيت الإقلاع لحساب أقصى FDP (الليل/النهار)",
                "Use Time-of-Day Start Window Table for Max FDP"
              )}
            </span>
          </label>
          <div className="flex items-center gap-2 text-xs">
            <span style={{ color: "var(--text-muted)" }}>{lbl("تعويض الراحة عند تجاوز (ساعة):", "Comp. Threshold (h):")}</span>
            <input
              type="number"
              min={1}
              step="0.5"
              disabled={!isCustom}
              value={cfg.compensationThresholdHours ?? 13}
              onChange={(e) => updateNum("compensationThresholdHours", e.target.value)}
              className="w-16 h-7 px-1.5 rounded border text-xs font-mono text-center font-bold"
              style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            />
            <span style={{ color: "var(--text-muted)" }}>{lbl("نسبة التعويض %:", "Comp %:")}</span>
            <input
              type="number"
              min={0}
              max={200}
              disabled={!isCustom}
              value={cfg.compensationFactorPct ?? 50}
              onChange={(e) => updateNum("compensationFactorPct", e.target.value)}
              className="w-16 h-7 px-1.5 rounded border text-xs font-mono text-center font-bold"
              style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            />
          </div>
        </div>
      </div>

      {/* Group 2: Cumulative Duty, Block & Days Off */}
      <div className="grid md:grid-cols-2 gap-3">
        <div
          className="rounded-xl border p-3 space-y-2.5"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-default)",
          }}
        >
          <div className="text-xs font-extrabold" style={{ color: "var(--text-primary)" }}>
            2. {lbl("الخدمة التراكمية (Cumulative Duty)", "Cumulative Duty Limits")}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <NumField labelAr="الخدمة / 7 أيام (حد أقصى)" labelEn="7 Days Max Duty" field="cumDuty7dHours" unit="hrs" min={1} />
            <NumField labelAr="الخدمة / 14 يوم (حد أقصى)" labelEn="14 Days Max Duty" field="cumDuty14dHours" unit="hrs" min={1} />
            <NumField labelAr="الخدمة / 28 يوم (حد أقصى)" labelEn="28 Days Max Duty" field="cumDuty28dHours" unit="hrs" min={1} />
            <NumField labelAr="الخدمة / سنة (حد أقصى)" labelEn="Annual Max Duty" field="cumDutyYearHours" unit="hrs" min={1} />
          </div>
        </div>

        <div
          className="rounded-xl border p-3 space-y-2.5"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-default)",
          }}
        >
          <div className="text-xs font-extrabold" style={{ color: "var(--text-primary)" }}>
            3. {lbl("البلوك التراكمي والإجازات (Block & Days Off)", "Cumulative Block Time & Days Off")}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <NumField labelAr="البلوك / 28 يوم" labelEn="28 Days Max Block" field="cumBlock28dHours" unit="hrs" min={1} />
            <NumField labelAr="البلوك / السنة التقويمية" labelEn="Calendar Year Block" field="cumBlockYearHours" unit="hrs" min={1} />
            <NumField labelAr="البلوك / 12 شهر متتالي" labelEn="12 Calendar Months" field="cumBlock12MonthsHours" unit="hrs" min={1} />
            <NumField labelAr="أقل أيام راحة / 7 أيام" labelEn="Min Days Off (7d)" field="minDaysOffIn7Days" unit="days" min={0} />
            <NumField labelAr="أقصى فترة للـ Recovery Rest" labelEn="Recovery Rest Max" field="recoveryRestMaxHours" unit="hrs" min={24} />
          </div>
        </div>
      </div>

      {/* Group 4: Standby, Split Duty & Planned Extension */}
      <div
        className="rounded-xl border p-3 space-y-2.5"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold" style={{ color: "var(--text-primary)" }}>
            4. {lbl("الاحتياط (Standby)، العمل المتقطع (Split Duty) والتمديدات (OM-A)", "Standby, Split Duty & Extensions (OM-A)")}
          </div>
          <span className="text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>
            {cfg.standard === "CUSTOM"
              ? lbl("قابل للتعديل الكامل", "Fully Editable")
              : lbl(`مضبوط وفق ${cfg.standard}`, `Locked to ${cfg.standard}`)}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          <NumField
            labelAr="عتبة Airport Standby"
            labelEn="Airport SBY Threshold"
            field="airportStandbyThresholdMin"
            unit="min"
            min={0}
            step="15"
            hint={lbl("الافتراضي 240 د (4س)", "Default 240m (4h)")}
          />
          <NumField
            labelAr="عتبة Home Standby"
            labelEn="Home SBY Threshold"
            field="homeStandbyThresholdMin"
            unit="min"
            min={0}
            step="15"
            hint={lbl("الافتراضي 360 د (6س)", "Default 360m (6h)")}
          />
          <NumField
            labelAr="نسبة خصم Home Standby"
            labelEn="Home SBY Reduction %"
            field="homeStandbyReductionPct"
            unit="%"
            min={0}
            step="5"
            hint={lbl("50% من التجاوز", "50% of excess")}
          />
          <NumField
            labelAr="أقل توقف Split Duty"
            labelEn="Split Min Break"
            field="splitDutyMinBreakMin"
            unit="min"
            min={60}
            step="15"
            hint={lbl("الافتراضي 180 د (3س)", "Default 180m (3h)")}
          />
          <NumField
            labelAr="عتبة السكن الإلزامي"
            labelEn="Accommodation Req."
            field="splitDutyAccommThresholdMin"
            unit="min"
            min={60}
            step="30"
            hint={lbl("الافتراضي 360 د (6س)", "Default 360m (6h)")}
          />
          <NumField
            labelAr="نسبة تمديد Split Duty"
            labelEn="Split Credit %"
            field="splitDutyCreditPct"
            unit="%"
            min={0}
            step="5"
            hint={lbl("50% من التوقف المؤهل", "50% creditable break")}
          />
          <NumField
            labelAr="أقصى تمديد Split Duty"
            labelEn="Split Max Ext"
            field="splitDutyMaxExtensionMin"
            unit="min"
            min={0}
            step="15"
            hint={lbl("الافتراضي 120 د (2س)", "Default 120m (2h)")}
          />
          <NumField
            labelAr="أقصى تمديد مخطط"
            labelEn="Max Planned Ext"
            field="plannedExtensionMaxMin"
            unit="min"
            min={0}
            step="15"
            hint={lbl("الافتراضي 60 د (1س)", "Default 60m (1h)")}
          />
          <NumField
            labelAr="السقف الأقصى المطلق FDP"
            labelEn="Absolute Max FDP"
            field="absoluteMaxFdpHours"
            unit="hrs"
            min={8}
            step="0.5"
            hint={lbl("الافتراضي 16س (960 د)", "Default 16h (960m)")}
          />
        </div>
      </div>
    </div>
  );
}

export default FtlSettingsTab;
