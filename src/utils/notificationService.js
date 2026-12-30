import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  limit,
  query,
  where,
  onSnapshot,
  serverTimestamp,
} from "firebase/firestore";
import { db, getVerifiedCloudUser } from "../contexts/FirebaseProvider";
import {
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
} from "./firebaseUtils";
import {
  notificationsAPI,
  readSheetCache,
  hasPendingSheetMutations,
} from "../api";
import { biText, getSystemLangMode } from "./langMode";
import {
  resolveNotificationDepartment,
  canReceiveDepartmentNotification,
} from "../config/permissions";

const LOCAL_NOTIF_KEY = "aeroops.local_notifications";
const LOCAL_READ_SIGS_KEY = "aeroops.read_notification_sigs";
const LOCAL_DELETED_SIGS_KEY = "aeroops.deleted_notification_sigs";
const BOOTSTRAPPED_ADMIN_EMAIL = "123adam133@gmail.com";
const ALLOWED_TYPES = ["FLIGHT_ASSIGNED", "FLIGHT_UPDATED", "GENERAL"];

export function sanitizeFirestoreId(rawId) {
  const cleaned = String(rawId || "")
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, "_")
    .slice(0, 128);
  return cleaned || "unknown";
}

function makeSig(item) {
  return `${String(item?.crewId || "").trim()}|${String(
    item?.flightNo || ""
  ).trim()}|${String(item?.message || "").trim()}|${String(
    item?.createdAtIso || ""
  ).slice(0, 16)}`;
}

