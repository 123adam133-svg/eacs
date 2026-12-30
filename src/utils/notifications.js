/* ═══════════════════════════════════════════════════════════
 * AERO-OPS NOTIFICATION & AUDIO SYSTEM
 * System-wide notification dispatcher for Flights & Crew updates
 * Handles:
 * - In-app toasts with sounds
 * - Web Audio API sound synthesis with volume control
 * - Browser Notification API (push / desktop)
 * - Notification history ledger
 * - Settings synchronization
 * ═══════════════════════════════════════════════════════════ */
import { showToast } from "./dialog";
import { appConfigAPI } from "../api";
import { biText, getSystemLangMode } from "./langMode";
import {
  NOTIFICATION_DEPARTMENTS,
  resolveNotificationDepartment,
  canReceiveDepartmentNotification,
} from "../config/permissions";
import {
  playNotification,
  playSuccess,
  playWarning,
  playError,
  playAlarm,
  setSoundsEnabled,
  setAlertSoundsEnabled,
  setSoundsVolume,
  unlockAudio,
} from "./sounds";

let _activeNotificationUser = null;
export function setActiveNotificationUser(user) {
  _activeNotificationUser = user || null;
}
export function getActiveNotificationUser() {
  return _activeNotificationUser;
}

const STORAGE_KEY_CONFIG = "aeroops.notifications_config";
const STORAGE_KEY_HISTORY = "aeroops.notification_history";

function splitParts(val) {
  if (val && typeof val === "object" && (val.ar !== undefined || val.en !== undefined)) {
    return { ar: String(val.ar || ""), en: String(val.en || "") };
  }
  const s = String(val || "").trim();
  const slashParts = s.split(/\s+\/\s+/);
  if (slashParts.length === 2) {
    const [p1, p2] = slashParts.map((x) => x.trim());
    const hasAr1 = /[\u0600-\u06FF]/.test(p1);
    const hasAr2 = /[\u0600-\u06FF]/.test(p2);
    if (hasAr1 && !hasAr2) return { ar: p1, en: p2 };
    if (hasAr2 && !hasAr1) return { ar: p2, en: p1 };
  }
  return { ar: s, en: s };
}

function resolveText(val, fallbackAr = "", fallbackEn = "") {
  const mode = getSystemLangMode();
  if (val && typeof val === "object" && (val.ar !== undefined || val.en !== undefined)) {
    return biText(mode, val.ar || "", val.en || "");
  }
  if (typeof val === "string" && val.trim()) {
    const { ar, en } = splitParts(val);
    if (ar !== en) return biText(mode, ar, en);
    return val;
  }
  if (fallbackAr || fallbackEn) return biText(mode, fallbackAr, fallbackEn);
  return "";
}

const DEFAULT_DEPARTMENT_TOGGLES = NOTIFICATION_DEPARTMENTS.reduce(
  (acc, dept) => {
    acc[dept.id] = true;
    return acc;
  },
  {}
);

export const DEFAULT_NOTIFICATION_CONFIG = {
  flightUpdates: true,
  crewUpdates: true,
  groundServicesAlerts: true,
  systemSounds: true,
  alertSounds: true,
  browserPush: false,
  volume: 0.7,
  departments: { ...DEFAULT_DEPARTMENT_TOGGLES },
};

