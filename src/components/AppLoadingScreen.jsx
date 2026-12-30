/* ═══════════════════════════════════════════════════════════
 * APP LOADING & CONNECTION RETRY SCREEN
 * Simple minimal centered spinner with system logo only
 * ═══════════════════════════════════════════════════════════ */
import React from "react";
import { RefreshCw, WifiOff, Plane } from "lucide-react";
import { toDisplayImageUrl } from "../api";
import { biText } from "../utils/langMode";

export function AppLoadingScreen({
  loading = true,
  error = "",
  settings = null,
  langMode = "ar",
  hasCachedData = false,
  onRetry,
  onContinueOffline,
}) {
  const isRtl = langMode !== "en";
  const lbl = (ar, en) => biText(langMode, ar, en);

  const cachedSettings = (() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem("aeroops.settingsCache");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  const rawLogo = settings?.logo || cachedSettings?.logo;
  const logoUrl = toDisplayImageUrl(rawLogo) || "/api/app-logo.png";
  const companyNameEn =
    settings?.companyName || cachedSettings?.companyName || "Flight Operations";

  const hasError = Boolean(error);

  if (!hasError) {
    return (
      <div
        dir={isRtl ? "rtl" : "ltr"}
        className="min-h-[100dvh] w-full flex items-center justify-center p-4 transition-colors duration-300"
        style={{ backgroundColor: "var(--bg-app)" }}
        aria-busy={loading}
        aria-label={lbl("جاري التحميل...", "Loading...")}
      >
        <div className="relative flex items-center justify-center">
          <div
            className="w-28 h-28 rounded-full border-[3px] animate-spin"
            style={{
              borderColor: "var(--border-default)",
              borderTopColor: "var(--brand-primary)",
              borderInlineEndColor: "var(--brand-accent)",
            }}
          />
          <div
            className="absolute w-20 h-20 rounded-full flex items-center justify-center overflow-hidden bg-white shadow-sm border"
            style={{ borderColor: "var(--border-default)" }}
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={companyNameEn}
                className="w-full h-full object-contain p-2"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            ) : (
              <Plane
                className="w-8 h-8"
                style={{ color: "var(--brand-primary)" }}
              />
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="min-h-[100dvh] w-full flex items-center justify-center p-4 sm:p-6 transition-colors duration-300"
      style={{ backgroundColor: "var(--bg-app)" }}
    >
      <div
        className="w-full max-w-sm rounded-3xl overflow-hidden shadow-xl border p-7 flex flex-col items-center text-center fade-in"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="relative mb-5 flex items-center justify-center">
          <div className="w-24 h-24 rounded-full border-[3px] border-rose-500/40 bg-rose-500/5 flex items-center justify-center" />
          <div
            className="absolute w-18 h-18 rounded-full flex items-center justify-center overflow-hidden bg-white shadow-sm border"
            style={{ borderColor: "var(--border-default)" }}
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={companyNameEn}
                className="w-full h-full object-contain p-2"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            ) : (
              <Plane
                className="w-8 h-8"
                style={{ color: "var(--brand-primary)" }}
              />
            )}
          </div>
          <div className="absolute -bottom-1 -end-1 w-7 h-7 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-md border-2 border-white dark:border-slate-900">
            <WifiOff className="w-3.5 h-3.5" />
          </div>
        </div>

        <div className="w-full space-y-3.5">
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/35 text-rose-600 dark:text-rose-400 flex items-center justify-center gap-2.5 text-sm font-bold leading-relaxed">
            <WifiOff className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>

          <button
            type="button"
            onClick={onRetry}
            className="w-full min-h-[46px] py-3 px-4 rounded-xl font-bold text-sm text-white flex items-center justify-center gap-2 transition hover:opacity-95 active:scale-[0.99] shadow-md cursor-pointer"
            style={{ background: "var(--brand-gradient)" }}
          >
            <RefreshCw className="w-4 h-4" />
            <span>{lbl("إعادة المحاولة", "Retry Connection")}</span>
          </button>

          {hasCachedData && typeof onContinueOffline === "function" && (
            <button
              type="button"
              onClick={onContinueOffline}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-bold border transition hover:opacity-85 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-muted)",
              }}
            >
              {lbl(
                "المتابعة بالبيانات المحفوظة محلياً",
                "Continue with Cached Data"
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default AppLoadingScreen;