function readLocalNotifications() {
  try {
    const raw = localStorage.getItem(LOCAL_NOTIF_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalNotifications(list) {
  try {
    localStorage.setItem(LOCAL_NOTIF_KEY, JSON.stringify(list.slice(0, 250)));
    window.dispatchEvent(new CustomEvent("aeroops:notifications"));
  } catch {}
}

function readReadSigs() {
  try {
    const raw = localStorage.getItem(LOCAL_READ_SIGS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function addReadSigs(sigs = []) {
  try {
    const current = Array.from(readReadSigs());
    const next = Array.from(new Set([...sigs, ...current])).slice(0, 400);
    localStorage.setItem(LOCAL_READ_SIGS_KEY, JSON.stringify(next));
  } catch {}
}

function readDeletedSigs() {
  try {
    const raw = localStorage.getItem(LOCAL_DELETED_SIGS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function addDeletedSigs(sigs = []) {
  try {
    const current = Array.from(readDeletedSigs());
    const next = Array.from(new Set([...sigs, ...current])).slice(0, 500);
    localStorage.setItem(LOCAL_DELETED_SIGS_KEY, JSON.stringify(next));
  } catch {}
}

function withTimeout(promise, ms = 2500) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Cloud timeout")), ms)
    ),
  ]);
}

/**
 * Parses any stored notification (from Firestore, Google Sheets, or local cache)
 * into clean { ar, en } parts so system language switching ("ar" | "bi" | "en")
 * applies uniformly to both live and previously stored notifications.
 */
export function resolveNotificationParts(item) {
  if (!item) return { ar: "", en: "" };
  let ar = String(item.messageAr || "").trim();
  let en = String(item.messageEn || "").trim();
  if (ar && en) return { ar, en };

  const raw = String(item.message || "").trim();
  if (!raw) return { ar: "", en: "" };

  // Check if already stored as "AR / EN" bilingual string
  const slashParts = raw.split(/\s+\/\s+/);
  if (slashParts.length === 2) {
    const [p1, p2] = slashParts.map((s) => s.trim());
    const hasAr1 = /[\u0600-\u06FF]/.test(p1);
    const hasAr2 = /[\u0600-\u06FF]/.test(p2);
    if (hasAr1 && !hasAr2) return { ar: ar || p1, en: en || p2 };
    if (hasAr2 && !hasAr1) return { ar: ar || p2, en: en || p1 };
  }

  // Known templates bidirectional translation
  const patterns = [
    // Flight assigned
    {
      re: /^✈️?\s*رحلة جديدة مسندة إليك \(([^)]+)\):\s*(.+)$/,
      build: (m) => ({
        ar: `✈️ رحلة جديدة مسندة إليك (${m[1]}): ${m[2]}`,
        en: `✈️ New flight assigned (${m[1]}): ${m[2]}`,
      }),
    },
    {
      re: /^✈️?\s*New flight assigned \(([^)]+)\):\s*(.+)$/i,
      build: (m) => ({
        ar: `✈️ رحلة جديدة مسندة إليك (${m[1]}): ${m[2]}`,
        en: `✈️ New flight assigned (${m[1]}): ${m[2]}`,
      }),
    },
    // Flight updated
    {
      re: /^🔄?\s*تحديث بيانات الرحلة \(([^)]+)\):\s*(.+)$/,
      build: (m) => ({
        ar: `🔄 تحديث بيانات الرحلة (${m[1]}): ${m[2]}`,
        en: `🔄 Flight details updated (${m[1]}): ${m[2]}`,
      }),
    },
    {
      re: /^🔄?\s*Flight details updated \(([^)]+)\):\s*(.+)$/i,
      build: (m) => ({
        ar: `🔄 تحديث بيانات الرحلة (${m[1]}): ${m[2]}`,
        en: `🔄 Flight details updated (${m[1]}): ${m[2]}`,
      }),
    },
    // Unassigned
    {
      re: /^ℹ️?\s*تم رفع تكليفك من الرحلة:\s*(.+)$/,
      build: (m) => ({
        ar: `ℹ️ تم رفع تكليفك من الرحلة: ${m[1]}`,
        en: `ℹ️ You have been unassigned from flight: ${m[1]}`,
      }),
    },
    {
      re: /^ℹ️?\s*You have been unassigned from flight:\s*(.+)$/i,
      build: (m) => ({
        ar: `ℹ️ تم رفع تكليفك من الرحلة: ${m[1]}`,
        en: `ℹ️ You have been unassigned from flight: ${m[1]}`,
      }),
    },
    // Qualified aircraft updated
    {
      re: /^✈️?\s*تم تحديث الطائرات المؤهلة لك:\s*(.+)$/,
      build: (m) => ({
        ar: `✈️ تم تحديث الطائرات المؤهلة لك: ${m[1]}`,
        en: `✈️ Your qualified aircraft list updated: ${m[1]}`,
      }),
    },
    {
      re: /^✈️?\s*Your qualified aircraft list updated:\s*(.+)$/i,
      build: (m) => ({
        ar: `✈️ تم تحديث الطائرات المؤهلة لك: ${m[1]}`,
        en: `✈️ Your qualified aircraft list updated: ${m[1]}`,
      }),
    },
    // Roster created/updated
    {
      re: /^📅?\s*تحديث الجدول الشهري \(Roster\):\s*(.+?)\s*بتاريخ\s*(.*)$/,
      build: (m) => ({
        ar: `📅 تحديث الجدول الشهري (Roster): ${m[1]} بتاريخ ${m[2]}`,
        en: `📅 Roster assignment updated: ${m[1]} on ${m[2]}`,
      }),
    },
    {
      re: /^📅?\s*Roster assignment updated:\s*(.+?)\s+on\s+(.*)$/i,
      build: (m) => ({
        ar: `📅 تحديث الجدول الشهري (Roster): ${m[1]} بتاريخ ${m[2]}`,
        en: `📅 Roster assignment updated: ${m[1]} on ${m[2]}`,
      }),
    },
    {
      re: /^📅?\s*تعديل في الجدول الشهري \(Roster\):\s*(.+?)\s*بتاريخ\s*(.*)$/,
      build: (m) => ({
        ar: `📅 تعديل في الجدول الشهري (Roster): ${m[1]} بتاريخ ${m[2]}`,
        en: `📅 Roster shift modified: ${m[1]} on ${m[2]}`,
      }),
    },
    {
      re: /^📅?\s*Roster shift modified:\s*(.+?)\s+on\s+(.*)$/i,
      build: (m) => ({
        ar: `📅 تعديل في الجدول الشهري (Roster): ${m[1]} بتاريخ ${m[2]}`,
        en: `📅 Roster shift modified: ${m[1]} on ${m[2]}`,
      }),
    },
    // Standby assigned / activated / updated
    {
      re: /^⚡?\s*تكليف نوبة احتياط \(Standby - ([^)]+)\):\s*(.+)$/,
      build: (m) => ({
        ar: `⚡ تكليف نوبة احتياط (Standby - ${m[1]}): ${m[2]}`,
        en: `⚡ Standby duty assigned (${m[1]}): ${m[2]}`,
      }),
    },
    {
      re: /^⚡?\s*Standby duty assigned \(([^)]+)\):\s*(.+)$/i,
      build: (m) => ({
        ar: `⚡ تكليف نوبة احتياط (Standby - ${m[1]}): ${m[2]}`,
        en: `⚡ Standby duty assigned (${m[1]}): ${m[2]}`,
      }),
    },
    {
      re: /^🚨?\s*تفعيل نوبة الاحتياط \(Standby Activated\):\s*(.*)$/,
      build: (m) => ({
        ar: `🚨 تفعيل نوبة الاحتياط (Standby Activated): ${m[1]}`,
        en: `🚨 Standby duty activated: ${m[1]}`,
      }),
    },
    {
      re: /^🚨?\s*Standby duty activated:\s*(.*)$/i,
      build: (m) => ({
        ar: `🚨 تفعيل نوبة الاحتياط (Standby Activated): ${m[1]}`,
        en: `🚨 Standby duty activated: ${m[1]}`,
      }),
    },
    {
      re: /^⚡?\s*تحديث نوبة الاحتياط \(Standby\):\s*(.+)$/,
      build: (m) => ({
        ar: `⚡ تحديث نوبة الاحتياط (Standby): ${m[1]}`,
        en: `⚡ Standby duty updated: ${m[1]}`,
      }),
    },
    {
      re: /^⚡?\s*Standby duty updated:\s*(.+)$/i,
      build: (m) => ({
        ar: `⚡ تحديث نوبة الاحتياط (Standby): ${m[1]}`,
        en: `⚡ Standby duty updated: ${m[1]}`,
      }),
    },
    // Auto Roster published
    {
      re: /^📅?\s*تم اعتماد ونشر جدول الروستر الأوتوماتيكي \(([^)]+)\):\s*(\d+)\s*أيام مجدولة/,
      build: (m) => ({
        ar: `📅 تم اعتماد ونشر جدول الروستر الأوتوماتيكي (${m[1]}): ${m[2]} أيام مجدولة وفق لوائح EASA`,
        en: `📅 Auto-generated EASA roster published (${m[1]}): ${m[2]} scheduled days`,
      }),
    },
    {
      re: /^📅?\s*Auto-generated EASA roster published \(([^)]+)\):\s*(\d+)\s*scheduled days/i,
      build: (m) => ({
        ar: `📅 تم اعتماد ونشر جدول الروستر الأوتوماتيكي (${m[1]}): ${m[2]} أيام مجدولة وفق لوائح EASA`,
        en: `📅 Auto-generated EASA roster published (${m[1]}): ${m[2]} scheduled days`,
      }),
    },
    // Document alert
    {
      re: /^⚠️?\s*تنبيه وثيقة:\s*تقترب أو انتهت صلاحية "([^"]+)"\.\s*تاريخ الانتهاء:\s*(.*)$/,
      build: (m) => ({
        ar: `⚠️ تنبيه وثيقة: تقترب أو انتهت صلاحية "${m[1]}". تاريخ الانتهاء: ${m[2]}`,
        en: `⚠️ Document Alert: "${m[1]}" is expiring or expired (${m[2]})`,
      }),
    },
    {
      re: /^⚠️?\s*Document Alert:\s*"([^"]+)"\s*is expiring or expired \(([^)]+)\)/i,
      build: (m) => ({
        ar: `⚠️ تنبيه وثيقة: تقترب أو انتهت صلاحية "${m[1]}". تاريخ الانتهاء: ${m[2]}`,
        en: `⚠️ Document Alert: "${m[1]}" is expiring or expired (${m[2]})`,
      }),
    },
  ];

  for (const pat of patterns) {
    const match = raw.match(pat.re);
    if (match) {
      const built = pat.build(match);
      return { ar: ar || built.ar, en: en || built.en };
    }
  }

  // Generic metadata fallback for flight notifications
  if (item.flightNo && (item.type === "FLIGHT_ASSIGNED" || item.type === "FLIGHT_UPDATED")) {
    const posStr = item.position ? ` (${item.position})` : "";
    const routeStr = item.dep && item.arr ? `${item.dep} → ${item.arr}` : "";
    const tail = [item.flightNo, routeStr].filter(Boolean).join(" · ");
    if (!ar && !/[\u0600-\u06FF]/.test(raw)) {
      ar =
        item.type === "FLIGHT_ASSIGNED"
          ? `✈️ رحلة مسندة إليك${posStr}: ${tail}`
          : `🔄 تحديث رحلة${posStr}: ${tail}`;
    }
    if (!en && /[\u0600-\u06FF]/.test(raw)) {
      en =
        item.type === "FLIGHT_ASSIGNED"
          ? `✈️ Flight assigned${posStr}: ${tail}`
          : `🔄 Flight update${posStr}: ${tail}`;
    }
  }

  return { ar: ar || raw, en: en || raw };
}

