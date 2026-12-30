import React, { useEffect, useState } from "react";
import { CloudUpload, WifiOff } from "lucide-react";
import { biText, getSystemLangMode } from "../../utils/langMode";
import {
  OFFLINE_OUTBOX_EVENT,
  flushOfflineOutbox,
  getOfflineOutboxCount,
} from "../../utils/offlineSyncService";

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return isOnline;
}

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [pendingCount, setPendingCount] = useState<number>(() => getOfflineOutboxCount());
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const onChange = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      setPendingCount(Array.isArray(detail) ? detail.length : getOfflineOutboxCount());
    };
    window.addEventListener(OFFLINE_OUTBOX_EVENT, onChange);
    return () => window.removeEventListener(OFFLINE_OUTBOX_EVENT, onChange);
  }, []);

  if (isOnline && pendingCount === 0) return null;
  const mode = getSystemLangMode();

  const handleFlush = async () => {
    setSyncing(true);
    try {
      await flushOfflineOutbox({ force: true });
      setPendingCount(getOfflineOutboxCount());
    } finally {
      setSyncing(false);
    }
  };

  if (!isOnline) {
    return (
      <div className="fixed bottom-4 start-4 z-[995] flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-white shadow-lg">
        <WifiOff className="w-3.5 h-3.5 shrink-0" />
        <span>
          {biText(
            mode,
            pendingCount > 0
              ? `أوفلاين — ${pendingCount} تحديث بانتظار المزامنة`
              : "وضع عدم الاتصال — استخدام البيانات المحفوظة",
            pendingCount > 0
              ? `Offline — ${pendingCount} update(s) queued`
              : "Offline Mode — Using cached data"
          )}
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleFlush}
      disabled={syncing}
      className="fixed bottom-4 start-4 z-[995] flex items-center gap-2 rounded-lg bg-sky-600 hover:bg-sky-700 px-3 py-1.5 text-xs font-bold text-white shadow-lg cursor-pointer transition disabled:opacity-70"
    >
      <CloudUpload className="w-3.5 h-3.5 shrink-0" />
      <span>
        {syncing
          ? biText(mode, "جاري المزامنة...", "Syncing...")
          : biText(
              mode,
              `مزامنة ${pendingCount} تحديث إلى Google`,
              `Sync ${pendingCount} update(s) to Google`
            )}
      </span>
    </button>
  );
};

export default OfflineIndicator;
