import React, { useState, useMemo } from "react";
import {
  X,
  Sparkles,
  CheckCircle2,
  Plane,
  Crown,
  Shield,
  Activity,
  Package,
  Globe,
  Compass,
  Zap,
  ArrowRight,
  Eye,
  Building2,
  Hash,
  MapPin,
  Palette,
  LayoutGrid,
} from "lucide-react";
import {
  SYSTEM_IDENTITY_PRESETS,
  getIdentityPresetById,
} from "../config/identityPresets";
import { getGlobalTheme } from "../config/constants";
import { applyScheduleDesign } from "../utils/scheduleDesigns";
import { showToast } from "../utils/dialog";
import { settingsAPI } from "../api";

export function IdentityPresetsGalleryModal({
  isOpen,
  onClose,
  currentSettings = {},
  onIdentityApplied,
  lang = "ar",
  editable = true,
}) {
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [activePresetId, setActivePresetId] = useState(() => {
    // Determine which preset matches current settings best
    const curCode = currentSettings?.operatorCode;
    const curTheme = currentSettings?.globalTheme || currentSettings?.portalTheme;
    const match = SYSTEM_IDENTITY_PRESETS.find(
      (p) => p.operatorCode === curCode || (curTheme && p.themeId === curTheme)
    );
    return match ? match.id : "royal_executive";
  });
  const [applying, setApplying] = useState(false);

  const isRtl = lang === "ar" || !lang || lang === "system";
  const lbl = (ar, en) => (isRtl ? ar : en);

  const categories = [
    { id: "all", ar: "جميع الهويات (10)", en: "All Identities (10)" },
    { id: "vip", ar: "طيران خاص و VIP", en: "VIP & Private Jets" },
    { id: "commercial", ar: "خطوط تجارية وناقل وطني", en: "Commercial Airlines" },
    { id: "cargo", ar: "شحن جوي ولوجستيات", en: "Cargo & Logistics" },
    { id: "diplomatic", ar: "حكومي ودبلوماسي", en: "Diplomatic & State" },
    { id: "medevac", ar: "إسعاف جوي وطوارئ", en: "Medevac & Rescue" },
    { id: "energy", ar: "طيران نفط وطاقة", en: "Offshore & Energy" },
  ];

  const filteredPresets = useMemo(() => {
    if (selectedCategory === "all") return SYSTEM_IDENTITY_PRESETS;
    return SYSTEM_IDENTITY_PRESETS.filter((p) => p.category === selectedCategory);
  }, [selectedCategory]);

  const selectedPreset = useMemo(
    () => getIdentityPresetById(activePresetId),
    [activePresetId]
  );

  const handleApplyPreset = async (preset) => {
    if (!editable || applying) return;
    setApplying(true);
    try {
      const svgDataUrl = `data:image/svg+xml;utf8,${encodeURIComponent(preset.logoSvg)}`;

      const updated = {
        ...currentSettings,
        companyName: preset.companyName,
        companyNameAr: preset.companyNameAr,
        operatorCode: preset.operatorCode,
        country: preset.country,
        globalTheme: preset.themeId,
        portalTheme: preset.themeId,
        scheduleDesign: preset.scheduleDesign,
        logo: svgDataUrl,
      };

      // 1. Instant theme application
      const themeObj = getGlobalTheme(preset.themeId);
      if (themeObj && typeof document !== "undefined") {
        const isDark = document.documentElement.classList.contains("dark");
        const vars =
          isDark && Object.keys(themeObj.darkVars || {}).length > 0
            ? { ...themeObj.vars, ...themeObj.darkVars }
            : themeObj.vars;

        Object.entries(vars).forEach(([key, value]) => {
          document.documentElement.style.setProperty(key, value);
        });
        document.documentElement.setAttribute("data-theme", preset.themeId);
      }

      // 2. Schedule Design
      applyScheduleDesign(preset.scheduleDesign, { persist: true });

      // 3. LocalStorage persistence
      try {
        localStorage.setItem("aeroops.activeTheme", preset.themeId);
        const cache = JSON.parse(localStorage.getItem("aeroops.settingsCache") || "{}");
        cache.companyName = preset.companyName;
        cache.companyNameAr = preset.companyNameAr;
        cache.operatorCode = preset.operatorCode;
        cache.country = preset.country;
        cache.globalTheme = preset.themeId;
        cache.portalTheme = preset.themeId;
        cache.scheduleDesign = preset.scheduleDesign;
        cache.logo = svgDataUrl;
        localStorage.setItem("aeroops.settingsCache", JSON.stringify(cache));
      } catch {}

      // 4. Broadcast events
      window.dispatchEvent(new Event("aeroops:prefsChanged"));
      window.dispatchEvent(new CustomEvent("aeroops:settingsChanged", { detail: updated }));

      // 5. Backend save
      await settingsAPI.save(updated);
      onIdentityApplied?.(updated);

      showToast(
        lbl(
          `✨ تم بنجاح تطبيق هوية (${preset.nameAr}) على كامل المنظومة!`,
          `✨ Successfully applied (${preset.nameEn}) identity across AeroOps!`
        ),
        "success"
      );
      onClose();
    } catch (err) {
      showToast("⚠️ تم تطبيق الهوية محلياً: " + err.message, "warning");
    } finally {
      setApplying(false);
    }
  };

  const handlePreviewOnly = (preset) => {
    setActivePresetId(preset.id);
    const themeObj = getGlobalTheme(preset.themeId);
    if (themeObj && typeof document !== "undefined") {
      const isDark = document.documentElement.classList.contains("dark");
      const vars =
        isDark && Object.keys(themeObj.darkVars || {}).length > 0
          ? { ...themeObj.vars, ...themeObj.darkVars }
          : themeObj.vars;

      Object.entries(vars).forEach(([key, value]) => {
        document.documentElement.style.setProperty(key, value);
      });
      document.documentElement.setAttribute("data-theme", preset.themeId);
    }
    showToast(
      lbl(
        `معاينة سريعة لألوان هوية: ${preset.nameAr}`,
        `Quick preview of colors: ${preset.nameEn}`
      ),
      "info"
    );
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-md animate-fade-in">
      <div
        className="w-full max-w-6xl max-h-[92vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
          color: "var(--text-primary)",
        }}
        dir={isRtl ? "rtl" : "ltr"}
      >
        {/* Header Bar */}
        <div
          className="p-3 sm:p-4 border-b flex items-center justify-between gap-3 shrink-0"
          style={{
            background: "var(--brand-gradient)",
            color: "#ffffff",
          }}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white shadow-sm shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold flex items-center gap-2 leading-tight">
                <span>{lbl("معرض هويات المنظومة المتكاملة", "Aviation System Brand Identities Gallery")}</span>
                <span className="text-[11px] font-semibold bg-white/20 px-2 py-0.5 rounded-full">
                  {SYSTEM_IDENTITY_PRESETS.length} {lbl("هويات جاهزة", "Presets")}
                </span>
              </h3>
              <p className="text-xs text-white/80 leading-none mt-0.5">
                {lbl(
                  "اختر هوية متكاملة (الاسم، رمز المشغل، الدولة، الثيم اللوني، الشعار وتصميم الجدول) وطبّقها بنقرة واحدة",
                  "Select a complete aviation identity (Brand, ICAO code, Theme, Logo & Board Layout) and apply it instantly"
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
            title={lbl("إغلاق", "Close")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Category Strip */}
        <div
          className="px-3 sm:px-4 py-2 border-b flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0"
          style={{
            backgroundColor: "var(--bg-app)",
            borderColor: "var(--border-default)",
          }}
        >
          {categories.map((cat) => {
            const isSel = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer shrink-0 ${
                  isSel ? "text-white shadow-sm" : "hover:opacity-85"
                }`}
                style={
                  isSel
                    ? { background: "var(--brand-gradient)" }
                    : {
                        backgroundColor: "var(--bg-card)",
                        color: "var(--text-muted)",
                        border: "1px solid var(--border-default)",
                      }
                }
              >
                {lbl(cat.ar, cat.en)}
              </button>
            );
          })}
        </div>

        {/* Modal Main Body (Presets Grid + Live Detail Inspector) */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left / Main Column (8 Cols): Presets Grid */}
          <div
            className="lg:col-span-8 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-3"
            style={{ backgroundColor: "var(--bg-app)" }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredPresets.map((preset) => {
                const isSelected = activePresetId === preset.id;
                const isCurrentlyActive =
                  currentSettings?.operatorCode === preset.operatorCode ||
                  (currentSettings?.globalTheme && currentSettings.globalTheme === preset.themeId);

                return (
                  <div
                    key={preset.id}
                    onClick={() => setActivePresetId(preset.id)}
                    className={`rounded-2xl border-2 transition overflow-hidden cursor-pointer flex flex-col justify-between group ${
                      isSelected
                        ? "shadow-md ring-2"
                        : "hover:border-opacity-100 hover:shadow-sm"
                    }`}
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: isSelected
                        ? preset.primaryColor
                        : "var(--border-default)",
                      ringColor: isSelected ? `${preset.primaryColor}55` : "transparent",
                    }}
                  >
                    {/* Top Accent Gradient Bar */}
                    <div
                      className="h-2.5 w-full shrink-0"
                      style={{ background: preset.gradient }}
                    />

                    {/* Card Content */}
                    <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                      {/* Logo + Header Badge */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="w-11 h-11 rounded-xl p-1 flex items-center justify-center shrink-0 border shadow-xs"
                            style={{
                              backgroundColor: "#0b1120",
                              borderColor: preset.primaryColor,
                            }}
                            dangerouslySetInnerHTML={{ __html: preset.logoSvg }}
                          />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span
                                className="font-mono font-bold text-xs px-1.5 py-0.5 rounded text-white"
                                style={{ backgroundColor: preset.primaryColor }}
                              >
                                {preset.operatorCode}
                              </span>
                              <span
                                className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                                style={{
                                  backgroundColor: `${preset.primaryColor}22`,
                                  color: preset.primaryColor,
                                }}
                              >
                                {preset.badge}
                              </span>
                            </div>
                            <h4 className="font-bold text-xs sm:text-sm leading-snug mt-1">
                              {lbl(preset.nameAr, preset.nameEn)}
                            </h4>
                          </div>
                        </div>

                        {isCurrentlyActive && (
                          <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/15 px-2 py-0.5 rounded-full flex items-center gap-1 shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            {lbl("مطبقة", "Current")}
                          </span>
                        )}
                      </div>

                      {/* Brief Specs */}
                      <div
                        className="p-2 rounded-xl text-[11px] space-y-1 border"
                        style={{
                          backgroundColor: "var(--bg-app)",
                          borderColor: "var(--border-default)",
                        }}
                      >
                        <div className="flex items-center justify-between text-[10.5px]">
                          <span className="text-muted-foreground">{lbl("اسم المشغل:", "Company:")}</span>
                          <span className="font-bold font-mono truncate max-w-[170px]">
                            {lbl(preset.companyNameAr, preset.companyName)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10.5px]">
                          <span className="text-muted-foreground">{lbl("المقر / المطار:", "Hub Base:")}</span>
                          <span className="font-semibold text-muted-foreground truncate max-w-[170px]">
                            {preset.baseAirport}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10.5px]">
                          <span className="text-muted-foreground">{lbl("طبيعة العمليات:", "AOC Scope:")}</span>
                          <span className="font-semibold" style={{ color: preset.primaryColor }}>
                            {lbl(preset.tagAr, preset.tagEn)}
                          </span>
                        </div>
                      </div>

                      {/* Card Action Buttons */}
                      <div className="pt-1 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handlePreviewOnly(preset);
                          }}
                          className="px-2 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 hover:bg-slate-500/10 transition cursor-pointer"
                          style={{
                            borderColor: "var(--border-default)",
                            color: "var(--text-muted)",
                          }}
                        >
                          <Eye className="w-3 h-3" />
                          <span>{lbl("معاينة الألوان", "Preview")}</span>
                        </button>

                        <button
                          type="button"
                          disabled={applying || !editable}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleApplyPreset(preset);
                          }}
                          className="px-3 py-1 rounded-lg text-white text-[11px] font-bold flex items-center gap-1 transition shadow-xs hover:opacity-95 cursor-pointer disabled:opacity-50"
                          style={{
                            background: preset.gradient,
                          }}
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>{lbl("تطبيق الهوية", "Apply")}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column (4 Cols): Detailed Inspector of Selected Preset */}
          <div
            className="lg:col-span-4 min-h-0 overflow-y-auto p-4 border-t lg:border-t-0 lg:border-r space-y-3.5 flex flex-col justify-between"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
            }}
          >
            <div className="space-y-3.5">
              <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {lbl("تفاصيل ومواصفات الهوية", "Identity Specifications")}
                </span>
                <span
                  className="text-xs font-bold px-2 py-0.5 rounded-full text-white"
                  style={{ backgroundColor: selectedPreset.primaryColor }}
                >
                  {selectedPreset.operatorCode}
                </span>
              </div>

              {/* Large Logo Showcase */}
              <div
                className="w-full p-4 rounded-2xl flex flex-col items-center justify-center border text-center relative overflow-hidden"
                style={{
                  background: `linear-gradient(180deg, ${selectedPreset.primaryColor}15 0%, var(--bg-app) 100%)`,
                  borderColor: `${selectedPreset.primaryColor}40`,
                }}
              >
                <div
                  className="w-20 h-20 rounded-2xl p-2 border-2 shadow-lg mb-2"
                  style={{
                    backgroundColor: "#0a1322",
                    borderColor: selectedPreset.primaryColor,
                  }}
                  dangerouslySetInnerHTML={{ __html: selectedPreset.logoSvg }}
                />
                <h4 className="font-extrabold text-sm sm:text-base leading-tight">
                  {lbl(selectedPreset.nameAr, selectedPreset.nameEn)}
                </h4>
                <p className="text-xs font-mono font-bold mt-1" style={{ color: selectedPreset.primaryColor }}>
                  {selectedPreset.callsign} · {selectedPreset.operatorCode}
                </p>
              </div>

              {/* Identity Narrative Description */}
              <div
                className="p-3 rounded-xl text-xs leading-relaxed border"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                }}
              >
                <p>{lbl(selectedPreset.descriptionAr, selectedPreset.descriptionEn)}</p>
              </div>

              {/* Attributes Grid */}
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-500/5">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-sky-500" />
                    {lbl("الاسم بالعربية:", "Arabic Name:")}
                  </span>
                  <span className="font-bold">{selectedPreset.companyNameAr}</span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-500/5">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-indigo-500" />
                    {lbl("الاسم بالإنجليزية:", "English Name:")}
                  </span>
                  <span className="font-bold font-mono">{selectedPreset.companyName}</span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-500/5">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                    {lbl("الدولة والمقر:", "Country & Base:")}
                  </span>
                  <span className="font-semibold text-[11px]">{selectedPreset.country}</span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-500/5">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-amber-500" />
                    {lbl("الثيم والألوان المعتمدة:", "Color Theme:")}
                  </span>
                  <span className="font-bold" style={{ color: selectedPreset.primaryColor }}>
                    {selectedPreset.themeId}
                  </span>
                </div>

                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-500/5">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <LayoutGrid className="w-3.5 h-3.5 text-violet-500" />
                    {lbl("تصميم جدول الرحلات:", "Board Design:")}
                  </span>
                  <span className="font-mono font-bold text-[11px]">
                    {selectedPreset.scheduleDesign}
                  </span>
                </div>

                <div className="p-2 rounded-lg bg-slate-500/5 space-y-1">
                  <span className="text-muted-foreground flex items-center gap-1.5 font-bold">
                    <Plane className="w-3.5 h-3.5 text-cyan-500" />
                    {lbl("الأسطول الموصى به للهوية:", "Recommended Fleet:")}
                  </span>
                  <p className="text-[11px] text-muted-foreground font-mono leading-tight">
                    {selectedPreset.recommendedFleet}
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom Primary Action: Apply Selected Identity */}
            <div className="pt-3 border-t space-y-2" style={{ borderColor: "var(--border-default)" }}>
              <button
                type="button"
                disabled={applying || !editable}
                onClick={() => handleApplyPreset(selectedPreset)}
                className="w-full py-2.5 px-3 rounded-xl text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg hover:opacity-95 transition cursor-pointer active:scale-98 disabled:opacity-50"
                style={{
                  background: selectedPreset.gradient,
                  boxShadow: `0 8px 20px ${selectedPreset.primaryColor}40`,
                }}
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {applying
                    ? lbl("جاري تطبيق الهوية وتحديث المنظومة...", "Applying Identity...")
                    : lbl(
                        `تطبيق هوية (${selectedPreset.nameAr}) الآن`,
                        `Apply (${selectedPreset.nameEn}) Identity Now`
                      )}
                </span>
              </button>

              <p className="text-[10px] text-center text-muted-foreground leading-tight">
                {lbl(
                  "سيتم تعميم الهوية فورياً على اسم النظام، الشعار، الرموز، الثيم اللوني، وجدول الرحلات وبوابة الطاقم.",
                  "Instantly applies brand name, operator code, theme colors, logo, and schedule layout."
                )}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