function mergeNotificationConfig(base, patch = {}) {
  const safeBase = base || DEFAULT_NOTIFICATION_CONFIG;
  const safePatch = patch && typeof patch === "object" ? patch : {};
  const departments = {
    ...DEFAULT_DEPARTMENT_TOGGLES,
    ...(safeBase.departments || {}),
    ...(safePatch.departments || {}),
  };
  if ("flightUpdates" in safePatch && !("departments" in safePatch && "schedule" in (safePatch.departments || {}))) {
    departments.schedule = safePatch.flightUpdates !== false;
  }
  if ("crewUpdates" in safePatch && !("departments" in safePatch && "crew_roster" in (safePatch.departments || {}))) {
    departments.crew_roster = safePatch.crewUpdates !== false;
  }
  if ("groundServicesAlerts" in safePatch && !("departments" in safePatch && "ground_services" in (safePatch.departments || {}))) {
    departments.ground_services = safePatch.groundServicesAlerts !== false;
  }
  const merged = {
    ...DEFAULT_NOTIFICATION_CONFIG,
    ...safeBase,
    ...safePatch,
    departments,
  };
  if ("departments" in safePatch) {
    if ("schedule" in (safePatch.departments || {})) {
      merged.flightUpdates = departments.schedule !== false;
    }
    if ("crew_roster" in (safePatch.departments || {})) {
      merged.crewUpdates = departments.crew_roster !== false;
    }
    if ("ground_services" in (safePatch.departments || {})) {
      merged.groundServicesAlerts = departments.ground_services !== false;
    }
  }
  return merged;
}

export function getNotificationSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CONFIG);
    if (raw) return mergeNotificationConfig(DEFAULT_NOTIFICATION_CONFIG, JSON.parse(raw));
  } catch (e) {}
  return mergeNotificationConfig(DEFAULT_NOTIFICATION_CONFIG);
}

export async function hydrateNotificationSettingsFromSheet() {
  try {
    const remote = await appConfigAPI.get("notificationSettings");
    if (remote && typeof remote === "object") {
      const merged = mergeNotificationConfig(DEFAULT_NOTIFICATION_CONFIG, remote);
      localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(merged));
      setSoundsEnabled(merged.systemSounds);
      setAlertSoundsEnabled(merged.alertSounds);
      setSoundsVolume(merged.volume);
      queueMicrotask(() => {
        window.dispatchEvent(
          new CustomEvent("aeroops:notifications-settings-changed", {
            detail: merged,
          })
        );
      });
      return merged;
    }
  } catch {}
  return getNotificationSettings();
}

export function saveNotificationSettings(settings) {
  try {
    const merged = mergeNotificationConfig(getNotificationSettings(), settings);
    localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(merged));

    // Sync underlying sounds.js state
    setSoundsEnabled(merged.systemSounds);
    setAlertSoundsEnabled(merged.alertSounds);
    setSoundsVolume(merged.volume);

    // Persist to Google Sheets AppConfig in background
    appConfigAPI.set("notificationSettings", merged).catch(() => {});

    // Broadcast change
    queueMicrotask(() => {
      window.dispatchEvent(
        new CustomEvent("aeroops:notifications-settings-changed", { detail: merged })
      );
    });
    return merged;
  } catch (e) {
    return DEFAULT_NOTIFICATION_CONFIG;
  }
}

// Helper to trigger mobile OS / Lock Screen Notifications via Service Worker
export async function triggerLockscreenNotification({
  title,
  body,
  category = "general",
  url = "/",
}) {
  if (typeof window === "undefined") {
    return { success: false, reason: "no_window" };
  }
  if (!("Notification" in window)) {
    return { success: false, reason: "unsupported" };
  }
  if (Notification.permission !== "granted") {
    return {
      success: false,
      reason: "permission_not_granted",
      permission: Notification.permission,
    };
  }

  const mode = getSystemLangMode();
  const notifTitle = resolveText(title, "AeroOps بوابة العمليات", "AeroOps Operations");
  const notifBody = resolveText(
    body,
    "تحديث جديد من بوابتك التشغيلية",
    "New operational update"
  );
  const notifOptions = {
    body: notifBody,
    icon: "/pwa-192x192.png",
    badge: "/pwa-192x192.png",
    vibrate: [300, 150, 300, 150, 450],
    requireInteraction: true,
    renotify: true,
    tag: `aeroops-${category}-${Date.now()}`,
    timestamp: Date.now(),
    data: { url },
    actions: [
      { action: "open", title: biText(mode, "عرض التفاصيل", "View Details") },
      { action: "dismiss", title: biText(mode, "إغلاق", "Close") },
    ],
  };

  // 1. Mobile Physical Vibration (Haptic feedback)
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate([300, 150, 300, 150, 450]);
    } catch {}
  }

  // 2. Audio Chime Synthesis
  try {
    unlockAudio();
    playNotification();
  } catch {}

  // 3. Mobile OS & PWA Lock Screen path via active Service Worker
  if ("serviceWorker" in navigator) {
    try {
      let reg = null;
      try {
        reg = await navigator.serviceWorker.ready;
      } catch {}
      if (!reg) {
        try {
          reg = await navigator.serviceWorker.getRegistration();
        } catch {}
      }
      if (!reg && import.meta.env.PROD) {
        try {
          reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        } catch {}
      }

      // Send to service worker controller if available
      try {
        if (navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({
            type: "SHOW_LOCKSCREEN_NOTIFICATION",
            title: notifTitle,
            body: notifOptions.body,
            tag: notifOptions.tag,
            url,
            category,
          });
        }
      } catch {}

      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(notifTitle, notifOptions);
        return { success: true, method: "service_worker", regScope: reg.scope };
      }
    } catch (swErr) {
      console.warn("SW showNotification attempt failed, falling back to window Notification:", swErr);
    }
  }

  // 4. Direct Window Notification fallback
  try {
    new Notification(notifTitle, notifOptions);
    return { success: true, method: "notification_constructor" };
  } catch (e) {
    console.warn("Window Notification fallback failed:", e);
    return { success: false, reason: "constructor_failed", error: e?.message || String(e) };
  }
}