export function formatNotificationText(item, mode = getSystemLangMode()) {
  const { ar, en } = resolveNotificationParts(item);
  return biText(mode, ar, en);
}

export async function sendNotification(crewId, message, meta = {}) {
  const rawCrewId = String(crewId || "").trim();
  const safeCrewId = sanitizeFirestoreId(rawCrewId);
  const mode = getSystemLangMode();
  let msgAr =
    message && typeof message === "object"
      ? String(message.ar || "")
      : meta.messageAr || "";
  let msgEn =
    message && typeof message === "object"
      ? String(message.en || "")
      : meta.messageEn || "";

  if (!msgAr && !msgEn && typeof message === "string") {
    const parsed = resolveNotificationParts({ ...meta, message });
    msgAr = parsed.ar;
    msgEn = parsed.en;
  }

  const rawMessageText =
    message && typeof message === "object"
      ? biText(mode, msgAr, msgEn)
      : msgAr || msgEn
      ? biText(mode, msgAr, msgEn)
      : String(message || "");
  const safeMessage = rawMessageText.trim().slice(0, 1000);
  if (!rawCrewId || !safeMessage) return null;

  const safeFlightNo = String(meta.flightNo || "").trim().slice(0, 32);
  const safeType = ALLOWED_TYPES.includes(meta.type) ? meta.type : "GENERAL";
  const safeRecipientEmail = String(meta.recipientEmail || "")
    .trim()
    .toLowerCase()
    .slice(0, 254);
  const safeRecipientUsername = String(meta.recipientUsername || "")
    .trim()
    .toLowerCase()
    .slice(0, 128);
  const nowIso = new Date().toISOString();
  const resolvedDept = resolveNotificationDepartment({
    department: meta.department,
    category: meta.category,
    type: safeType,
    action: meta.action,
    flightNo: safeFlightNo,
    message: safeMessage,
    messageAr: msgAr,
    messageEn: msgEn,
  });

  // 1. Instant local write so same-browser tabs/views update in 0ms
  const localItem = {
    id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    crewId: rawCrewId,
    safeCrewId,
    recipientEmail: safeRecipientEmail,
    recipientUsername: safeRecipientUsername,
    crewName: String(meta.crewName || "").trim(),
    flightId: String(meta.flightId || "").trim(),
    flightNo: safeFlightNo,
    dep: String(meta.dep || "").trim(),
    arr: String(meta.arr || "").trim(),
    std: String(meta.std || "").trim(),
    sta: String(meta.sta || "").trim(),
    acft: String(meta.acft || "").trim(),
    position: String(meta.position || "").trim(),
    type: safeType,
    department: resolvedDept,
    message: safeMessage,
    messageAr: msgAr,
    messageEn: msgEn,
    read: false,
    createdAtIso: nowIso,
    fromFirestore: false,
    fromSheet: false,
  };
  writeLocalNotifications([localItem, ...readLocalNotifications()]);

  // 2. Primary Cloud Persistence: Google Sheets ("Notifications" sheet)
  // Works for ALL users (username/password & Crew Portal) without Firebase OAuth!
  let sheetCreated = null;
  try {
    sheetCreated = await notificationsAPI.create({
      crewId: rawCrewId,
      recipientEmail: safeRecipientEmail,
      recipientUsername: safeRecipientUsername,
      crewName: localItem.crewName,
      flightId: localItem.flightId,
      flightNo: safeFlightNo,
      dep: localItem.dep,
      arr: localItem.arr,
      std: localItem.std,
      sta: localItem.sta,
      acft: localItem.acft,
      position: localItem.position,
      type: safeType,
      department: resolvedDept,
      message: safeMessage,
      messageAr: msgAr,
      messageEn: msgEn,
      read: false,
      createdAtIso: nowIso,
    });
    if (sheetCreated?.id) {
      const updatedLocal = readLocalNotifications().map((n) =>
        n.id === localItem.id
          ? { ...n, sheetId: sheetCreated.id, fromSheet: true }
          : n
      );
      writeLocalNotifications(updatedLocal);
    }
  } catch (err) {
    console.warn("Google Sheets notification save warning:", err);
  }

  // 3. Optional secondary mirror to Firestore (strictly 9 allowed keys per firestore.rules)
  const currentUser = getVerifiedCloudUser();
  if (currentUser) {
    withTimeout(
      addDoc(collection(db, "notifications"), {
        crewId: safeCrewId,
        recipientEmail: safeRecipientEmail,
        senderUid: String(currentUser.uid).slice(0, 128),
        flightNo: safeFlightNo,
        type: safeType,
        message: safeMessage,
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      2500
    ).catch((error) => {
      if (error?.message !== "Cloud timeout") {
        try {
          handleFirestoreError(error, OperationType.CREATE, "notifications");
        } catch {}
      }
    });
  }

  return sheetCreated || localItem;
}

function doesNotificationMatchCrew(n, rawCrewId, safeCrewId, userMeta = {}) {
  if (!n) return false;
  const nCrewRaw = String(n.crewId || "").trim();
  const nCrewSafe = sanitizeFirestoreId(nCrewRaw);

  if (nCrewRaw.toUpperCase() === "ALL") return true;
  if (rawCrewId && nCrewRaw === rawCrewId) return true;
  if (safeCrewId && safeCrewId !== "unknown" && nCrewSafe === safeCrewId)
    return true;

  const targetEmail = String(userMeta?.email || "").trim().toLowerCase();
  if (
    targetEmail &&
    n.recipientEmail &&
    String(n.recipientEmail).trim().toLowerCase() === targetEmail
  ) {
    return true;
  }

  const targetUsername = String(userMeta?.username || "").trim().toLowerCase();
  if (
    targetUsername &&
    n.recipientUsername &&
    String(n.recipientUsername).trim().toLowerCase() === targetUsername
  ) {
    return true;
  }

  return false;
}

function mergeNotifications(
  rawCrewId,
  safeCrewId,
  sheetDocs = [],
  firestoreDocs = [],
  userMeta = {}
) {
  const readSigs = readReadSigs();
  const deletedSigs = readDeletedSigs();

  const localMatching = readLocalNotifications().filter((n) =>
    doesNotificationMatchCrew(n, rawCrewId, safeCrewId, userMeta)
  );
  const sheetMatching = (sheetDocs || []).filter((n) =>
    doesNotificationMatchCrew(n, rawCrewId, safeCrewId, userMeta)
  );
  const fsMatching = (firestoreDocs || []).filter((n) =>
    doesNotificationMatchCrew(n, rawCrewId, safeCrewId, userMeta)
  );

  const byKey = new Map();

  const ingest = (item, source) => {
    const sortTime = item.createdAtIso
      ? new Date(item.createdAtIso).getTime() || 0
      : item.sortTime || 0;
    const sig = makeSig(item);
    const itemKey = String(item.id || "");
    const sheetKey = String(item.sheetId || "");

    if (
      deletedSigs.has(sig) ||
      deletedSigs.has(itemKey) ||
      (sheetKey && deletedSigs.has(sheetKey))
    ) {
      return; // Skip deleted items
    }

    const dedupKey = `${String(item.flightNo || "").trim()}|${String(
      item.message || ""
    ).trim()}|${String(item.createdAtIso || "").slice(0, 16)}`;

    const isRead =
      Boolean(item.read) ||
      readSigs.has(sig) ||
      readSigs.has(String(item.id || "")) ||
      (item.sheetId && readSigs.has(String(item.sheetId)));

    const existing = byKey.get(dedupKey);
    if (!existing) {
      byKey.set(dedupKey, {
        ...item,
        read: isRead,
        sortTime,
        sheetId:
          source === "sheet"
            ? item.id
            : item.sheetId || existing?.sheetId || null,
        firestoreId:
          source === "firestore"
            ? item.id
            : item.firestoreId || existing?.firestoreId || null,
        fromSheet: source === "sheet" || Boolean(item.fromSheet),
        fromFirestore: source === "firestore" || Boolean(item.fromFirestore),
      });
    } else {
      byKey.set(dedupKey, {
        ...existing,
        ...item,
        id: existing.sheetId || (source === "sheet" ? item.id : existing.id),
        sheetId:
          source === "sheet" ? item.id : existing.sheetId || item.sheetId || null,
        firestoreId:
          source === "firestore"
            ? item.id
            : existing.firestoreId || item.firestoreId || null,
        read: Boolean(existing.read || isRead),
        sortTime: Math.max(existing.sortTime || 0, sortTime),
        fromSheet: existing.fromSheet || source === "sheet",
        fromFirestore: existing.fromFirestore || source === "firestore",
      });
    }
  };

  // Ingest sheet first (authoritative cross-device ID), then firestore, then local
  sheetMatching.forEach((n) => ingest(n, "sheet"));
  fsMatching.forEach((n) => ingest(n, "firestore"));
  localMatching.forEach((n) => ingest(n, "local"));

  const mode = getSystemLangMode();
  return Array.from(byKey.values())
    .map((item) => {
      const parts = resolveNotificationParts(item);
      const department = resolveNotificationDepartment({
        ...item,
        messageAr: parts.ar,
        messageEn: parts.en,
      });
      return {
        ...item,
        department,
        messageAr: parts.ar,
        messageEn: parts.en,
        message: formatNotificationText({ ...item, messageAr: parts.ar, messageEn: parts.en }, mode),
      };
    })
    .filter((item) =>
      userMeta?.user ? canReceiveDepartmentNotification(userMeta.user, item) : true
    )
    .sort((a, b) => (b.sortTime || 0) - (a.sortTime || 0));
}

export function subscribeToNotifications(crewId, callback, userMeta = {}) {
  const rawCrewId = String(crewId || "").trim();
  const safeCrewId = sanitizeFirestoreId(rawCrewId);
  const hasAnyIdentity =
    (rawCrewId && safeCrewId !== "unknown") ||
    Boolean(userMeta?.email) ||
    Boolean(userMeta?.username);

  if (!hasAnyIdentity) {
    callback([]);
    return () => {};
  }

  let sheetCache = readSheetCache("Notifications", []);
  let firestoreCache = [];
  let disposed = false;

  const emit = () => {
    if (disposed) return;
    callback(
      mergeNotifications(
        rawCrewId,
        safeCrewId,
        sheetCache,
        firestoreCache,
        userMeta
      )
    );
  };

  // Emit cached notifications immediately (0ms)
  emit();

  // Pull fresh notifications from Google Sheets
  const pullFromGoogleSheets = async () => {
    if (disposed) return;
    try {
      const fresh = await notificationsAPI.list();
      if (!disposed && Array.isArray(fresh)) {
        sheetCache = fresh;
        emit();
      }
    } catch {
      // Keep local + sheet cache seamlessly if offline
    }
  };

  pullFromGoogleSheets();

  // Adaptive polling: continuous background check even when screen is locked or browser is in background
  let lastPollTime = Date.now();
  const pollInterval = setInterval(() => {
    if (disposed) return;
    const isHidden =
      typeof document !== "undefined" &&
      document.visibilityState !== "visible";
    // 10s when foreground, 20s when background/screen locked
    const minInterval = isHidden ? 20000 : 10000;
    if (Date.now() - lastPollTime < minInterval) return;
    if (hasPendingSheetMutations()) return;
    lastPollTime = Date.now();
    pullFromGoogleSheets();
  }, 4000);

  const onWakeOrFocus = () => {
    const now = Date.now();
    if (now - lastPollTime < 8000) return;
    if (!hasPendingSheetMutations()) {
      lastPollTime = now;
      pullFromGoogleSheets();
    }
  };

  const onLocalUpdate = () => {
    sheetCache = readSheetCache("Notifications", sheetCache);
    emit();
  };

  window.addEventListener("aeroops:notifications", onLocalUpdate);
  window.addEventListener("aeroops:sheetCacheUpdated", onLocalUpdate);
  window.addEventListener("storage", onLocalUpdate);
  window.addEventListener("focus", onWakeOrFocus);
  window.addEventListener("online", onWakeOrFocus);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onWakeOrFocus);
  }

  // Optional Firestore live listener when cloud user is verified
  const currentUser = getVerifiedCloudUser();
  let unsubscribeFirestore = null;

  if (currentUser && safeCrewId && safeCrewId !== "unknown") {
    const userEmail = String(currentUser.email || "").toLowerCase();
    const isBootstrappedAdmin = userEmail === BOOTSTRAPPED_ADMIN_EMAIL;

    const q = isBootstrappedAdmin
      ? query(
          collection(db, "notifications"),
          where("crewId", "==", safeCrewId),
          limit(100)
        )
      : query(
          collection(db, "notifications"),
          where("crewId", "==", safeCrewId),
          where("recipientEmail", "==", userEmail),
          limit(100)
        );

    unsubscribeFirestore = onSnapshot(
      q,
      (snapshot) => {
        firestoreCache = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          const tsMillis =
            d.createdAt && typeof d.createdAt.toMillis === "function"
              ? d.createdAt.toMillis()
              : Date.now();
          return {
            id: docSnap.id,
            ...d,
            createdAtIso: new Date(tsMillis).toISOString(),
            sortTime: tsMillis,
            fromFirestore: true,
          };
        });
        emit();
      },
      (err) => {
        if (!isFirestoreOfflineError(err)) {
          try {
            handleFirestoreError(err, OperationType.LIST, "notifications");
          } catch {
            // Logged via handleFirestoreError; keep Google Sheets + local mirror seamlessly
          }
        }
      }
    );
  }

  return () => {
    disposed = true;
    clearInterval(pollInterval);
    window.removeEventListener("aeroops:notifications", onLocalUpdate);
    window.removeEventListener("aeroops:sheetCacheUpdated", onLocalUpdate);
    window.removeEventListener("storage", onLocalUpdate);
    window.removeEventListener("focus", onWakeOrFocus);
    window.removeEventListener("online", onWakeOrFocus);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onWakeOrFocus);
    }
    if (unsubscribeFirestore) unsubscribeFirestore();
  };
}

