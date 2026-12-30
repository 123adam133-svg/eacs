/* ═══════════════════════════════════════════════════════════
 * GOOGLE ACCOUNT STORAGE & OFFLINE SYNC PANEL
 * Shows real Google Drive quota (used / remaining / total) when
 * Apps Script `getStorageQuota` or OAuth token is enabled, plus
 * live local cache size, tracked Drive attachments, and one-click
 * offline outbox sync. Never shows fabricated/mock numbers.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useCallback } from "react";
import {
  HardDrive,
  Cloud,
  RefreshCw,
  Copy,
  Check,
  CloudUpload,
  Wifi,
  WifiOff,
  ChevronDown,
  ChevronUp,
  Database,
} from "lucide-react";
import { readSheetCache } from "../api";
import {
  OFFLINE_OUTBOX_EVENT,
  flushOfflineOutbox,
  getLocalCacheStorageBytes,
  getOfflineOutboxCount,
  isNavigatorOnline,
} from "../utils/offlineSyncService";
import { showToast } from "../utils/dialog";
import { biText } from "../utils/langMode";

const APPS_SCRIPT_QUOTA_SNIPPET = `// Inside doGet(e) in your Google Apps Script:
if (e.parameter.action === "getStorageQuota") {
  var used = DriveApp.getStorageUsed();
  var limit = DriveApp.getStorageLimit();
  var email = "";
  try { email = Session.getActiveUser().getEmail(); } catch (err) {}
  return ContentService
    .createTextOutput(JSON.stringify({
      ok: true,
      data: {
        usedBytes: used,
        limitBytes: limit,
        remainingBytes: Math.max(0, limit - used),
        email: email
      }
    }))
    .setMimeType(ContentService.MimeType.JSON);
}`;

function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let val = n;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i += 1;
  }
  return `${val >= 100 || i === 0 ? val.toFixed(0) : val.toFixed(2)} ${units[i]}`;
}

export function GoogleStoragePanel({ lang = "ar" }) {
  const lbl = useCallback((ar, en) => biText(lang, ar, en), [lang]);
  const [quota, setQuota] = useState(null);
  const [checking, setChecking] = useState(false);
  const [localBytes, setLocalBytes] = useState(() => getLocalCacheStorageBytes());
  const [browserEst, setBrowserEst] = useState({ usage: 0, quota: 0 });
  const [pendingCount, setPendingCount] = useState(() => getOfflineOutboxCount());
  const [syncing, setSyncing] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [copied, setCopied] = useState(false);
  const [online, setOnline] = useState(() => isNavigatorOnline());
  const [trackedDrive, setTrackedDrive] = useState({ count: 0, bytes: 0 });

  const refreshLocalMetrics = useCallback(async () => {
    setLocalBytes(getLocalCacheStorageBytes());
    setPendingCount(getOfflineOutboxCount());
    setOnline(isNavigatorOnline());

    // Sum real tracked Drive files across cached modules
    let fileCount = 0;
    let totalBytes = 0;
    const addFile = (size) => {
      fileCount += 1;
      const n = Number(size);
      if (Number.isFinite(n) && n > 0) totalBytes += n;
    };

    try {
      const docs = readSheetCache("Documents", []);
      if (Array.isArray(docs)) docs.forEach((d) => (d?.fileId || d?.fileUrl) && addFile(d.size || d.sizeBytes));
      const manuals = readSheetCache("Manuals", []);
      if (Array.isArray(manuals)) manuals.forEach((m) => (m?.fileId || m?.fileUrl) && addFile(m.size || m.sizeBytes));
      const reports = readSheetCache("IncidentReports", []);
      if (Array.isArray(reports)) {
        reports.forEach((r) => {
          (r?.attachments || []).forEach((a) => a?.fileId && addFile(a.sizeBytes || a.size));
        });
      }
      const cms = readSheetCache("ComplianceCMS", null);
      if (cms && Array.isArray(cms.findings)) {
        cms.findings.forEach((f) => {
          (f?.evidence || []).forEach((ev) => ev?.fileId && addFile(ev.sizeBytes));
        });
      }
    } catch {}
    setTrackedDrive({ count: fileCount, bytes: totalBytes });

    if (typeof navigator !== "undefined" && navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        setBrowserEst({
          usage: Number(est?.usage || 0),
          quota: Number(est?.quota || 0),
        });
      } catch {}
    }
  }, []);

  const fetchQuota = useCallback(async (fresh = false) => {
    setChecking(true);
    try {
      const res = await fetch(`/api/google-storage${fresh ? "?fresh=1" : ""}`);
      if (res.ok) {
        const data = await res.json();
        setQuota(data);
      }
    } catch {
      setQuota({ ok: false, connected: false, needsAppsScriptHandler: true });
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    refreshLocalMetrics();
    if (isNavigatorOnline()) {
      fetchQuota(false);
    }
    const onOutbox = (e) => {
      setPendingCount(Array.isArray(e?.detail) ? e.detail.length : getOfflineOutboxCount());
      setLocalBytes(getLocalCacheStorageBytes());
    };
    const onNet = () => {
      setOnline(isNavigatorOnline());
      if (isNavigatorOnline()) fetchQuota(false);
    };
    window.addEventListener(OFFLINE_OUTBOX_EVENT, onOutbox);
    window.addEventListener("online", onNet);
    window.addEventListener("offline", onNet);
    return () => {
      window.removeEventListener(OFFLINE_OUTBOX_EVENT, onOutbox);
      window.removeEventListener("online", onNet);
      window.removeEventListener("offline", onNet);
    };
  }, [fetchQuota, refreshLocalMetrics]);

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const res = await flushOfflineOutbox({ force: true });
      await refreshLocalMetrics();
      if (res.synced > 0) {
        showToast(
          lbl(
            `تمت مزامنة ${res.synced} عملية إلى Google بنجاح`,
            `Synced ${res.synced} queued action(s) to Google`
          ),
          "success"
        );
      } else if (res.remaining > 0) {
        showToast(
          lbl(
            `لا تزال هناك ${res.remaining} عملية بانتظار الاتصال`,
            `${res.remaining} item(s) still pending connection`
          ),
          "warning"
        );
      } else {
        showToast(lbl("كل البيانات متزامنة مع Google", "All data is up to date"), "success");
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_QUOTA_SNIPPET);
      setCopied(true);
      showToast(lbl("تم نسخ الكود بنجاح", "Apps Script snippet copied"), "success");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast(lbl("تعذر النسخ التلقائي", "Copy failed"), "warning");
    }
  };

  const usedPct = quota?.connected && quota?.usedPercent != null ? quota.usedPercent : 0;
  const barColor =
    usedPct >= 90 ? "#ef4444" : usedPct >= 75 ? "#f59e0b" : "var(--brand-primary, #0284c7)";

  return (
    <section
      className="rounded-xl p-3.5 sm:p-4 space-y-3.5"
      style={{
        backgroundColor: "var(--bg-card)",
        border: "1px solid var(--border-default)",
      }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
            style={{ background: "linear-gradient(135deg,#0284c7,#0f766e)" }}
          >
            <HardDrive className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold truncate" style={{ color: "var(--text-primary)" }}>
              {lbl("مساحة حساب Google والمزامنة أوفلاين", "Google Account Storage & Offline Sync")}
            </h3>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "مراقبة المساحة المستخدمة والمتبقية في Google Drive وحالة المزامنة التلقائية.",
                "Live Google Drive used/remaining quota and offline sync queue status."
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 border ${
              online
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
            }`}
          >
            {online ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span>{online ? lbl("متصل", "Online") : lbl("أوفلاين", "Offline")}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              fetchQuota(true);
              refreshLocalMetrics();
            }}
            disabled={checking}
            className="h-8 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-85 disabled:opacity-50"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? "animate-spin" : ""}`} />
            <span>{lbl("تحديث", "Refresh")}</span>
          </button>
        </div>
      </div>

      {/* Live Google Drive Account Quota Bar */}
      {quota?.connected ? (
        <div
          className="rounded-xl p-3.5 space-y-2.5 border"
          style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-bold" style={{ color: "var(--text-primary)" }}>
              <Cloud className="w-4 h-4 text-sky-500" />
              <span>
                {lbl("حساب Google Drive", "Google Drive Account")}
                {quota.email ? ` (${quota.email})` : ""}
              </span>
            </div>
            <span className="font-mono font-bold text-xs" style={{ color: barColor }}>
              {quota.usedPercent != null ? `${quota.usedPercent}%` : "—"}
            </span>
          </div>

          {quota.limitBytes ? (
            <div className="w-full h-3 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-700/70">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${usedPct}%`, backgroundColor: barColor }}
              />
            </div>
          ) : null}

          <div className="grid grid-cols-3 gap-2 pt-1 text-center">
            <div className="rounded-lg p-2 border" style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}>
              <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                {lbl("المستخدمة", "Used")}
              </div>
              <div className="text-xs sm:text-sm font-extrabold font-mono text-sky-600 dark:text-sky-400">
                {formatBytes(quota.usedBytes)}
              </div>
            </div>
            <div className="rounded-lg p-2 border" style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}>
              <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                {lbl("المتبقية", "Remaining")}
              </div>
              <div className="text-xs sm:text-sm font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                {quota.remainingBytes != null ? formatBytes(quota.remainingBytes) : lbl("غير محدود", "Unlimited")}
              </div>
            </div>
            <div className="rounded-lg p-2 border" style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}>
              <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                {lbl("الإجمالي", "Total")}
              </div>
              <div className="text-xs sm:text-sm font-extrabold font-mono" style={{ color: "var(--text-primary)" }}>
                {quota.limitBytes ? formatBytes(quota.limitBytes) : lbl("غير محدود", "Unlimited")}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          className="rounded-xl p-3 border space-y-2"
          style={{
            backgroundColor: "rgba(245, 158, 11, 0.08)",
            borderColor: "rgba(245, 158, 11, 0.35)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-amber-700 dark:text-amber-300">
              {lbl(
                "قراءة مساحة حساب Google الكاملة غير مفعّلة بعد في Google Apps Script",
                "Full Google Account quota is not yet enabled in Apps Script"
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowSetup((v) => !v)}
              className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-800 dark:text-amber-200 flex items-center gap-1 cursor-pointer"
            >
              <span>{lbl("كود التفعيل السريع", "Setup Snippet")}</span>
              {showSetup ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
          <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-muted)" }}>
            {lbl(
              "لإظهار المساحة المستخدمة والمتبقية الحقيقية لحساب Google Drive، أضف المقطع التالي داخل دالة doGet في Apps Script ثم أعد النشر (Deploy).",
              "To display your real Google Drive used & remaining storage, paste this snippet inside doGet in your Apps Script and redeploy."
            )}
          </p>
          {showSetup && (
            <div className="space-y-2">
              <pre
                dir="ltr"
                className="text-[11px] font-mono p-3 rounded-lg overflow-x-auto border bg-slate-950 text-sky-200 border-slate-700"
              >
                {APPS_SCRIPT_QUOTA_SNIPPET}
              </pre>
              <button
                type="button"
                onClick={handleCopySnippet}
                className="h-8 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? lbl("تم النسخ", "Copied") : lbl("نسخ الكود", "Copy Code")}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Real Local & System Sync Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div
          className="rounded-xl p-3 border flex items-center gap-2.5"
          style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
        >
          <Cloud className="w-4.5 h-4.5 text-sky-500 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
              {lbl("ملفات النظام على Drive", "System Files on Drive")}
            </div>
            <div className="text-xs font-extrabold font-mono" style={{ color: "var(--text-primary)" }}>
              {trackedDrive.count} {lbl("ملف", "files")}
              {trackedDrive.bytes > 0 ? ` · ${formatBytes(trackedDrive.bytes)}` : ""}
            </div>
          </div>
        </div>

        <div
          className="rounded-xl p-3 border flex items-center gap-2.5"
          style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
        >
          <Database className="w-4.5 h-4.5 text-indigo-500 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
              {lbl("الكاش المحلي (أوفلاين)", "Offline Cache Used")}
            </div>
            <div className="text-xs font-extrabold font-mono" style={{ color: "var(--text-primary)" }}>
              {formatBytes(browserEst.usage > 0 ? browserEst.usage : localBytes)}
              {browserEst.quota > 0 ? ` / ${formatBytes(browserEst.quota)}` : ""}
            </div>
          </div>
        </div>

        <div
          className="rounded-xl p-3 border flex items-center justify-between gap-2"
          style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
        >
          <div className="min-w-0">
            <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
              {lbl("تحديثات بانتظار المزامنة", "Pending Offline Sync")}
            </div>
            <div
              className={`text-xs font-extrabold font-mono ${
                pendingCount > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {pendingCount} {lbl("عملية", "item(s)")}
            </div>
          </div>
          <button
            type="button"
            onClick={handleSyncNow}
            disabled={syncing || !online}
            className="h-8 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-45 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            <span>{syncing ? lbl("جاري...", "Syncing") : lbl("مزامنة", "Sync")}</span>
          </button>
        </div>
      </div>
    </section>
  );
}

export default GoogleStoragePanel;