// Request Desktop/Browser/Mobile Notification permission
export async function requestBrowserNotificationPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  try {
    let perm;
    const result = Notification.requestPermission((permission) => {
      perm = permission;
    });
    if (result && typeof result.then === "function") {
      perm = await result;
    }
    if (!perm && typeof Notification !== "undefined") {
      perm = Notification.permission;
    }

    if (perm === "granted") {
      saveNotificationSettings({ browserPush: true });
      const mode = getSystemLangMode();
      triggerLockscreenNotification({
        title: biText(mode, "📲 إشعارات الشاشة المقفلة مفعلة", "📲 Lock Screen Notifications Enabled"),
        body: biText(
          mode,
          "تم تفعيل الإشعارات بنجاح. ستصلك تحديثات الرحلات مباشرة على الهاتف حتى أثناء قفل الشاشة.",
          "Notifications enabled. Flight updates will appear directly on your device."
        ),
        category: "system",
      });
    }
    return perm;
  } catch (e) {
    return "denied";
  }
}

export function getNotificationHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_HISTORY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return [];
}

export function clearNotificationHistory() {
  try {
    localStorage.removeItem(STORAGE_KEY_HISTORY);
    queueMicrotask(() => {
      window.dispatchEvent(new CustomEvent("aeroops:notifications-updated"));
    });
  } catch (e) {}
}

function recordNotification(notif) {
  try {
    const history = getNotificationHistory();
    const entry = {
      id: "nt-" + Date.now() + "-" + Math.random().toString(36).substr(2, 4),
      time: new Date().toISOString(),
      ...notif,
    };
    const updated = [entry, ...history].slice(0, 50);
    localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(updated));
    queueMicrotask(() => {
      window.dispatchEvent(new CustomEvent("aeroops:notifications-updated"));
    });
  } catch (e) {}
}