export async function markNotificationRead(notification) {
  if (!notification) return;

  const sig = makeSig(notification);
  const sheetRowId =
    notification.sheetId ||
    (notification.fromSheet && !String(notification.id || "").startsWith("local_")
      ? notification.id
      : null);

  addReadSigs(
    [sig, notification.id, sheetRowId].filter(Boolean).map(String)
  );

  // 1. Update local mirror immediately
  const list = readLocalNotifications().map((n) =>
    n.id === notification.id ||
    (sheetRowId && (n.id === sheetRowId || n.sheetId === sheetRowId)) ||
    (n.message === notification.message &&
      String(n.crewId) === String(notification.crewId))
      ? { ...n, read: true }
      : n
  );
  writeLocalNotifications(list);

  // 2. Update Google Sheets "Notifications" row
  if (sheetRowId) {
    notificationsAPI
      .update(sheetRowId, { read: true })
      .catch((err) => console.warn("Mark read sheet sync warning:", err));
  } else {
    // Try matching row from cached Notifications sheet if sheetId wasn't attached yet
    const cachedSheet = readSheetCache("Notifications", []);
    const matchedRow = cachedSheet.find(
      (r) =>
        String(r.crewId) === String(notification.crewId) &&
        String(r.message) === String(notification.message) &&
        !r.read
    );
    if (matchedRow?.id) {
      notificationsAPI
        .update(matchedRow.id, { read: true })
        .catch(() => {});
    }
  }

  // 3. Optional Firestore update
  const verifiedUser = getVerifiedCloudUser();
  const fsId =
    notification.firestoreId ||
    (notification.fromFirestore ? notification.id : null);
  if (fsId && verifiedUser) {
    withTimeout(
      updateDoc(doc(db, "notifications", fsId), {
        read: true,
        updatedAt: serverTimestamp(),
      }),
      2500
    ).catch(() => {});
  }
}

