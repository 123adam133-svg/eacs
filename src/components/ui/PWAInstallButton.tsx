import React, { useState } from "react";
import { Download, Smartphone, X } from "lucide-react";
import { usePWAInstall } from "../../hooks/usePWAInstall";
import { toDisplayImageUrl } from "../../api";

interface PWAInstallButtonProps {
  settings?: any;
  variant?: "header" | "menu";
  label?: string;
  onAction?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  settings,
  variant = "header",
  label,
  onAction,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const logoUrl = toDisplayImageUrl(settings?.logo);
  const operatorCode = (settings?.operatorCode || "").toUpperCase().trim();
  const companyTitle = settings?.companyName || settings?.companyNameAr || "Flight Operations";
  const appDisplayName = operatorCode ? `${companyTitle} (${operatorCode})` : companyTitle;

  if (isInstallable) {
    if (variant === "menu") {
      return (
        <button
          type="button"
          onClick={async () => {
            await install();
            onAction?.();
          }}
          className="w-full flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold transition text-start hover:bg-black/5 dark:hover:bg-white/5"
          style={{ color: "var(--text-primary)" }}
          title={`Install ${appDisplayName}`}
        >
          {logoUrl ? (
            <img src={logoUrl} alt="logo" className="w-4 h-4 object-contain rounded-sm shrink-0" />
          ) : (
            <Download className="w-4 h-4 text-sky-500 shrink-0" />
          )}
          <span className="truncate flex-1">
            {label || (operatorCode ? `Install ${operatorCode}` : "Install App")}
          </span>
        </button>
      );
    }

    return (
      <button
        onClick={install}
        className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:opacity-90 shrink-0"
        style={{ background: "var(--brand-gradient)" }}
        title={`Install ${appDisplayName}`}
      >
        {logoUrl ? (
          <img src={logoUrl} alt="logo" className="w-4 h-4 object-contain rounded-sm bg-white/20 p-0.5" />
        ) : (
          <Download className="w-3.5 h-3.5" />
        )}
        <span className="hidden sm:inline">
          {operatorCode ? `Install ${operatorCode}` : "Install"}
        </span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        {variant === "menu" ? (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="w-full flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold transition text-start hover:bg-black/5 dark:hover:bg-white/5"
            style={{ color: "var(--text-primary)" }}
          >
            {logoUrl ? (
              <img src={logoUrl} alt="logo" className="w-4 h-4 object-contain shrink-0" />
            ) : (
              <Smartphone className="w-4 h-4 text-sky-500 shrink-0" />
            )}
            <span className="truncate flex-1">{label || "iOS App"}</span>
          </button>
        ) : (
          <button
            onClick={() => setShowIOSGuide(true)}
            className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition shrink-0"
            style={{
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
              backgroundColor: "var(--bg-app)",
            }}
          >
            {logoUrl ? (
              <img src={logoUrl} alt="logo" className="w-4 h-4 object-contain" />
            ) : (
              <Smartphone className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">iOS App</span>
          </button>
        )}

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[980] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl p-6 shadow-2xl border text-center"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  {logoUrl ? (
                    <img src={logoUrl} alt="Logo" className="w-6 h-6 object-contain" />
                  ) : null}
                  <h3 className="text-sm font-bold">Install {appDisplayName}</h3>
                </div>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p
                className="text-xs leading-relaxed text-start"
                style={{ color: "var(--text-muted)" }}
              >
                1. Tap the <strong>Share</strong> button in Safari toolbar.<br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.<br />
                3. The app icon will match your official system logo.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-lg py-2 text-xs font-bold text-white"
                style={{ background: "var(--brand-gradient)" }}
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export default PWAInstallButton;