/* ═══ Main Dispatcher ═══ */
export function emitSystemNotification({
  title,
  body,
  category = "flight", // "flight" | "crew" | "ground_services" | "general"
  department: explicitDepartment = "",
  type = "info", // "info" | "success" | "warning" | "error"
  sound = "notification", // "notification" | "success" | "warning" | "error"
  meta = {},
}) {
  const cfg = getNotificationSettings();
  const titleParts = splitParts(title);
  const bodyParts = splitParts(body);
  const department = resolveNotificationDepartment({
    department: explicitDepartment || meta?.department,
    category,
    title: titleParts.ar || titleParts.en || "",
    body: bodyParts.ar || bodyParts.en || "",
    action: meta?.action,
    flightNo: meta?.flightNo,
    meta,
  });

  if (!meta?.isTest) {
    if (category === "flight" && !cfg.flightUpdates) return;
    if (category === "crew" && !cfg.crewUpdates) return;
    if (category === "ground_services" && cfg.groundServicesAlerts === false) return;
    if (cfg.departments && cfg.departments[department] === false) return;
    if (
      _activeNotificationUser &&
      !canReceiveDepartmentNotification(_activeNotificationUser, department)
    ) {
      return;
    }
  }

  const resolvedTitle = resolveText(title);
  const resolvedBody = resolveText(body);

  if (cfg.systemSounds !== false || meta?.isTest) {
    try {
      unlockAudio();
      if (sound === "success") playSuccess();
      else if (sound === "warning") playWarning();
      else if (sound === "error") playError();
      else if (sound === "danger" || sound === "alarm") playAlarm();
      else playNotification();
    } catch (e) {}
  }

  const toastMsg = resolvedBody ? `${resolvedTitle}: ${resolvedBody}` : resolvedTitle;
  showToast(toastMsg, type === "info" ? "info" : type);

  if (
    typeof window !== "undefined" &&
    "Notification" in window &&
    Notification.permission === "granted" &&
    cfg.browserPush !== false
  ) {
    triggerLockscreenNotification({
      title: resolvedTitle,
      body: resolvedBody,
      category: department || category,
      url: meta?.url || "/",
    });
  }

  recordNotification({
    title: resolvedTitle,
    body: resolvedBody,
    titleAr: titleParts.ar,
    titleEn: titleParts.en,
    bodyAr: bodyParts.ar,
    bodyEn: bodyParts.en,
    category,
    department,
    type,
    meta: { ...meta, department },
  });

  if (typeof window !== "undefined") {
    queueMicrotask(() => {
      window.dispatchEvent(
        new CustomEvent("aeroops:system-notification", {
          detail: {
            title: resolvedTitle,
            body: resolvedBody,
            titleAr: titleParts.ar,
            titleEn: titleParts.en,
            bodyAr: bodyParts.ar,
            bodyEn: bodyParts.en,
            category,
            department,
            type,
            meta: { ...meta, department },
          },
        })
      );
    });
  }
}

/* ═══ Convenience Helpers (Enforcing languageMode) ═══ */
export function notifyFlightChange(flightNo, action, details = "") {
  const fn = flightNo || "";
  const detParts = splitParts(details);

  let title = {
    ar: `تحديث الرحلة ${fn}`.trim(),
    en: `Flight Update ${fn}`.trim(),
  };
  let body = {
    ar: detParts.ar || "تم إجراء تعديل على بيانات الرحلة",
    en: detParts.en || "Flight details have been updated",
  };

  if (action === "create") {
    title = {
      ar: `إضافة رحلة جديدة ${fn}`.trim(),
      en: `New Flight Added ${fn}`.trim(),
    };
    body = {
      ar: detParts.ar || "تم جدولة رحلة جديدة في المنظومة",
      en: detParts.en || "A new flight has been scheduled",
    };
  } else if (action === "delete") {
    title = {
      ar: `إلغاء / حذف الرحلة ${fn}`.trim(),
      en: `Flight Deleted ${fn}`.trim(),
    };
    body = {
      ar: detParts.ar || "تم حذف الرحلة من الجدول",
      en: detParts.en || "Flight removed from schedule",
    };
  } else if (action === "status") {
    title = {
      ar: `تغيير حالة الرحلة ${fn}`.trim(),
      en: `Flight Status Changed ${fn}`.trim(),
    };
  }

  emitSystemNotification({
    title,
    body,
    category: "flight",
    department: "schedule",
    type: action === "delete" ? "warning" : "info",
    sound: action === "delete" ? "warning" : "notification",
    meta: { flightNo: fn, action, department: "schedule" },
  });
}