export async function markAllNotificationsRead(notifications = []) {
  const unread = notifications.filter((n) => !n.read);
  if (unread.length === 0) return;

  addReadSigs(
    unread
      .flatMap((n) => [makeSig(n), n.id, n.sheetId])
      .filter(Boolean)
      .map(String)
  );

  const unreadMessages = new Set(unread.map((n) => `${n.crewId}|${n.message}`));
  const updatedLocal = readLocalNotifications().map((n) =>
    unreadMessages.has(`${n.crewId}|${n.message}`) ? { ...n, read: true } : n
  );
  writeLocalNotifications(updatedLocal);

  await Promise.allSettled(
    unread.map((n) => markNotificationRead(n))
  );
}

export async function deleteNotification(notification) {
  if (!notification) return;

  const sig = makeSig(notification);
  const sheetRowId =
    notification.sheetId ||
    (notification.fromSheet && !String(notification.id || "").startsWith("local_")
      ? notification.id
      : null);

  addDeletedSigs(
    [sig, notification.id, sheetRowId].filter(Boolean).map(String)
  );

  // 1. Remove from local mirror list
  const list = readLocalNotifications().filter(
    (n) =>
      n.id !== notification.id &&
      (!sheetRowId || (n.id !== sheetRowId && n.sheetId !== sheetRowId)) &&
      !(n.message === notification.message && String(n.crewId) === String(notification.crewId))
  );
  writeLocalNotifications(list);

  // 2. Remove from Google Sheets
  const removeFn = notificationsAPI.remove || notificationsAPI.delete;
  if (sheetRowId && removeFn) {
    removeFn(sheetRowId).catch((err) => console.warn("Delete sheet notification warning:", err));
  } else if (removeFn) {
    const cachedSheet = readSheetCache("Notifications", []);
    const matchedRow = cachedSheet.find(
      (r) =>
        String(r.crewId) === String(notification.crewId) &&
        String(r.message) === String(notification.message)
    );
    if (matchedRow?.id) {
      removeFn(matchedRow.id).catch(() => {});
    }
  }

  // 3. Optional Firestore delete
  const verifiedUser = getVerifiedCloudUser();
  const fsId =
    notification.firestoreId ||
    (notification.fromFirestore ? notification.id : null);
  if (fsId && verifiedUser) {
    withTimeout(
      deleteDoc(doc(db, "notifications", fsId)),
      2500
    ).catch(() => {});
  }

  window.dispatchEvent(new CustomEvent("aeroops:notifications"));
}

export async function deleteAllNotifications(notifications = []) {
  if (!notifications || !notifications.length) {
    writeLocalNotifications([]);
    window.dispatchEvent(new CustomEvent("aeroops:notifications"));
    return;
  }

  const sigs = notifications
    .flatMap((n) => [makeSig(n), n.id, n.sheetId, n.firestoreId])
    .filter(Boolean)
    .map(String);

  addDeletedSigs(sigs);
  writeLocalNotifications([]);
  window.dispatchEvent(new CustomEvent("aeroops:notifications"));

  await Promise.allSettled(notifications.map((n) => deleteNotification(n)));
}
