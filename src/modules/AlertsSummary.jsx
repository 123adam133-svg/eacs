/* ═══════════════════════════════════════════════════════════
 * ALERTS SUMMARY — Dashboard widget
 * v3.2 — Fixed: window.alert + renamed param to alertItem
 * ═══════════════════════════════════════════════════════════ */
import { showToast, confirmAction } from "../utils/dialog";
import React, { useMemo, useState, useEffect } from "react";
import {
  Bell,
  AlertTriangle,
  CheckCircle2,
  X,
  EyeOff,
  Trash2,
} from "lucide-react";
import { useT, useAuth, useBiText, useLangMode } from "../contexts";
import {
  computeAlerts,
  readLocallyDismissedAlerts,
  writeLocallyDismissedAlerts,
  dismissAlertsLocally,
  ALERTS_DISMISSED_EVENT,
} from "../utils/alerts";
import { fmtDate } from "../utils/helpers";
import { can as checkPerm } from "../config/permissions";
import { alertsAPI } from "../api";

export function AlertsSummary({ crew, users, fleet }) {
  const t = useT();
  const lbl = useBiText();
  const langMode = useLangMode();
  const { user } = useAuth();
  const [dismissedKeys, setDismissedKeys] = useState(() => readLocallyDismissedAlerts());
  const [loading, setLoading] = useState(true);

  /* ⭐ الصلاحيات */
  const canSeeCrewDocs = checkPerm(user, "crew.docs");
  const canSeeFleetDocs = checkPerm(user, "fleet.docs");
  const canViewAlerts =
    checkPerm(user, "alerts.view") || canSeeCrewDocs || canSeeFleetDocs;
  const canDismiss = checkPerm(user, "alerts.dismiss");

  useEffect(() => {
    const syncDismissed = () => {
      setDismissedKeys(readLocallyDismissedAlerts());
    };
    window.addEventListener(ALERTS_DISMISSED_EVENT, syncDismissed);
    return () => window.removeEventListener(ALERTS_DISMISSED_EVENT, syncDismissed);
  }, []);

  /* ⭐ تحميل المتجاهَل مع دمج التخزين المحلي */
  useEffect(() => {
    async function load() {
      try {
        const list = await alertsAPI.listDismissed().catch(() => []);
        const serverKeys = (list || []).map((d) => d?.alertKey).filter(Boolean).map(String);
        const merged = writeLocallyDismissedAlerts([
          ...readLocallyDismissedAlerts(),
          ...serverKeys,
        ]);
        setDismissedKeys(merged);
      } catch (e) {
        console.warn("Failed to load dismissed alerts:", e.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  /* ⭐ حساب التنبيهات */
  const allAlerts = useMemo(
    () => computeAlerts(crew, users, fleet),
    [crew, users, fleet]
  );

  /* ⭐ فلترة حسب الصلاحيات */
  const permittedAlerts = useMemo(() => {
    return allAlerts.filter((a) => {
      if ((a.source === "crew" || a.source === "user") && !canSeeCrewDocs)
        return false;
      if (a.source === "aircraft" && !canSeeFleetDocs) return false;
      return true;
    });
  }, [allAlerts, canSeeCrewDocs, canSeeFleetDocs]);

  /* ⭐ النشطة فقط */
  const activeAlerts = permittedAlerts.filter(
    (a) => !dismissedKeys.includes(a.key)
  );

  const handleDismiss = async (alertItem) => {
    if (!alertItem?.key) {
      showToast(
        lbl(
          "⚠️ لا يمكن تجاهل هذا التنبيه (مفتاح مفقود)",
          "⚠️ Cannot dismiss this alert (missing key)"
        ),
        "warning"
      );
      return;
    }
    const next = dismissAlertsLocally(alertItem.key);
    setDismissedKeys(next);
    if (canDismiss) {
      alertsAPI.dismiss(alertItem.key, user?.id, user?.fullName, "").catch(() => {});
    }
  };

  const handleClearAllAlerts = async () => {
    const keys = activeAlerts.map((a) => a.key).filter(Boolean);
    if (keys.length === 0) return;
    if (
      !(await confirmAction(
        lbl(
          `مسح وتجاهل جميع تنبيهات الوثائق (${keys.length})؟`,
          `Clear and dismiss all document alerts (${keys.length})?`
        )
      ))
    ) {
      return;
    }
    const next = dismissAlertsLocally(keys);
    setDismissedKeys(next);
    if (canDismiss) {
      keys.forEach((k) => {
        alertsAPI.dismiss(k, user?.id, user?.fullName, "").catch(() => {});
      });
    }
  };

  /* ⭐ لا صلاحية */
  if (!canViewAlerts) {
    return (
      <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 flex items-center gap-3" dir={langMode === "en" ? "ltr" : "rtl"}>
        <EyeOff className="w-8 h-8 text-slate-400 flex-shrink-0" />
        <div>
          <div className="font-bold text-slate-600 dark:text-slate-400 text-sm">
            {t.alerts || lbl("التنبيهات", "Alerts")}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-500">
            {lbl("ليس لديك صلاحية عرض التنبيهات", "You do not have permission to view alerts")}
          </div>
        </div>
      </div>
    );
  }

  /* ⭐ لا تنبيهات */
  if (activeAlerts.length === 0) {
    return (
      <div className="bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 rounded-xl p-4 flex items-center gap-3" dir={langMode === "en" ? "ltr" : "rtl"}>
        <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
        <div>
          <div className="font-bold text-emerald-800 dark:text-emerald-200">
            {t.noAlerts || lbl("لا توجد تنبيهات. كل شيء سليم!", "No alerts. Everything is clear!")}
          </div>
          <div className="text-xs text-emerald-700 dark:text-emerald-400">
            {t.allDocumentsValid || lbl("كل المستندات صالحة", "All documents are valid")}
          </div>
        </div>
      </div>
    );
  }

  const colorFor = (sev) =>
    ({
      expired:
        "bg-rose-50 dark:bg-rose-950 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300",
      critical:
        "bg-orange-50 dark:bg-orange-950 border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-300",
      expiring:
        "bg-amber-50 dark:bg-amber-950 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300",
    }[sev] || "bg-slate-50 border-slate-200 text-slate-700");

  return (
    <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden" dir={langMode === "en" ? "ltr" : "rtl"}>
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
        <h3 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <Bell className="w-4 h-4 text-rose-600" />
          {t.alerts || lbl("التنبيهات", "Alerts")}
          {activeAlerts.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-900 text-rose-700 dark:text-rose-300 text-xs">
              {activeAlerts.length}
            </span>
          )}
        </h3>

        <div className="flex items-center gap-2">
          {activeAlerts.length > 0 && (
            <button
              type="button"
              onClick={handleClearAllAlerts}
              className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> {lbl("مسح الكل", "Clear All")}
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="p-3 grid md:grid-cols-2 gap-2 max-h-72 overflow-auto">
        {activeAlerts.slice(0, 12).map((a, i) => {
          const labelTxt =
            a.label === "Medical"
              ? lbl("الشهادة الطبية", "Medical")
              : a.label === "License"
              ? lbl("الرخصة", "License")
              : a.label === "Passport"
              ? lbl("جواز السفر", "Passport")
              : a.label === "Next Check"
              ? lbl("الفحص القادم", "Next Check")
              : a.label === "C of A"
              ? lbl("شهادة الصلاحية (C of A)", "C of A")
              : a.label === "Insurance"
              ? lbl("التأمين", "Insurance")
              : a.label === "Noise Cert"
              ? lbl("شهادة الضوضاء", "Noise Cert")
              : a.label;
          const sourceTxt =
            a.source === "crew"
              ? lbl("طاقم", "Crew")
              : a.source === "user"
              ? lbl("مستخدم", "User")
              : a.source === "aircraft"
              ? lbl("طائرة", "Aircraft")
              : a.source;
          return (
            <div
              key={a.key || i}
              className={`p-3 rounded-lg border text-xs ${colorFor(a.sev)}`}
            >
              <div className="flex justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-bold truncate">{a.subject}</div>
                  <div className="opacity-80">
                    {labelTxt} · {sourceTxt}
                  </div>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  {a.key && (
                    <button
                      type="button"
                      onClick={() => handleDismiss(a)}
                      className="p-1 rounded hover:bg-white/50 transition cursor-pointer"
                      title={lbl("تجاهل", "Dismiss")}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-1 font-mono text-[10px]">
                {fmtDate(a.expiry)} ·{" "}
                {a.days < 0
                  ? `${Math.abs(a.days)} ${t.daysAgo || lbl("يوم مضى", "days ago")}`
                  : `${a.days} ${t.daysLeft || lbl("يوم متبقٍ", "days left")}`}
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer */}
      {activeAlerts.length > 12 && (
        <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-700 text-center text-xs text-slate-500">
          {t.showing || lbl("عرض", "Showing")} 12 / {activeAlerts.length}
        </div>
      )}
    </div>
  );
}

export default AlertsSummary;