export function notifyCrewChange(crewName, action, details = "") {
  const cn = crewName || "";
  const detParts = splitParts(details);

  let title = {
    ar: `تحديث الطاقم: ${cn}`.trim(),
    en: `Crew Update: ${cn}`.trim(),
  };
  let body = {
    ar: detParts.ar || "تم تعديل بيانات أو جدول الطاقم",
    en: detParts.en || "Crew schedule or profile updated",
  };

  if (action === "assign") {
    title = {
      ar: "تعيين طاقم جديد للرحلة",
      en: "Crew Assigned to Flight",
    };
    body = {
      ar: detParts.ar || `${cn || "عضو طاقم"} تم تعيينه للرحلة`,
      en: detParts.en || `${cn || "Crew member"} assigned to flight`,
    };
  } else if (action === "duty") {
    title = {
      ar: "تنبيه ساعات خدمة الطاقم (FTL)",
      en: "Crew Duty Limit Alert (FTL)",
    };
  } else if (action === "create") {
    title = {
      ar: `إضافة عضو طاقم: ${cn}`.trim(),
      en: `Crew Member Added: ${cn}`.trim(),
    };
  } else if (action === "delete") {
    title = {
      ar: `حذف عضو طاقم: ${cn}`.trim(),
      en: `Crew Member Removed: ${cn}`.trim(),
    };
  }

  const department = action === "duty" ? "ftl" : "crew_roster";
  emitSystemNotification({
    title,
    body,
    category: "crew",
    department,
    type: action === "delete" ? "warning" : "info",
    sound: action === "delete" ? "warning" : "notification",
    meta: { crewName: cn, action, department },
  });
}

export function notifyGroundServiceEvent({
  flightNo = "",
  titleAr = "",
  titleEn = "",
  bodyAr = "",
  bodyEn = "",
  action = "update",
  canNotify = true,
  type = "info",
}) {
  if (!canNotify) return;
  const fn = String(flightNo || "").trim();
  emitSystemNotification({
    title: {
      ar: titleAr || `خدمات الطيران ${fn}`.trim(),
      en: titleEn || `Flight Services ${fn}`.trim(),
    },
    body: {
      ar: bodyAr || "تم تحديث إجراءات المناولة الأرضية",
      en: bodyEn || "Ground handling status updated",
    },
    category: "ground_services",
    department: "ground_services",
    type,
    sound: type === "warning" ? "warning" : action === "save" || action === "mvt" ? "success" : "notification",
    meta: { flightNo: fn, action, department: "ground_services" },
  });
}

export function notifyDepartmentEvent({
  department = "schedule",
  titleAr = "",
  titleEn = "",
  bodyAr = "",
  bodyEn = "",
  type = "info",
  sound = "notification",
  meta = {},
}) {
  const deptObj =
    NOTIFICATION_DEPARTMENTS.find((d) => d.id === department) ||
    NOTIFICATION_DEPARTMENTS[0];
  emitSystemNotification({
    title: {
      ar: titleAr || `إشعار ${deptObj.label_ar}`,
      en: titleEn || `${deptObj.label_en} Notification`,
    },
    body: {
      ar: bodyAr || "تحديث جديد في القسم",
      en: bodyEn || "New department update",
    },
    category: deptObj.id,
    department: deptObj.id,
    type,
    sound: sound || (type === "warning" ? "warning" : type === "error" ? "error" : "notification"),
    meta: { ...meta, department: deptObj.id },
  });
}

export function testNotificationSystem() {
  emitSystemNotification({
    title: {
      ar: "🔔 تجربة نظام الإشعارات والأصوات",
      en: "🔔 Notification & Sound System Test",
    },
    body: {
      ar: "نظام التنبيهات والأصوات يعمل بكفاءة تامة لكامل المنظومة",
      en: "Notification and audio alerts verified across the entire system",
    },
    category: "general",
    type: "success",
    sound: "notification",
    meta: { isTest: true },
  });
}

// Initialize sound volume from settings on module load
if (typeof window !== "undefined") {
  const cfg = getNotificationSettings();
  setSoundsEnabled(cfg.systemSounds);
  setAlertSoundsEnabled(cfg.alertSounds);
  setSoundsVolume(cfg.volume);
}
