/* ═══════════════════════════════════════════════════════════
 * CREW PORTAL — Unified Theme + Per-Icon RBAC + Catering + Completed Flights
 * v5.0 — Unified Global/Portal Theme (Light & Dark), Granular Icon Permissions,
 *        Full Catering Module, Full Completed Flights + 24H Journey Log
 * ═══════════════════════════════════════════════════════════ */
import { showToast, confirmAction } from "../utils/dialog";
import React, { useState, useMemo, useEffect, useCallback } from "react";
import {
  X,
  Menu,
  Calendar,
  Award,
  Clock,
  BookOpen,
  FileText,
  ShieldAlert,
  Download,
  LogOut,
  User,
  Home,
  TrendingUp,
  Activity,
  Plane,
  Timer,
  Target,
  Eye,
  AlertTriangle,
  Bell,
  CheckCheck,
  Cloud,
  UtensilsCrossed,
  CheckCircle2,
  Edit,
  Search,
  Sun,
  Moon,
  Languages,
  Lock,
  Key,
  KeyRound,
  EyeOff,
  Check,
  RotateCcw,
  GripVertical,
  Sparkles,
  ShieldCheck,
  XCircle,
  Wrench,
  RefreshCw,
  Smartphone,
  Volume2,
  Trash2,
  PhoneCall,
  CalendarDays,
  Compass,
  Gauge,
  LayoutDashboard,
  FileSignature,
  BadgeCheck,
  Coffee,
  Package,
  Boxes,
  ShoppingBag,
  Navigation,
  GraduationCap,
  Hourglass,
  Book,
  Folder,
  Bookmark,
  BarChart3,
  Zap,
  Layers,
  Grid,
  List,
  Layout,
  Shield,
  PlaneTakeoff,
  FileCheck2,
  ClipboardCheck,
  Crown,
  Building2,
  Megaphone,
  Send,
  Plus,
  Briefcase,
  ArrowUpRight,
  Camera,
  Upload,
  Image as ImageIcon,
  Monitor,
  Users,
  Phone,
  Mail,
  Flag,
  Scale,
  WifiOff,
  Palette,
  Fuel,
  MapPin,
  ChevronDown,
  QrCode,
  Globe,
  Settings,
  Fingerprint,
  ArrowLeft,
  Mic,
  ArrowRight,
  PlaneLanding,
  Radio,
  Paperclip,
  Printer,
} from "lucide-react";
import { useAuth, useBiText, useLangMode } from "../contexts";
import {
  biText,
  LANG_MODE_OPTIONS,
  normalizeLangMode,
} from "../utils/langMode";
import { useFirebase } from "../contexts/FirebaseProvider";
import {
  setGlobalRoles,
  can as checkPerm,
  getUserAccessMode,
  getUserPermissions,
  USER_ACCESS_MODES,
  NOTIFICATION_DEPARTMENTS,
  canReceiveDepartmentNotification,
} from "../config/permissions";
import { getPositionOptions } from "../config/constants";
import {
  camoAPI,
  melAPI,
  fleetAPI,
  flightsAPI,
  notificationsAPI,
  messagesAPI,
  getUnreadMessagesCount,
  incidentReportsAPI,
  getNewIncidentReportsCount,
  usersAPI,
  topManagementAPI,
  leaveAPI,
  rosterAPI,
  salesAPI,
  readSheetCache,
  writeSheetCache,
  hasPendingSheetMutations,
  toPreviewFileUrl,
  toDisplayImageUrl,
  settingsAPI,
} from "../api";
import { logSafe } from "../utils/audit";
import { buildUnifiedFleetAndCamo, normalizeReg } from "../utils/fleetCamoSync";
import { getAssignedAircrafts } from "./Crew";
import { ManualsModule } from "./ManualsModule";
import { CalendarView } from "./CalendarView";
import { CateringModule } from "./CateringModule";
import { OperationsQuickHub } from "./OperationsQuickHub";
import { FlightFormsGdHub } from "./FlightFormsGdHub";
import { CompleteFlightModal } from "../components/CompleteFlightModal";
import { SmartDocScannerModal } from "../components/SmartDocScannerModal";
import { PhoneDirectoryModal } from "../components/PhoneDirectoryModal";
import { AirportDirectoryModal } from "../components/AirportDirectoryModal";
import { PortalVoiceAiModal } from "../components/PortalVoiceAiModal";
import { AirportCardModal } from "../components/AirportHoverCard";
import { QrLoginScannerModal } from "../components/QrLoginScannerModal";
import { MyRosterPortalView } from "../components/MyRosterPortalView";
import { GroundServicesPortalView } from "../components/GroundServicesPortalView";
import { PortalLoadsheetView } from "../components/PortalLoadsheetView";
import { PortalAircraftPerformanceView } from "../components/PortalAircraftPerformanceView";
import { PortalReportsView } from "../components/PortalReportsView";
import { PortalWidgetsDashboard } from "../components/PortalWidgetsDashboard";
import { MessagesCenter } from "../components/MessagesCenter";
import { ReportsCenter } from "../components/ReportsCenter";
import { PortalQualityView } from "../components/PortalQualityView";
import { PortalTrainingView } from "../components/PortalTrainingView";
import { PWAInstallButton } from "../components/ui/PWAInstallButton";
import { ThreeDIcon } from "../components/ui/ThreeDIcon";
import { PdfCanvasViewer } from "../components/ui/PdfCanvasViewer";
import { computeAutoStatus } from "./ScheduleBoard";
import {
  listJlPhotosSync,
  fetchJlPhotos,
  saveJlPhoto,
  deleteJlPhoto,
  resolveJlPhotoPreviewUrl,
  downloadPhotoAsset,
  JL_PHOTOS_EVENT,
} from "../utils/journeyLogPhotosService";
import {
  listFtlPhotosSync,
  fetchFtlPhotos,
  saveFtlPhoto,
  deleteFtlPhoto,
  resolveFtlPhotoPreviewUrl,
  FTL_PHOTOS_EVENT,
} from "../utils/ftlPhotosService";
import {
  isNavigatorOnline,
  isLikelyNetworkError,
  enqueueOfflineAction,
  listOfflineOutbox,
  flushOfflineOutbox,
  precacheFlightDocumentsOffline,
  OFFLINE_OUTBOX_EVENT,
  OFFLINE_SYNC_DONE_EVENT,
} from "../utils/offlineSyncService";
import {
  loadHandlingCompaniesSync,
  fetchHandlingCompanies,
  resolveHandlingCompanyInfo,
} from "../utils/handlingRegistry";
import { getActiveFtlConfig } from "../utils/ftlConfig";
import { getCrewCumulativeSummary } from "../utils/multiSectorFtl";
import { calcBlockNightMinutes } from "../utils/flightTiming";
import {
  docStatus,
  daysUntil,
  fmtTime,
  fmtDuty,
  safeArray,
  todayISO,
} from "../utils/helpers";
import {
  GLOBAL_THEMES,
  getGlobalTheme,
  DEFAULT_GLOBAL_THEME,
  fmtDutyHM,
  ROSTER_TYPES,
} from "../config/constants";
import {
  subscribeToNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  deleteAllNotifications,
  formatNotificationText,
} from "../utils/notificationService";
import { alertNotification } from "../utils/sounds";
import {
  requestBrowserNotificationPermission,
  triggerLockscreenNotification,
} from "../utils/notifications";
import {
  isWebAuthnSupported,
  getLocalBiometricBinding,
  registerBiometricCredential,
  revokeBiometricCredential,
  fetchServerBiometricStatus,
} from "../utils/biometricAuth";

/* ⭐ خريطة اختصارات الوظائف */
const POS_SHORT_MAP = {
  captain: "CPT",
  firstOfficer: "FO",
  observer: "OBS",
  tri: "TRI",
  fa1: "FA1",
  fa2: "FA2",
  flightAttendant: "FA",
  engineer: "ENG1",
  security: "SEC",
  loadmaster: "LMC",
  flightDispatcher: "FD",
};

/* ⭐ استنتاج اللقب المناسب والوظيفة الكاملة لطاقم الطيران */
export function resolveCrewHonorificAndPosition(crewData, targetUser, isRtl = true) {
  const rawRole = String(
    crewData?.role ||
    crewData?.position ||
    targetUser?.role ||
    targetUser?.position ||
    ""
  ).trim();

  const roleKey = rawRole.toLowerCase();

  // اختصار الوظيفة للبادج
  const posShort =
    POS_SHORT_MAP[rawRole] ||
    POS_SHORT_MAP[roleKey] ||
    (rawRole.length > 0 && rawRole.length <= 4 ? rawRole.toUpperCase() : "CREW");

  // التسمية الرسمية الكاملة للوظيفة
  let posFullAr = "عضو طاقم طيران";
  let posFullEn = "Flight Crew Member";

  if (roleKey.includes("captain") || roleKey === "cpt") {
    posFullAr = "كابتن طيار";
    posFullEn = "Captain";
  } else if (roleKey.includes("firstofficer") || roleKey.includes("first_officer") || roleKey === "fo") {
    posFullAr = "ضابط أول (مساعد طيار)";
    posFullEn = "First Officer";
  } else if (roleKey.includes("tri")) {
    posFullAr = "مدرب طيران معتمد (TRI)";
    posFullEn = "Type Rating Instructor";
  } else if (roleKey.includes("observer") || roleKey === "obs") {
    posFullAr = "طيار مراقب";
    posFullEn = "Observer Pilot";
  } else if (roleKey.includes("engineer") || roleKey.includes("eng")) {
    posFullAr = "مهندس صيانة جوية";
    posFullEn = "Flight Engineer";
  } else if (roleKey.includes("dispatcher") || roleKey === "fd") {
    posFullAr = "مرحل جوي معتمد";
    posFullEn = "Flight Dispatcher";
  } else if (roleKey.includes("fa1") || roleKey.includes("purser")) {
    posFullAr = "رئيس طاقم الضيافة (Purser)";
    posFullEn = "Senior Cabin Crew / Purser";
  } else if (roleKey.includes("fa") || roleKey.includes("attendant") || roleKey.includes("cabin")) {
    posFullAr = "طاقم ضيافة جوية";
    posFullEn = "Flight Attendant";
  } else if (roleKey.includes("security") || roleKey === "sec") {
    posFullAr = "أمن وسلامة الطيران";
    posFullEn = "Aviation Security Officer";
  } else if (roleKey.includes("loadmaster") || roleKey === "lmc") {
    posFullAr = "مسؤول حمولة واتزان";
    posFullEn = "Loadmaster";
  } else if (rawRole) {
    posFullAr = rawRole;
    posFullEn = rawRole;
  }

  // اللقب الشرفي / المهني (Title / Honorific)
  let honorificAr = "";
  let honorificEn = "";

  if (crewData?.title) {
    honorificAr = String(crewData.title).trim();
    honorificEn = String(crewData.title).trim();
  } else if (roleKey.includes("captain") || roleKey === "cpt" || roleKey.includes("tri")) {
    honorificAr = "كابتن";
    honorificEn = "Capt.";
  } else if (roleKey.includes("firstofficer") || roleKey.includes("first_officer") || roleKey === "fo") {
    honorificAr = "كابتن";
    honorificEn = "F.O.";
  } else if (roleKey.includes("engineer") || roleKey.includes("eng")) {
    honorificAr = "مهندس";
    honorificEn = "Eng.";
  } else if (roleKey.includes("dispatcher") || roleKey === "fd") {
    honorificAr = "كابتن مرحل";
    honorificEn = "Disp.";
  }

  const baseName = String(
    crewData?.fullName ||
    targetUser?.fullName ||
    targetUser?.name ||
    crewData?.name ||
    targetUser?.username ||
    "User"
  ).trim();

  // منع تكرار اللقب إذا كان الاسم يبدأ به مسبقاً
  const lowerBase = baseName.toLowerCase();
  const alreadyHasTitle =
    lowerBase.startsWith("capt") ||
    lowerBase.startsWith("captain") ||
    baseName.startsWith("كابتن") ||
    baseName.startsWith("المهندس") ||
    baseName.startsWith("مهندس") ||
    lowerBase.startsWith("eng") ||
    lowerBase.startsWith("dr") ||
    baseName.startsWith("د.") ||
    baseName.startsWith("أ.") ||
    baseName.startsWith("السيد");

  let fullNameWithTitle = baseName;
  if (!alreadyHasTitle) {
    if (isRtl && honorificAr) {
      fullNameWithTitle = `${honorificAr} ${baseName}`;
    } else if (!isRtl && honorificEn) {
      fullNameWithTitle = `${honorificEn} ${baseName}`;
    }
  }

  return {
    fullNameWithTitle,
    baseName,
    posShort,
    posFullAr,
    posFullEn,
    posFull: isRtl ? posFullAr : posFullEn,
  };
}

/* ⭐ خريطة ربط أسماء الأيقونات بالأصناف */
const LUCIDE_ICON_MAP = {
  Home,
  Compass,
  Gauge,
  LayoutDashboard,
  Sparkles,
  Calendar,
  CalendarDays,
  Clock,
  List,
  Layout,
  CheckCircle2,
  ShieldCheck,
  FileSignature,
  BadgeCheck,
  Award,
  UtensilsCrossed,
  Coffee,
  Package,
  Boxes,
  ShoppingBag,
  Plane,
  Wrench,
  Activity,
  Navigation,
  FileText,
  Shield,
  GraduationCap,
  Timer,
  Hourglass,
  Bell,
  BookOpen,
  Book,
  Folder,
  Bookmark,
  TrendingUp,
  BarChart3,
  Zap,
  Layers,
  Grid,
  PlaneTakeoff,
  FileCheck2,
  ClipboardCheck,
  Crown,
  Building2,
  Briefcase,
  Users,
  Scale,
};

const POS_ORDER = [
  "CPT",
  "FO",
  "OBS",
  "TRI",
  "FA1",
  "FA2",
  "FA",
  "ENG1",
  "SEC",
  "LMC",
  "FD",
];

function logoToDisplayUrl(url) {
  if (!url) return "";
  if (url.startsWith("data:")) return url;
  const match = url.match(/[?&]id=([^&]+)/);
  if (match) return `https://lh3.googleusercontent.com/d/${match[1]}`;
  const pathMatch = url.match(/\/d\/([^/]+)/);
  if (pathMatch) return `https://lh3.googleusercontent.com/d/${pathMatch[1]}`;
  return url;
}

function getDocs(c) {
  let att = c?.attachments;
  if (!att) return [];
  if (Array.isArray(att)) return att;
  if (typeof att === "string") {
    const trimmed = att.trim();
    if (!trimmed || trimmed === "null" || trimmed === "undefined") return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
    } catch (e) {
      try {
        const fixed = trimmed.replace(/,\s*$/, "") + "]";
        const parsed = JSON.parse(fixed);
        if (Array.isArray(parsed)) return parsed;
      } catch (e2) {}
    }
  }
  return [];
}

function normalizeDoc(doc, idx) {
  if (!doc) return null;
  if (typeof doc === "string") {
    return {
      name: doc.split("/").pop() || `File ${idx + 1}`,
      url: doc,
      type: "",
      size: 0,
      expiry: "",
    };
  }
  const url = doc.url || doc.fileUrl || doc.path || doc.data || doc.href || "";
  if (!url) return null;
  return {
    name: doc.name || doc.fileName || doc.title || `Document ${idx + 1}`,
    url,
    type: doc.type || doc.mimeType || doc.mime || "",
    size: doc.size || 0,
    expiry: doc.expiry || "",
  };
}

const fmtHM = (iso) => fmtTime(iso, "UTC");

const fmtShortDate = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return `${days[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
};

const extractUtcHHMM = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso).slice(11, 16);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(
    d.getUTCMinutes()
  ).padStart(2, "0")}`;
};

const getFlightNightBlockMinutes = (f) => {
  const a = f?.actual || {};
  if (a.nightMode === "block_sunset" && Number(a.night) > 0) {
    return Math.round(Number(a.night));
  }
  const baseStd = a.std || f?.std;
  const baseSta = a.sta || f?.sta;
  const bloffHHMM = extractUtcHHMM(baseStd);
  const blonHHMM = extractUtcHHMM(baseSta);
  if (bloffHHMM && blonHHMM) {
    return (
      calcBlockNightMinutes({
        depCode: f?.dep,
        arrCode: f?.arr,
        dateStr: String(baseStd || "").slice(0, 10),
        bloffHHMM,
        blonHHMM,
      })?.minutes || 0
    );
  }
  return Math.max(0, Math.round(Number(a.night) || 0));
};

const calcDuration = (std, sta) => {
  if (!std || !sta) return "—";
  const t1 = new Date(std).getTime();
  const t2 = new Date(sta).getTime();
  if (isNaN(t1) || isNaN(t2) || t2 <= t1) return "—";
  const mins = Math.round((t2 - t1) / 60000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
};

const getStatusColorHex = (status) => {
  const s = (status || "").toUpperCase();
  if (s === "CANCELLED") return "#ef4444";
  if (s === "ARRIVED") return "#22c55e";
  if (s === "DEPARTED" || s === "IN_FLIGHT") return "#3b82f6";
  if (s === "DELAYED") return "#f59e0b";
  return null;
};

const isFlightCompleted = (f) => {
  const a = f?.actual || {};
  return Boolean(a.std && a.sta && !a.cancelled && f?.status !== "CANCELLED");
};

export function CrewPortal({
  crew = [],
  flights = [],
  setFlights,
  reloadFlights,
  fleet = [],
  rawFleet,
  camoList: propCamoList,
  melList: propMelList,
  roles = [],
  settings = {},
  setSettings,
  onChangeGlobalTheme,
  previewCrewPortal = false,
  currentUser,
  users = [],
  setUsers,
  setSyncStatus,
  darkMode = false,
  setDarkMode,
  leave = [],
  setLeave,
  roster = [],
  setRoster,
  standby = [],
  training: propTraining,
  setTraining,
  auditLogs = [],
  loginHistory = [],
  onOpenTab,
  canSwitchToStandard = false,
  onSwitchToStandard,
  onChangeLangMode,
}) {
  const { user, setUser, logout } = useAuth();
  const targetUser = currentUser || user;
  const langMode = useLangMode();
  const lbl = useBiText();
  const isRtl = langMode !== "en";

  useEffect(() => {
    if (Array.isArray(roles) && roles.length > 0) {
      setGlobalRoles(roles);
    }
  }, [roles]);

  const [activeView, setActiveView] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);

  const handleSelectPortalLangMode = async (nextModeRaw) => {
    const nextMode = normalizeLangMode(nextModeRaw);
    if (typeof onChangeLangMode === "function") {
      await onChangeLangMode(nextMode);
    } else {
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem("aeroops.lang", JSON.stringify(nextMode));
          window.localStorage.setItem("aeroops.groundServices.lang", nextMode);
          window.localStorage.setItem("aeroops_gs_lang", nextMode);
        } catch {}
        document.documentElement.dir = nextMode === "en" ? "ltr" : "rtl";
        document.documentElement.lang = nextMode === "en" ? "en" : "ar";
        document.documentElement.dataset.langMode = nextMode;
        window.__AEROOPS_LANG_MODE = nextMode;
        window.dispatchEvent(
          new CustomEvent("aeroops:langModeChanged", { detail: nextMode })
        );
      }
      setSettings?.((prev) => ({ ...(prev || {}), languageMode: nextMode }));
      try {
        await settingsAPI.save({ languageMode: nextMode });
      } catch {}
    }
    showToast(
      nextMode === "ar"
        ? "✅ تم ضبط اللغة الافتراضية للمنظومة: العربية"
        : nextMode === "bi"
        ? "✅ تم ضبط اللغة الافتراضية: العربية + الإنجليزية معاً"
        : "✅ Default system language set: English",
      "success"
    );
  };

  /* ═══ Offline Network & Sync Outbox State ═══ */
  const [isOnline, setIsOnline] = useState(() => isNavigatorOnline());
  const [outboxItems, setOutboxItems] = useState(() => listOfflineOutbox());
  const [syncingOutbox, setSyncingOutbox] = useState(false);

  useEffect(() => {
    const syncNetworkState = () => setIsOnline(isNavigatorOnline());
    const refreshOutbox = () => setOutboxItems(listOfflineOutbox());
    const onOutboxSynced = () => {
      refreshOutbox();
      setJlPhotos(listJlPhotosSync());
      setFtlPhotos(listFtlPhotosSync());
      if (typeof reloadFlights === "function") {
        reloadFlights().catch(() => {});
      }
    };
    window.addEventListener("online", syncNetworkState);
    window.addEventListener("offline", syncNetworkState);
    window.addEventListener(OFFLINE_OUTBOX_EVENT, refreshOutbox);
    window.addEventListener(OFFLINE_SYNC_DONE_EVENT, onOutboxSynced);
    return () => {
      window.removeEventListener("online", syncNetworkState);
      window.removeEventListener("offline", syncNetworkState);
      window.removeEventListener(OFFLINE_OUTBOX_EVENT, refreshOutbox);
      window.removeEventListener(OFFLINE_SYNC_DONE_EVENT, onOutboxSynced);
    };
  }, [reloadFlights]);

  const handleManualOutboxSync = async () => {
    if (!isNavigatorOnline()) {
      showToast(
        lbl(
          "📵 لا يوجد اتصال بالإنترنت حالياً — تم حفظ التعديلات محلياً",
          "📵 Offline right now — edits remain safely queued locally"
        ),
        "warning"
      );
      return;
    }
    setSyncingOutbox(true);
    try {
      const res = await flushOfflineOutbox();
      setOutboxItems(listOfflineOutbox());
      setJlPhotos(listJlPhotosSync());
      setFtlPhotos(listFtlPhotosSync());
      if (typeof reloadFlights === "function") reloadFlights().catch(() => {});
      if (res?.synced > 0) {
        showToast(
          lbl(
            `✅ تمت مزامنة ${res.synced} عملية محفوظة أوفلاين بنجاح`,
            `✅ Synced ${res.synced} queued offline change(s)`
          ),
          "success"
        );
      } else {
        showToast(
          lbl("✓ جميع البيانات متزامنة ولا توجد عمليات معلقة", "✓ Everything is up to date"),
          "info"
        );
      }
    } finally {
      setSyncingOutbox(false);
    }
  };

  /* Top Management & General Manager Portal State */
  const [tmData, setTmData] = useState(() => {
    const c = readSheetCache("TopManagementData", null);
    return c && typeof c === "object" && Array.isArray(c.directives)
      ? c
      : { directives: [], approvals: [], strategicTargets: [], boardMemos: [] };
  });
  const [tmSalesData, setTmSalesData] = useState(() => {
    const c = readSheetCache("SalesData", null);
    return c && typeof c === "object" ? c : { trips: [], contracts: [] };
  });
  const [tmLeaveLocal, setTmLeaveLocal] = useState(() =>
    safeArray(leave).length > 0 ? leave : readSheetCache("Leave", [])
  );
  const [tmSubTab, setTmSubTab] = useState("approvals");
  const [tmNoteMap, setTmNoteMap] = useState({});
  const [tmShowDirectiveComposer, setTmShowDirectiveComposer] = useState(false);
  const [tmNewDirective, setTmNewDirective] = useState({
    titleAr: "",
    title: "",
    department: "All Departments",
    priority: "urgent",
    body: "",
  });

  useEffect(() => {
    if (Array.isArray(leave) && leave.length > 0) setTmLeaveLocal(leave);
  }, [leave]);

  useEffect(() => {
    let active = true;
    if (isNavigatorOnline()) {
      const hasTmCache = Boolean(readSheetCache("TopManagementData", null));
      const hasSalesCache = Boolean(readSheetCache("SalesData", null));
      if (!hasTmCache) {
        topManagementAPI
          .getData()
          .then((res) => {
            if (active && res && typeof res === "object") setTmData(res);
          })
          .catch(() => {});
      }
      if (!hasSalesCache) {
        salesAPI
          .getSalesData()
          .then((res) => {
            if (active && res && typeof res === "object") setTmSalesData(res);
          })
          .catch(() => {});
      }
      if (safeArray(leave).length === 0) {
        leaveAPI
          .list()
          .then((res) => {
            if (active && Array.isArray(res)) setTmLeaveLocal(res);
          })
          .catch(() => {});
      }
      if (safeArray(roster).length === 0 && typeof setRoster === "function") {
        rosterAPI
          .list()
          .then((res) => {
            if (active && Array.isArray(res)) setRoster(res);
          })
          .catch(() => {});
      }
    }
    const onTmUpdate = (e) => {
      if (e?.detail && typeof e.detail === "object") setTmData(e.detail);
    };
    window.addEventListener("aeroops:top-management-updated", onTmUpdate);
    return () => {
      active = false;
      window.removeEventListener("aeroops:top-management-updated", onTmUpdate);
    };
  }, []);

  /* Calendar state */
  const [selectedDateForCalendar, setSelectedDateForCalendar] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [selectedFlight, setSelectedFlight] = useState(null);
  const [briefModalOpen, setBriefModalOpen] = useState(false);
  const [handlingCatalog, setHandlingCatalog] = useState(() => loadHandlingCompaniesSync());
  const [schedulePhotoTab, setSchedulePhotoTab] = useState(null); // null | "jl" | "ftl"
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [airportDirectoryOpen, setAirportDirectoryOpen] = useState(false);
  const [voiceAiOpen, setVoiceAiOpen] = useState(false);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [airportCardTarget, setAirportCardTarget] = useState(null);
  const [bioBinding, setBioBinding] = useState(() => getLocalBiometricBinding());
  const [bioServerStatus, setBioServerStatus] = useState(null);
  const [bioBusy, setBioBusy] = useState(false);
  const bioSupported = useMemo(() => isWebAuthnSupported(), []);
  const scheduleDetailRef = React.useRef(null);

  useEffect(() => {
    const onHandlersUpdated = (e) => {
      if (Array.isArray(e?.detail)) setHandlingCatalog(e.detail);
      else setHandlingCatalog(loadHandlingCompaniesSync());
    };
    window.addEventListener("aeroops:handlingCompaniesUpdated", onHandlersUpdated);
    if (isNavigatorOnline()) {
      fetchHandlingCompanies()
        .then((list) => {
          if (Array.isArray(list)) setHandlingCatalog(list);
        })
        .catch(() => {});
    }
    return () => window.removeEventListener("aeroops:handlingCompaniesUpdated", onHandlersUpdated);
  }, []);

  useEffect(() => {
    if ((activeView === "schedule" || selectedFlight) && isNavigatorOnline()) {
      fetchHandlingCompanies()
        .then((list) => {
          if (Array.isArray(list)) setHandlingCatalog(list);
        })
        .catch(() => {});
    }
  }, [activeView, selectedFlight]);

  useEffect(() => {
    if (Array.isArray(flights) && flights.length > 0 && isNavigatorOnline()) {
      precacheFlightDocumentsOffline(flights).catch(() => {});
    }
  }, [flights]);

  const { firebaseUser, authReady, signInWithGoogle } = useFirebase();

  /* Notification state */
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [reportsCenterOpen, setReportsCenterOpen] = useState(false);
  const [portalMessages, setPortalMessages] = useState(() => messagesAPI.getCached());
  const [portalIncidentReports, setPortalIncidentReports] = useState(() => incidentReportsAPI.getCached());
  const [syncingNotifs, setSyncingNotifs] = useState(false);

  useEffect(() => {
    messagesAPI.list().then((list) => {
      if (Array.isArray(list)) setPortalMessages(list);
    }).catch(() => {});
    const onMsgUpdated = () => setPortalMessages(messagesAPI.getCached());
    window.addEventListener("aeroops:messagesUpdated", onMsgUpdated);
    return () => window.removeEventListener("aeroops:messagesUpdated", onMsgUpdated);
  }, []);

  useEffect(() => {
    const isOfficer =
      checkPerm(targetUser, "portal.reports_admin") || checkPerm(targetUser, "*");
    if (!isOfficer) return;
    incidentReportsAPI.list().then((list) => {
      if (Array.isArray(list)) setPortalIncidentReports(list);
    }).catch(() => {});
    const onRptUpdated = () => setPortalIncidentReports(incidentReportsAPI.getCached());
    window.addEventListener("aeroops:incidentReportsUpdated", onRptUpdated);
    return () => window.removeEventListener("aeroops:incidentReportsUpdated", onRptUpdated);
  }, [targetUser]);
  const [notifPerm, setNotifPerm] = useState(() =>
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "unsupported"
  );
  const [floatingAlert, setFloatingAlert] = useState(null);
  const floatingAlertTimerRef = React.useRef(null);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const seenUnreadIdsRef = React.useRef(new Set());
  const initialNotifToastShownRef = React.useRef(false);

  const isIos = useMemo(() => {
    if (typeof window === "undefined" || typeof navigator === "undefined") return false;
    return (
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
    );
  }, []);

  const isStandalone = useMemo(() => {
    if (typeof window === "undefined") return false;
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true
    );
  }, []);

  const triggerFloatingAlert = (notif) => {
    if (!notif) return;
    if (floatingAlertTimerRef.current) {
      clearTimeout(floatingAlertTimerRef.current);
    }
    setFloatingAlert(notif);
    floatingAlertTimerRef.current = setTimeout(() => {
      setFloatingAlert(null);
    }, 10000);
  };

  const handleEnableLockscreenNotifs = async () => {
    const res = await requestBrowserNotificationPermission();
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotifPerm(Notification.permission);
    }
    if (res === "granted") {
      showToast(
        lbl(
          "✅ تم تفعيل إشعارات الهاتف والشاشة المقفلة بنجاح!",
          "✅ Mobile & lock screen notifications enabled!"
        ),
        "success"
      );
    } else if (res === "denied") {
      showToast(
        lbl(
          "⚠️ إذن الإشعارات محظور. يرجى السماح به من إعدادات المتصفح/الهاتف",
          "⚠️ Notification permission denied in browser settings"
        ),
        "warning"
      );
    }
  };

  const handleTestLockscreenNotif = async (delaySeconds = 0) => {
    if (delaySeconds > 0) {
      showToast(
        lbl(
          `⏳ سيتم إرسال الإشعار بعد ${delaySeconds} ثوانٍ. اقفل شاشة هاتفك الآن لتجربته!`,
          `⏳ Notification sending in ${delaySeconds}s. Lock your phone screen now!`
        ),
        "info"
      );
      setTimeout(async () => {
        await triggerLockscreenNotification({
          title: lbl("📲 تجربة إشعار الشاشة المقفلة", "📲 Lock Screen Test Alert"),
          body: lbl(
            "نجاح! يظهر الإشعار بنجاح على شاشة هاتفك المقفلة مع التنبيه الصوتي والاهتزاز.",
            "Success! Notification appears on your lock screen with sound and vibration."
          ),
          category: "test",
        });
      }, delaySeconds * 1000);
      return;
    }

    const res = await triggerLockscreenNotification({
      title: lbl("📲 تجربة إشعار الشاشة المقفلة", "📲 Lock Screen Test Alert"),
      body: lbl(
        "الإشعارات تعمل بنجاح! ستصلك الرحلات والتحديثات مباشرة على الهاتف حتى أثناء قفل الشاشة.",
        "Notifications working! Updates will appear directly on your phone lock screen."
      ),
      category: "test",
    });

    if (res?.success) {
      showToast(
        lbl("🔔 تم إرسال إشعار التجربة لهاتفك بنجاح!", "🔔 Test notification dispatched!"),
        "success"
      );
    } else if (res?.reason === "unsupported") {
      showToast(
        lbl(
          "⚠️ متصفحك الحالي لا يدعم إشعارات النظام مباشرة.",
          "⚠️ Notifications not supported on this browser."
        ),
        "warning"
      );
    } else if (res?.reason === "permission_not_granted") {
      showToast(
        lbl(
          "⚠️ إذن الإشعارات لم يتم منحه بعد. انقر على تفعيل الإشعارات أولاً.",
          "⚠️ Notification permission is not granted yet."
        ),
        "warning"
      );
    } else {
      showToast(
        lbl(
          "⚠️ تعذر إرسال الإشعار. تأكد من تفعيل إشعارات التطبيق في إعدادات الهاتف.",
          "⚠️ Could not display notification. Check phone settings."
        ),
        "warning"
      );
    }
  };

  /* File preview */
  const [previewDoc, setPreviewDoc] = useState(null);

  /* My Aircraft Status state */
  const [camoData, setCamoData] = useState(() => safeArray(propCamoList));
  const [melData, setMelData] = useState(() => safeArray(propMelList));
  const [fleetLocal, setFleetLocal] = useState([]);
  const [camoLoading, setCamoLoading] = useState(false);
  const [aircraftStatusFilter, setAircraftStatusFilter] = useState("all");

  /* Reports / Completed Flights state */
  const [editingCompletedFlight, setEditingCompletedFlight] = useState(null);
  const resolvedTraining = useMemo(
    () =>
      Array.isArray(propTraining) && propTraining.length > 0
        ? propTraining
        : readSheetCache("Training", []),
    [propTraining]
  );
  const [formsHubFlightId, setFormsHubFlightId] = useState(null);
  const [jlSearch, setJlSearch] = useState("");
  const [jlFilterMode, setJlFilterMode] = useState("all");
  const [jlShowAllArchive, setJlShowAllArchive] = useState(false);
  const [crewPortalSearch, setCrewPortalSearch] = useState("");
  const [crewPortalPositionFilter, setCrewPortalPositionFilter] = useState("");
  const [expandedCrewPortalId, setExpandedCrewPortalId] = useState(null);
  const [fleetPortalSearch, setFleetPortalSearch] = useState("");
  const [expandedFleetPortalReg, setExpandedFleetPortalReg] = useState(null);

  /* Journey Log & FTL Photo Capture & Crew Portal Archive */
  const resolveJlPhotoSetting = () => {
    if (typeof settings?.enableScheduleJlPhoto === "boolean") {
      return settings.enableScheduleJlPhoto;
    }
    if (typeof settings?.tabPreferences?.__enableScheduleJlPhoto === "boolean") {
      return settings.tabPreferences.__enableScheduleJlPhoto;
    }
    try {
      return localStorage.getItem("aeroops.enableScheduleJlPhoto") !== "false";
    } catch {
      return true;
    }
  };
  const [enableScheduleJlPhoto, setEnableScheduleJlPhoto] = useState(resolveJlPhotoSetting);
  const [jlPhotos, setJlPhotos] = useState(() => listJlPhotosSync());
  const [jlPhotoUploading, setJlPhotoUploading] = useState(false);
  const [jlPhotoTflInput, setJlPhotoTflInput] = useState("");
  const [jlPhotoNotesInput, setJlPhotoNotesInput] = useState("");
  const modalCameraInputRef = React.useRef(null);
  const modalGalleryInputRef = React.useRef(null);

  const [ftlPhotos, setFtlPhotos] = useState(() => listFtlPhotosSync());
  const [ftlPhotoUploading, setFtlPhotoUploading] = useState(false);
  const [ftlPhotoRefInput, setFtlPhotoRefInput] = useState("");
  const [ftlPhotoNotesInput, setFtlPhotoNotesInput] = useState("");
  const modalFtlCameraInputRef = React.useRef(null);
  const modalFtlGalleryInputRef = React.useRef(null);
  const [scannerTarget, setScannerTarget] = useState(null);

  useEffect(() => {
    setEnableScheduleJlPhoto(resolveJlPhotoSetting());
  }, [settings?.enableScheduleJlPhoto, settings?.tabPreferences]);

  useEffect(() => {
    const syncPrefs = () => setEnableScheduleJlPhoto(resolveJlPhotoSetting());
    const syncPhotos = () => setJlPhotos(listJlPhotosSync());
    const syncFtl = () => setFtlPhotos(listFtlPhotosSync());
    window.addEventListener("aeroops:prefsChanged", syncPrefs);
    window.addEventListener(JL_PHOTOS_EVENT, syncPhotos);
    window.addEventListener(FTL_PHOTOS_EVENT, syncFtl);
    if (isNavigatorOnline()) {
      fetchJlPhotos()
        .then((list) => {
          if (Array.isArray(list)) setJlPhotos(list);
        })
        .catch(() => {});
      fetchFtlPhotos()
        .then((list) => {
          if (Array.isArray(list)) setFtlPhotos(list);
        })
        .catch(() => {});
    }
    return () => {
      window.removeEventListener("aeroops:prefsChanged", syncPrefs);
      window.removeEventListener(JL_PHOTOS_EVENT, syncPhotos);
      window.removeEventListener(FTL_PHOTOS_EVENT, syncFtl);
    };
  }, []);

  const jlPhotoCountsByFlight = useMemo(() => {
    const counts = {};
    (jlPhotos || []).forEach((p) => {
      if (p?.flightId) {
        const k = String(p.flightId);
        counts[k] = (counts[k] || 0) + 1;
      }
    });
    return counts;
  }, [jlPhotos]);

  const ftlPhotoCountsByFlight = useMemo(() => {
    const counts = {};
    (ftlPhotos || []).forEach((p) => {
      if (p?.flightId) {
        const k = String(p.flightId);
        counts[k] = (counts[k] || 0) + 1;
      }
    });
    return counts;
  }, [ftlPhotos]);

  const handleCaptureOrUploadJlPhoto = async (
    targetFlight,
    file,
    { tflNo = "", notes = "" } = {}
  ) => {
    if (!file) return;
    if (!targetFlight) {
      showToast(
        lbl("⚠️ يرجى تحديد الرحلة أولاً", "⚠️ Please select a flight first"),
        "warning"
      );
      return;
    }
    setJlPhotoUploading(true);
    try {
      const saved = await saveJlPhoto({
        flight: targetFlight,
        file,
        tflNo,
        notes,
        uploadedBy:
          myCrewData?.fullName ||
          targetUser?.fullName ||
          targetUser?.username ||
          "Crew",
        uploadedById: targetUser?.id || "",
        crewId: myCrewData?.id || "",
      });
      setJlPhotos(listJlPhotosSync());
      setJlPhotoTflInput("");
      setJlPhotoNotesInput("");
      showToast(
        saved?.isLocalFallback
          ? lbl(
              "📸 تم حفظ صورة الجورني لوق محلياً في بوابة الطاقم",
              "📸 Journey Log photo saved locally in Crew Portal"
            )
          : lbl(
              "✅ تم تصوير وحفظ الجورني لوق في بوابة الطاقم بنجاح",
              "✅ Journey Log photo captured and saved in Crew Portal"
            ),
        "success"
      );
    } catch (err) {
      showToast(
        "❌ " +
          lbl("فشل حفظ صورة الجورني لوق: ", "Failed saving JL photo: ") +
          (err?.message || ""),
        "error"
      );
    } finally {
      setJlPhotoUploading(false);
    }
  };

  const handleDeleteJlPhoto = async (photoId) => {
    const ok = await confirmAction(
      lbl("هل تريد حذف صورة الجورني لوق من الأرشيف؟", "Delete this Journey Log photo?")
    );
    if (!ok) return;
    await deleteJlPhoto(photoId);
    setJlPhotos(listJlPhotosSync());
    showToast(lbl("🗑️ تم حذف الصورة", "🗑️ Photo removed"), "info");
  };

  const handleCaptureOrUploadFtlPhoto = async (
    targetFlight,
    file,
    { ftlRef = "", notes = "" } = {}
  ) => {
    if (!file) return;
    if (!targetFlight) {
      showToast(
        lbl("⚠️ يرجى تحديد الرحلة أولاً", "⚠️ Please select a flight first"),
        "warning"
      );
      return;
    }
    setFtlPhotoUploading(true);
    try {
      const saved = await saveFtlPhoto({
        flight: targetFlight,
        file,
        ftlRef,
        notes,
        uploadedBy:
          myCrewData?.fullName ||
          targetUser?.fullName ||
          targetUser?.username ||
          "Crew",
        uploadedById: targetUser?.id || "",
        crewId: myCrewData?.id || "",
      });
      setFtlPhotos(listFtlPhotosSync());
      setFtlPhotoRefInput("");
      setFtlPhotoNotesInput("");
      showToast(
        saved?.isLocalFallback
          ? lbl(
              "📸 تم حفظ صورة TFL محلياً وإرفاقها بالرحلة",
              "📸 TFL photo saved locally & linked to flight"
            )
          : lbl(
              "✅ تم تصوير وحفظ صورة TFL وإرفاقها بالرحلة بنجاح",
              "✅ TFL photo captured & attached to flight"
            ),
        "success"
      );
    } catch (err) {
      showToast(
        "❌ " +
          lbl("فشل حفظ صورة TFL: ", "Failed saving TFL photo: ") +
          (err?.message || ""),
        "error"
      );
    } finally {
      setFtlPhotoUploading(false);
    }
  };

  const handleDeleteFtlPhoto = async (photoId) => {
    const ok = await confirmAction(
      lbl("هل تريد حذف صورة TFL؟", "Delete this TFL photo?")
    );
    if (!ok) return;
    await deleteFtlPhoto(photoId);
    setFtlPhotos(listFtlPhotosSync());
    showToast(lbl("🗑️ تم حذف صورة TFL", "🗑️ TFL photo removed"), "info");
  };

  /* ═══ Personal Password Change (Current Member Only) ═══ */
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswordText, setShowPasswordText] = useState(false);
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdError, setPwdError] = useState("");

  const resolveOwnUserFromList = (list, refUser) => {
    if (!refUser || !Array.isArray(list) || list.length === 0) return null;
    if (refUser.id) {
      const byId = list.find((u) => String(u.id) === String(refUser.id));
      if (byId) return byId;
    }
    const uName = String(refUser.username || "").trim().toLowerCase();
    if (uName) {
      const byUsername = list.find(
        (u) => String(u.username || "").trim().toLowerCase() === uName
      );
      if (byUsername) return byUsername;
    }
    const uEmail = String(refUser.email || "").trim().toLowerCase();
    if (uEmail) {
      const byEmail = list.find(
        (u) => String(u.email || "").trim().toLowerCase() === uEmail
      );
      if (byEmail) return byEmail;
    }
    return null;
  };

  const myOwnUserObj = useMemo(() => {
    if (!targetUser) return null;
    const list =
      Array.isArray(users) && users.length > 0
        ? users
        : readSheetCache("Users", []);
    const matched = resolveOwnUserFromList(list, targetUser);
    if (matched) return matched;
    return targetUser.id ? targetUser : null;
  }, [users, targetUser]);

  const hasExistingPassword = Boolean(
    String(myOwnUserObj?.password ?? "").trim()
  );

  const openMyPasswordModal = () => {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowPasswordText(false);
    setPwdError("");
    setPasswordModalOpen(true);
  };

  const handleSavePassword = async (e) => {
    e?.preventDefault();
    if (pwdSaving) return;
    setPwdError("");

    if (!targetUser) {
      setPwdError(
        lbl(
          "يجب تسجيل الدخول لتغيير كلمة المرور",
          "You must be signed in to change your password"
        )
      );
      return;
    }

    const cleanPwd = String(newPassword || "").trim();
    if (!cleanPwd || cleanPwd.length < 4) {
      setPwdError(
        lbl(
          "يجب أن تتكون كلمة المرور الجديدة من 4 أحرف أو أرقام على الأقل",
          "New password must be at least 4 characters"
        )
      );
      return;
    }
    if (cleanPwd !== String(confirmPassword || "").trim()) {
      setPwdError(
        lbl(
          "كلمة المرور الجديدة وتأكيدها غير متطابقين",
          "New password and confirmation do not match"
        )
      );
      return;
    }

    setPwdSaving(true);
    setSyncStatus?.("syncing");
    try {
      const localList =
        Array.isArray(users) && users.length > 0
          ? users
          : readSheetCache("Users", []);
      let resolvedUser = resolveOwnUserFromList(localList, targetUser);

      if (!resolvedUser) {
        const freshList = await usersAPI.list().catch(() => []);
        resolvedUser = resolveOwnUserFromList(freshList, targetUser);
      }

      if (!resolvedUser || !resolvedUser.id) {
        setPwdError(
          lbl(
            "تعذر العثور على حسابك في سجل المستخدمين",
            "Could not locate your account record"
          )
        );
        setSyncStatus?.("synced");
        return;
      }

      const storedPass = String(resolvedUser.password ?? "");
      if (storedPass.trim().length > 0) {
        const curInput = String(currentPassword ?? "");
        if (curInput !== storedPass && curInput.trim() !== storedPass.trim()) {
          setPwdError(
            lbl("كلمة المرور الحالية غير صحيحة", "Current password is incorrect")
          );
          setSyncStatus?.("synced");
          return;
        }
      }

      const updatedUser = {
        ...resolvedUser,
        password: cleanPwd,
      };
      await usersAPI.update(resolvedUser.id, updatedUser);

      if (typeof setUsers === "function") {
        setUsers((prev) =>
          (prev || []).map((u) =>
            String(u.id) === String(resolvedUser.id)
              ? { ...u, password: cleanPwd }
              : u
          )
        );
      }

      if (
        typeof setUser === "function" &&
        user &&
        (String(user.id) === String(resolvedUser.id) ||
          (user.username &&
            resolvedUser.username &&
            String(user.username).trim().toLowerCase() ===
              String(resolvedUser.username).trim().toLowerCase()))
      ) {
        setUser({ ...user, password: cleanPwd });
      }

      logSafe(
        targetUser,
        "UPDATE_PASSWORD",
        "Users",
        resolvedUser.id,
        `Self-service password updated: ${
          resolvedUser.username || resolvedUser.fullName
        }`,
        {}
      );

      setSyncStatus?.("synced");
      showToast(
        lbl(
          "تم تحديث كلمة المرور الخاصة بك بنجاح",
          "Your password has been updated successfully"
        ),
        "success"
      );
      setPasswordModalOpen(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswordText(false);
    } catch (err) {
      setPwdError(
        err?.message || lbl("فشل تحديث كلمة المرور", "Failed to update password")
      );
      setSyncStatus?.("error");
    } finally {
      setPwdSaving(false);
    }
  };

  /* ═══ Unified Theme (System & Crew Portal) ═══ */
  const unifiedThemeId =
    settings?.globalTheme || settings?.portalTheme || DEFAULT_GLOBAL_THEME;
  const themeData = getGlobalTheme(unifiedThemeId);
  const activeVars =
    darkMode && Object.keys(themeData.darkVars || {}).length > 0
      ? { ...themeData.vars, ...themeData.darkVars }
      : themeData.vars;
  const isDarkSurface = Boolean(darkMode || unifiedThemeId === "navyGold");

  const portalThemesList = useMemo(() => {
    const seen = new Set();
    const list = [];
    Object.values(GLOBAL_THEMES).forEach((thm) => {
      if (thm?.id && !seen.has(thm.id)) {
        seen.add(thm.id);
        list.push(thm);
      }
    });
    return list;
  }, []);

  const handlePortalSelectTheme = (themeId) => {
    if (typeof onChangeGlobalTheme === "function") {
      onChangeGlobalTheme(themeId);
      return;
    }
    const thm = getGlobalTheme(themeId);
    const resolvedId = thm?.id || themeId;
    setSettings?.((prev) => ({
      ...(prev || {}),
      globalTheme: resolvedId,
      portalTheme: resolvedId,
    }));
    try {
      localStorage.setItem("aeroops.activeTheme", resolvedId);
    } catch {}
    settingsAPI.save({ globalTheme: resolvedId, portalTheme: resolvedId }).catch(() => {});
  };

  const THEME = {
    bg: activeVars["--bg-app"],
    header: activeVars["--bg-header"],
    card: activeVars["--bg-card"],
    surfaceSubtle: isDarkSurface
      ? "rgba(255, 255, 255, 0.06)"
      : "rgba(15, 23, 42, 0.04)",
    hoverBg: isDarkSurface
      ? "rgba(255, 255, 255, 0.08)"
      : "rgba(15, 23, 42, 0.06)",
    border: activeVars["--brand-primary"],
    borderLight: activeVars["--border-default"],
    text: activeVars["--text-primary"],
    textMuted: activeVars["--text-muted"],
    accent: activeVars["--brand-primary"],
    accentHover: activeVars["--brand-primary-hover"],
    danger: "#ef4444",
    success: "#22c55e",
    warning: "#f59e0b",
    info: activeVars["--brand-accent"],
    gradient: activeVars["--brand-gradient"],
  };

  /* My Hours filter */
  const [hoursFromDate, setHoursFromDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [hoursToDate, setHoursToDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  useEffect(() => {
    if (!selectedFlight) {
      setBriefModalOpen(false);
      return;
    }
    const onKey = (e) => {
      if (e.key === "Escape") {
        if (briefModalOpen) setBriefModalOpen(false);
        else setSelectedFlight(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedFlight, briefModalOpen]);

  useEffect(() => {
    if (!previewDoc) return;
    const onKey = (e) => {
      if (e.key === "Escape") setPreviewDoc(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewDoc]);

  useEffect(() => {
    if (!passwordModalOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape" && !pwdSaving) setPasswordModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [passwordModalOpen, pwdSaving]);

  /* ═══ Resolve User & Crew Record ═══ */
  const foundCrew = useMemo(() => {
    if (!Array.isArray(crew) || crew.length === 0) return null;
    if (targetUser?.crewId) {
      const byId = crew.find((c) => String(c.id) === String(targetUser.crewId));
      if (byId) return byId;
    }
    const uEmail = String(targetUser?.email || "").trim().toLowerCase();
    if (uEmail) {
      const byEmail = crew.find(
        (c) => String(c.email || "").trim().toLowerCase() === uEmail
      );
      if (byEmail) return byEmail;
    }
    const uName = String(targetUser?.username || "").trim().toLowerCase();
    if (uName) {
      const byEmp = crew.find(
        (c) => String(c.empNo || "").trim().toLowerCase() === uName
      );
      if (byEmp) return byEmp;
    }
    const fName = String(targetUser?.fullName || "").trim().toLowerCase();
    if (fName) {
      const byFull = crew.find(
        (c) => String(c.fullName || "").trim().toLowerCase() === fName
      );
      if (byFull) return byFull;
    }
    return null;
  }, [crew, targetUser]);

  const myCrewData = previewCrewPortal
    ? crew[0] || { fullName: "Preview Mode" }
    : foundCrew || {
        fullName: targetUser?.fullName || "User",
        role: targetUser?.role || "Crew Member",
      };

  const resolvedCrewUser = useMemo(() => {
    return resolveCrewHonorificAndPosition(myCrewData, targetUser, isRtl);
  }, [myCrewData, targetUser, isRtl]);

  /* ═══ Per-Icon Crew Portal Permissions ═══ */
  const portalPerms = useMemo(() => {
    void roles;
    const accessMode = getUserAccessMode(targetUser);
    const hasExplicitPortalGrant =
      accessMode === USER_ACCESS_MODES.PORTAL_ONLY ||
      accessMode === USER_ACCESS_MODES.MOBILE_PORTAL ||
      accessMode === USER_ACCESS_MODES.BOTH;
    const effectiveList = getUserPermissions(targetUser);
    const hasAnyPortalKey =
      effectiveList.includes("*") ||
      effectiveList.some(
        (p) =>
          typeof p === "string" &&
          p.startsWith("portal.") &&
          !p.startsWith("portal._")
      );
    const useStandardFallback = hasExplicitPortalGrant && !hasAnyPortalKey;
    const hasLink = !!(foundCrew?.id || targetUser?.crewId || user?.crewId);

    return {
      canSeeSchedule:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.schedule") ||
        checkPerm(targetUser, "portal.schedule_view_all") ||
        useStandardFallback,
      canViewAllSchedule: Boolean(checkPerm(targetUser, "portal.schedule_view_all")),
      canSeeMyRoster:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.my_roster") ||
        (useStandardFallback &&
          (hasLink || checkPerm(targetUser, "roster.view") || true)),
      canViewAllRoster: Boolean(
        checkPerm(targetUser, "portal.my_roster_view_all")
      ),
      canSeeCompletedFlights:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.completed_flights") ||
        (useStandardFallback &&
          (checkPerm(targetUser, "schedule.view") ||
            checkPerm(targetUser, "reports.view") ||
            true)),
      canSeeCatering:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.catering") ||
        (useStandardFallback && checkPerm(targetUser, "catering.view")),
      canSeeAircraft:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.aircraft_status") ||
        (useStandardFallback &&
          (checkPerm(targetUser, "fleet.view") ||
            checkPerm(targetUser, "camo.view") ||
            true)),
      canSeeLoadsheet:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.loadsheet") ||
        (useStandardFallback &&
          (checkPerm(targetUser, "loadsheet.view") ||
            checkPerm(targetUser, "fleet.view") ||
            hasLink)),
      canSeePerformance:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.performance") ||
        (useStandardFallback &&
          (checkPerm(targetUser, "portal.loadsheet") ||
            checkPerm(targetUser, "loadsheet.view") ||
            checkPerm(targetUser, "fleet.view") ||
            hasLink)),
      canSeeCerts:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.certificates") ||
        (useStandardFallback &&
          (hasLink || checkPerm(targetUser, "crew.view"))),
      canSeeFTL:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.ftl") ||
        (useStandardFallback &&
          (hasLink || checkPerm(targetUser, "ftl.view"))),
      canSeeManuals:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.manuals") ||
        (useStandardFallback &&
          (checkPerm(targetUser, "manuals.view") || true)),
      canSeeHours:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.hours") ||
        (useStandardFallback &&
          (hasLink || checkPerm(targetUser, "reports.view"))),
      canSeeOperations:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.operations") ||
        checkPerm(targetUser, "portal.operations_manage") ||
        (useStandardFallback &&
          (checkPerm(targetUser, "schedule.create") ||
            checkPerm(targetUser, "schedule.edit"))),
      canManageOperations:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.operations_manage") ||
        checkPerm(targetUser, "schedule.create") ||
        checkPerm(targetUser, "schedule.edit"),
      canSeeFlightForms:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.flight_forms") ||
        checkPerm(targetUser, "portal.flight_forms_download") ||
        (useStandardFallback &&
          (checkPerm(targetUser, "forms.view") ||
            checkPerm(targetUser, "schedule.view") ||
            true)),
      canSeeGroundServices:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.ground_services") ||
        checkPerm(targetUser, "portal.ground_services_manage") ||
        checkPerm(targetUser, "portal.ground_services_manager") ||
        (useStandardFallback &&
          (checkPerm(targetUser, "schedule.edit") ||
            checkPerm(targetUser, "schedule.view"))),
      canManageGroundServices:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.ground_services_manage") ||
        checkPerm(targetUser, "portal.operations_manage") ||
        checkPerm(targetUser, "schedule.edit"),
      canViewGroundServicesDashboard:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.ground_services_manager") ||
        checkPerm(targetUser, "portal.ground_services_manage") ||
        checkPerm(targetUser, "reports.view_all") ||
        checkPerm(targetUser, "schedule.edit"),
      canReceiveGroundServicesNotify:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.ground_services_notify") ||
        checkPerm(targetUser, "portal.ground_services_manager") ||
        checkPerm(targetUser, "portal.ground_services_manage"),
      canSeeJourneyLog:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.journey_log") ||
        checkPerm(targetUser, "portal.completed_flights_edit") ||
        (useStandardFallback &&
          (checkPerm(targetUser, "schedule.edit") ||
            checkPerm(targetUser, "schedule.jl_edit"))),
      canSeeTopManagement:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.top_management") ||
        (useStandardFallback && checkPerm(targetUser, "top_management.view")),
      canManageGmApprovals:
        previewCrewPortal || checkPerm(targetUser, "top_management.approvals_manage"),
      canManageGmDirectives:
        previewCrewPortal || checkPerm(targetUser, "top_management.directives_manage"),
      canViewAllCompleted:
        previewCrewPortal ||
        checkPerm(targetUser, "reports.view_all") ||
        checkPerm(targetUser, "schedule.edit") ||
        checkPerm(targetUser, "portal.operations_manage") ||
        !foundCrew?.id,
      canEditCompleted:
        previewCrewPortal ||
        checkPerm(targetUser, "schedule.edit") ||
        checkPerm(targetUser, "schedule.jl_edit") ||
        checkPerm(targetUser, "portal.completed_flights_edit") ||
        checkPerm(targetUser, "portal.journey_log"),
      canExportCompletedStamp:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.print_with_stamp") ||
        (useStandardFallback && checkPerm(targetUser, "reports.print_with_stamp")),
      canExportCompletedNoStamp:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.print_without_stamp") ||
        (useStandardFallback &&
          (checkPerm(targetUser, "reports.print_without_stamp") ||
            checkPerm(targetUser, "reports.view") ||
            true)),
      canExportCompletedPdf:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.print_with_stamp") ||
        checkPerm(targetUser, "portal.print_without_stamp") ||
        useStandardFallback,
      canCateringCreate:
        previewCrewPortal || checkPerm(targetUser, "catering.create"),
      canCateringEdit:
        previewCrewPortal || checkPerm(targetUser, "catering.edit"),
      canCateringDelete:
        previewCrewPortal || checkPerm(targetUser, "catering.delete"),
      canSeeNotifications:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.notifications") ||
        checkPerm(targetUser, "notifications.all") ||
        NOTIFICATION_DEPARTMENTS.some((d) => checkPerm(targetUser, d.perm)),
      canSeeQuality:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.quality") ||
        checkPerm(targetUser, "quality.view") ||
        useStandardFallback,
      canSeeTraining:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.training") ||
        checkPerm(targetUser, "training.view") ||
        useStandardFallback,
      canSeeMessages: true,
      isMessagesAdmin:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.messages_admin") ||
        checkPerm(targetUser, "*"),
      canSeeReports: true,
      isReportsOfficer:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.reports_admin") ||
        checkPerm(targetUser, "*"),
      canToggleTheme:
        previewCrewPortal || checkPerm(targetUser, "portal.dark_mode"),
      canSeeDirectory:
        previewCrewPortal || checkPerm(targetUser, "portal.contacts"),
      canSeeAirportDirectory:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.airport_directory") ||
        checkPerm(targetUser, "portal.contacts") ||
        useStandardFallback,
      canSeeQrConnect:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.qr_login") ||
        useStandardFallback,
      canSeeSettingsDrawer:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.settings") ||
        checkPerm(targetUser, "portal.dark_mode") ||
        checkPerm(targetUser, "portal.biometric_login") ||
        useStandardFallback,
      canManageBiometric:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.biometric_login") ||
        checkPerm(targetUser, "security.biometric_manage") ||
        useStandardFallback,
      canSeeCrew:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.crew") ||
        checkPerm(targetUser, "portal.crew_download") ||
        (useStandardFallback && checkPerm(targetUser, "crew.view")),
      canDownloadCrewDocs:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.crew_download") ||
        checkPerm(targetUser, "crew.docs_download"),
      canSeeFleet:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.fleet") ||
        checkPerm(targetUser, "portal.fleet_download") ||
        (useStandardFallback &&
          (checkPerm(targetUser, "fleet.view") || checkPerm(targetUser, "camo.view"))),
      canDownloadFleetDocs:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.fleet_download") ||
        checkPerm(targetUser, "fleet.docs_download"),
      canUseVoiceAi:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.voice_ai") ||
        checkPerm(targetUser, "*"),
      canVoiceCrew:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.voice_ai_crew") ||
        checkPerm(targetUser, "*"),
      canVoiceWeather:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.voice_ai_weather") ||
        checkPerm(targetUser, "*"),
      canVoiceDispatch:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.voice_ai_dispatch") ||
        checkPerm(targetUser, "*"),
      canVoiceHandling:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.voice_ai_handling") ||
        checkPerm(targetUser, "*"),
      canVoiceFtl:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.voice_ai_ftl") ||
        checkPerm(targetUser, "*"),
      canVoiceForms:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.voice_ai_forms") ||
        checkPerm(targetUser, "*"),
      canVoiceFormsDownload:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.flight_forms_download") ||
        checkPerm(targetUser, "portal.print_with_stamp") ||
        checkPerm(targetUser, "portal.print_without_stamp") ||
        checkPerm(targetUser, "*"),
      canVoiceFormsWhatsApp:
        previewCrewPortal ||
        checkPerm(targetUser, "portal.whatsapp_schedule") ||
        checkPerm(targetUser, "portal.flight_forms_download") ||
        checkPerm(targetUser, "portal.voice_ai_dispatch") ||
        checkPerm(targetUser, "*"),
    };
  }, [previewCrewPortal, targetUser, roles, foundCrew?.id, user?.crewId]);

  const {
    canSeeSchedule,
    canViewAllSchedule,
    canSeeMyRoster,
    canViewAllRoster,
    canSeeCompletedFlights,
    canSeeCatering,
    canSeeAircraft,
    canSeeLoadsheet,
    canSeePerformance,
    canSeeCerts,
    canSeeFTL,
    canSeeManuals,
    canSeeHours,
    canSeeOperations,
    canManageOperations,
    canSeeFlightForms,
    canSeeGroundServices,
    canManageGroundServices,
    canSeeQuality,
    canSeeTraining,
    canSeeMessages,
    isMessagesAdmin,
    canSeeReports,
    isReportsOfficer,
    canViewGroundServicesDashboard,
    canReceiveGroundServicesNotify,
    canSeeJourneyLog,
    canSeeTopManagement,
    canManageGmApprovals,
    canManageGmDirectives,
    canViewAllCompleted,
    canEditCompleted,
    canExportCompletedPdf,
    canExportCompletedStamp,
    canExportCompletedNoStamp,
    canCateringCreate,
    canCateringEdit,
    canCateringDelete,
    canSeeNotifications,
    canToggleTheme,
    canSeeDirectory,
    canSeeAirportDirectory,
    canSeeQrConnect,
    canSeeSettingsDrawer,
    canManageBiometric,
    canSeeCrew,
    canDownloadCrewDocs,
    canSeeFleet,
    canDownloadFleetDocs,
    canUseVoiceAi,
    canVoiceCrew,
    canVoiceWeather,
    canVoiceDispatch,
    canVoiceHandling,
    canVoiceFtl,
    canVoiceForms,
    canVoiceFormsDownload,
    canVoiceFormsWhatsApp,
  } = portalPerms;

  useEffect(() => {
    if (!drawerOpen || !canManageBiometric || !targetUser) return;
    fetchServerBiometricStatus(targetUser).then((st) => {
      if (st) setBioServerStatus(st);
    });
  }, [drawerOpen, canManageBiometric, targetUser?.id, targetUser?.username]);

  const handleEnrollBiometric = async () => {
    if (bioBusy || !targetUser) return;
    setBioBusy(true);
    try {
      const saved = await registerBiometricCredential(targetUser, lbl);
      setBioBinding(saved);
      setBioServerStatus((prev) => ({
        ...(prev || {}),
        enrolledOnThisDevice: true,
        totalDevices: Math.max(1, Number(prev?.totalDevices || 0)),
        deviceLabel: saved.deviceLabel,
        registeredAt: saved.registeredAt,
      }));
      logSafe(targetUser, "UPDATE", "Biometric", targetUser.id, targetUser.fullName, {
        action: "ENROLL_BIOMETRIC",
        deviceLabel: saved.deviceLabel,
      });
      showToast(
        lbl(
          "✅ تم تعريف البصمة بنجاح للدخول من الهاتف",
          "✅ Biometric sign-in enrolled for mobile login"
        ),
        "success"
      );
    } catch (err) {
      showToast(
        err?.message ||
          lbl("تعذر تعريف البصمة على هذا الجهاز", "Could not register biometric credential"),
        "error"
      );
    } finally {
      setBioBusy(false);
    }
  };

  const handleRevokeBiometric = async () => {
    if (bioBusy || !targetUser) return;
    setBioBusy(true);
    try {
      await revokeBiometricCredential(targetUser, bioBinding?.credentialId || "");
      setBioBinding(null);
      setBioServerStatus((prev) =>
        prev ? { ...prev, enrolledOnThisDevice: false } : null
      );
      showToast(
        lbl("تم إلغاء ربط البصمة لهذا الجهاز", "Biometric login removed for this device"),
        "info"
      );
    } finally {
      setBioBusy(false);
    }
  };

  const portalIconStyle = settings?.portalIconStyle || "vector3d";
  const portalWatermarkLogo = settings?.portalWatermarkLogo || settings?.logo || "";
  const portalWatermarkOpacity = settings?.portalWatermarkOpacity ?? 0.18;

  useEffect(() => {
    if (!canViewAllCompleted) {
      // scope handled inside PortalReportsView
    } else if (!myCrewData?.id) {
      // scope handled inside PortalReportsView
    }
  }, [canViewAllCompleted, myCrewData?.id]);

  /* ═══ Personal Show/Hide Permitted Crew Portal Icons (Saved per User) ═══ */
  const hiddenIconsStorageKey = useMemo(() => {
    const uid = String(
      targetUser?.id || targetUser?.username || user?.id || "default"
    )
      .trim()
      .toLowerCase();
    return `aeroops.portal.hiddenIcons.${uid}`;
  }, [targetUser?.id, targetUser?.username, user?.id]);

  const [hiddenPortalIcons, setHiddenPortalIcons] = useState([]);
  const [dashboardEditMode, setDashboardEditMode] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(hiddenIconsStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      setHiddenPortalIcons(Array.isArray(parsed) ? parsed : []);
    } catch {
      setHiddenPortalIcons([]);
    }
  }, [hiddenIconsStorageKey]);

  const togglePortalIconVisibility = useCallback(
    (iconId) => {
      setHiddenPortalIcons((prev) => {
        const next = prev.includes(iconId)
          ? prev.filter((id) => id !== iconId)
          : [...prev, iconId];
        try {
          localStorage.setItem(hiddenIconsStorageKey, JSON.stringify(next));
        } catch {}
        return next;
      });
    },
    [hiddenIconsStorageKey]
  );

  const showAllPortalIcons = useCallback(() => {
    setHiddenPortalIcons([]);
    try {
      localStorage.removeItem(hiddenIconsStorageKey);
    } catch {}
  }, [hiddenIconsStorageKey]);

  const isIconShown = useCallback(
    (id, hasPerm) => Boolean(hasPerm && !hiddenPortalIcons.includes(id)),
    [hiddenPortalIcons]
  );

  const permittedPortalIconsList = useMemo(
    () =>
      [
        { id: "schedule", allowed: canSeeSchedule, icon: Calendar, ar: "جدولي", en: "My Schedule" },
        { id: "my-roster", allowed: canSeeMyRoster, icon: CalendarDays, ar: "ماي روستر", en: "My Roster" },
        { id: "completed-flights", allowed: canSeeCompletedFlights, icon: BarChart3, ar: "التقارير", en: "Reports" },
        { id: "catering", allowed: canSeeCatering, icon: UtensilsCrossed, ar: "التموين", en: "Catering" },
        { id: "aircraft-status", allowed: canSeeAircraft, icon: Plane, ar: "حالة طائرتي", en: "Aircraft Status" },
        { id: "loadsheet", allowed: canSeeLoadsheet, icon: Scale, ar: "اللودشيت", en: "Loadsheet" },
        { id: "performance", allowed: canSeePerformance, icon: Gauge, ar: "أداء الطائرة", en: "Performance" },
        { id: "ground-services", allowed: canSeeGroundServices, icon: Wrench, ar: "خدمات الطيران", en: "Flight Services" },
        { id: "ground-services-dashboard", allowed: canViewGroundServicesDashboard, icon: BarChart3, ar: "داشبورد خدمات الطيران", en: "Handling Dashboard" },
        { id: "certificates", allowed: canSeeCerts, icon: Award, ar: "الشهادات", en: "Certificates" },
        { id: "ftl", allowed: canSeeFTL, icon: Clock, ar: "FTL", en: "FTL" },
        { id: "manuals", allowed: canSeeManuals, icon: BookOpen, ar: "الأدلة", en: "Manuals" },
        { id: "hours", allowed: canSeeHours, icon: TrendingUp, ar: "ساعاتي", en: "My Hours" },
        { id: "operations", allowed: canSeeOperations, icon: PlaneTakeoff, ar: "العمليات", en: "Operations" },
        { id: "flight-forms", allowed: canSeeFlightForms, icon: FileCheck2, ar: "النماذج و GD", en: "Forms & GD" },
        { id: "journey-log", allowed: canSeeJourneyLog, icon: ClipboardCheck, ar: "جورني لوق", en: "Journey Log" },
        { id: "crew", allowed: canSeeCrew, icon: Users, ar: "الأطقم", en: "Crew" },
        { id: "fleet", allowed: canSeeFleet, icon: Plane, ar: "الأسطول", en: "Fleet" },
        { id: "quality", allowed: canSeeQuality, icon: ShieldCheck, ar: "الجودة", en: "Quality" },
        { id: "training", allowed: canSeeTraining, icon: GraduationCap, ar: "التدريب", en: "Training" },
        {
          id: "messages",
          allowed:
            canSeeMessages &&
            settings?.messagesEnabled !== false &&
            (settings?.messagesPlacement || "both") !== "main_bar" &&
            (settings?.messagesPlacement || "both") !== "hidden" &&
            settings?.messagesPortalTile !== false,
          icon: Mail,
          ar: "الرسائل",
          en: "Messages",
        },
        {
          id: "incident-reports",
          allowed:
            canSeeReports &&
            settings?.reportsEnabled !== false &&
            (settings?.reportsPlacement || "both") !== "main_bar" &&
            (settings?.reportsPlacement || "both") !== "hidden" &&
            settings?.reportsPortalTile !== false,
          icon: Flag,
          ar: "التبليغات",
          en: "Reports",
        },
        { id: "top-management", allowed: canSeeTopManagement, icon: Crown, ar: "الإدارة العليا", en: "Top Management" },
      ].filter((item) => item.allowed),
    [
      canSeeSchedule,
      canSeeMyRoster,
      canSeeCompletedFlights,
      canSeeCatering,
      canSeeAircraft,
      canSeeLoadsheet,
      canSeePerformance,
      canSeeGroundServices,
      canViewGroundServicesDashboard,
      canSeeCerts,
      canSeeFTL,
      canSeeManuals,
      canSeeHours,
      canSeeOperations,
      canSeeFlightForms,
      canSeeJourneyLog,
      canSeeCrew,
      canSeeFleet,
      canSeeQuality,
      canSeeTraining,
      canSeeMessages,
      canSeeTopManagement,
      settings?.messagesEnabled,
      settings?.messagesPlacement,
      settings?.messagesPortalTile,
    ]
  );

  // Icon visibility is controlled exclusively inside Dashboard Widgets edit mode

  /* Reset activeView if permission for that icon is turned off */
  useEffect(() => {
    if (!activeView) return;
    const permByView = {
      schedule: canSeeSchedule,
      "my-roster": canSeeMyRoster,
      "completed-flights": canSeeCompletedFlights,
      catering: canSeeCatering,
      "aircraft-status": canSeeAircraft,
      loadsheet: canSeeLoadsheet,
      performance: canSeePerformance,
      certificates: canSeeCerts,
      ftl: canSeeFTL,
      manuals: canSeeManuals,
      hours: canSeeHours,
      operations: canSeeOperations,
      "flight-forms": canSeeFlightForms,
      "ground-services": canSeeGroundServices,
      "ground-services-dashboard": canViewGroundServicesDashboard,
      "journey-log": canSeeJourneyLog,
      quality: canSeeQuality,
      training: canSeeTraining,
      messages: canSeeMessages,
      "incident-reports": canSeeReports,
      "top-management": canSeeTopManagement,
    };
    if (permByView[activeView] === false) {
      setActiveView(null);
    }
  }, [
    activeView,
    canSeeSchedule,
    canSeeMyRoster,
    canSeeCompletedFlights,
    canSeeCatering,
    canSeeAircraft,
    canSeeLoadsheet,
    canSeePerformance,
    canSeeCerts,
    canSeeFTL,
    canSeeManuals,
    canSeeHours,
    canSeeOperations,
    canSeeFlightForms,
    canSeeGroundServices,
    canViewGroundServicesDashboard,
    canSeeJourneyLog,
    canSeeQuality,
    canSeeTraining,
    canSeeMessages,
    canSeeTopManagement,
  ]);

  const hasCrewLink = !!(foundCrew?.id || targetUser?.crewId || user?.crewId);

  const canSeeFiles =
    previewCrewPortal ||
    hasCrewLink ||
    checkPerm(targetUser, "crew.docs") ||
    checkPerm(targetUser, "crew.docs_download");

  const canDownloadDocs =
    previewCrewPortal ||
    hasCrewLink ||
    checkPerm(targetUser, "crew.docs_download");

  const myFlights = useMemo(
    () =>
      (flights || []).filter((f) =>
        safeArray(f.crewSlots).some(
          (slot) =>
            myCrewData?.id && String(slot.crewId) === String(myCrewData.id)
        )
      ),
    [flights, myCrewData?.id]
  );

  /* Show all company flights when portal.schedule_view_all is enabled or user is not linked to crew */
  const portalFlights = useMemo(
    () => (canViewAllSchedule || !myCrewData?.id ? flights || [] : myFlights),
    [canViewAllSchedule, myCrewData?.id, myFlights, flights]
  );

  const activeCrewId = myCrewData?.id || targetUser?.crewId || user?.crewId || "";
  const activeCrewEmail =
    myCrewData?.email || targetUser?.email || user?.email || "";
  const activeCrewUsername = targetUser?.username || user?.username || "";

  useEffect(() => {
    if (!activeCrewId && !activeCrewEmail && !activeCrewUsername) return;
    const unsubscribe = subscribeToNotifications(
      activeCrewId,
      (items) => {
        const visibleItems = (items || []).filter((n) =>
          canReceiveDepartmentNotification(targetUser, n)
        );
        const unread = visibleItems.filter((n) => !n.read);
        const newlyArrived = unread.filter(
          (n) => !seenUnreadIdsRef.current.has(String(n.id))
        );

        unread.forEach((n) => seenUnreadIdsRef.current.add(String(n.id)));

        if (newlyArrived.length > 0) {
          const permittedArrived = newlyArrived;
          if (permittedArrived.length > 0) {
            alertNotification();
            const newest = permittedArrived[0];
            triggerFloatingAlert(newest);

            if (typeof navigator !== "undefined" && navigator.vibrate) {
              try {
                navigator.vibrate([300, 150, 300, 150, 450]);
              } catch (_) {}
            }

            const newestMsg = formatNotificationText(newest, langMode);
            if (!initialNotifToastShownRef.current || permittedArrived.length >= 1) {
              initialNotifToastShownRef.current = true;
              showToast(`🔔 ${newestMsg}`, "info");
            }
            // Push to mobile OS lock screen
            triggerLockscreenNotification({
              title: newest.flightNo
                ? lbl(`✈️ تحديث الرحلة ${newest.flightNo}`, `✈️ Flight Alert: ${newest.flightNo}`)
                : lbl("📲 تنبيه عمليات بوابة الطاقم", "📲 AeroOps Crew Portal Alert"),
              body: newestMsg,
              category: newest.department || "flight",
            });
          }
          if (typeof reloadFlights === "function" && !hasPendingSheetMutations()) {
            reloadFlights().catch(() => {});
          }
        }
        setNotifications(visibleItems);
      },
      { email: activeCrewEmail, username: activeCrewUsername, user: targetUser }
    );
    return () => unsubscribe();
  }, [
    activeCrewId,
    activeCrewEmail,
    activeCrewUsername,
    targetUser,
    authReady,
    firebaseUser?.uid,
    langMode,
  ]);

  /* Background flight schedule sync for Crew Portal (runs foreground & background) */
  useEffect(() => {
    if (typeof reloadFlights !== "function") return;
    const syncFlights = () => {
      if (!isNavigatorOnline() || hasPendingSheetMutations()) return;
      reloadFlights().catch(() => {});
    };

    let intervalMs =
      typeof document !== "undefined" && document.visibilityState === "hidden"
        ? 30000
        : 15000;
    let timer = setInterval(syncFlights, intervalMs);

    const handleVisibility = () => {
      clearInterval(timer);
      if (document.visibilityState === "visible") {
        syncFlights();
        timer = setInterval(syncFlights, 15000);
      } else {
        timer = setInterval(syncFlights, 30000);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", syncFlights);
    window.addEventListener("online", syncFlights);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", syncFlights);
      window.removeEventListener("online", syncFlights);
    };
  }, [reloadFlights]);

  const refreshPortalNotifications = async () => {
    if (!isNavigatorOnline()) return;
    setSyncingNotifs(true);
    try {
      await Promise.allSettled([
        notificationsAPI.list(),
        typeof reloadFlights === "function" ? reloadFlights() : Promise.resolve(),
      ]);
      window.dispatchEvent(new CustomEvent("aeroops:notifications"));
    } finally {
      setSyncingNotifs(false);
    }
  };

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );
  const latestUnreadNotification = useMemo(
    () => notifications.find((n) => !n.read) || null,
    [notifications]
  );

  /* ═══ My Aircraft Status — Sync & Load Fleet + CAMO + MEL ═══ */
  useEffect(() => {
    if (Array.isArray(propCamoList) && propCamoList.length > 0) {
      setCamoData(propCamoList);
    }
  }, [propCamoList]);

  useEffect(() => {
    if (Array.isArray(propMelList)) {
      setMelData(propMelList);
    }
  }, [propMelList]);

  const refreshAircraftStatus = async () => {
    if (!canSeeAircraft || !isNavigatorOnline()) return;
    setCamoLoading(true);
    try {
      const [camoRes, melRes, fleetRes] = await Promise.all([
        camoAPI.list().catch(() => null),
        melAPI.list().catch(() => null),
        fleetAPI.list().catch(() => null),
      ]);
      if (Array.isArray(camoRes)) setCamoData(camoRes);
      if (Array.isArray(melRes)) setMelData(melRes);
      if (Array.isArray(fleetRes)) setFleetLocal(fleetRes);
    } catch (e) {
      console.warn("CAMO/MEL/Fleet load failed:", e);
    } finally {
      setCamoLoading(false);
    }
  };

  useEffect(() => {
    if (!canSeeAircraft || !isNavigatorOnline()) return;
    const hasInitialData =
      (Array.isArray(propCamoList) && propCamoList.length > 0) ||
      (Array.isArray(fleet) && fleet.length > 0);
    if (!hasInitialData || propMelList === undefined) {
      refreshAircraftStatus();
    }
  }, [canSeeAircraft]);

  const rawAssignedAircrafts = useMemo(
    () => getAssignedAircrafts(myCrewData),
    [myCrewData]
  );

  const assignedAircraftRegs = useMemo(
    () =>
      Array.from(
        new Set(
          rawAssignedAircrafts.map((r) => normalizeReg(r)).filter(Boolean)
        )
      ),
    [rawAssignedAircrafts]
  );

  const myAircraftStatus = useMemo(() => {
    const isNonCrewPortalUser = !myCrewData?.id;
    if (assignedAircraftRegs.length === 0 && !isNonCrewPortalUser) return [];

    const sourceFleet =
      fleetLocal.length > 0 ? fleetLocal : safeArray(rawFleet || fleet);
    const sourceCamo =
      camoData.length > 0 ? camoData : safeArray(propCamoList);
    const sourceMel =
      melData.length > 0 || propMelList === undefined
        ? melData
        : safeArray(propMelList);

    const { unifiedFleet, unifiedCamo } = buildUnifiedFleetAndCamo(
      sourceFleet,
      sourceCamo
    );

    const fleetMap = new Map();
    unifiedFleet.forEach((f) => {
      const k = normalizeReg(f.reg);
      if (k) fleetMap.set(k, f);
    });

    const camoMap = new Map();
    unifiedCamo.forEach((c) => {
      const k = normalizeReg(c.reg);
      if (k) camoMap.set(k, c);
    });

    const targetRegs =
      assignedAircraftRegs.length > 0
        ? assignedAircraftRegs
        : Array.from(new Set([...fleetMap.keys(), ...camoMap.keys()]));
    if (targetRegs.length === 0) return [];

    const nonWorkingSet = new Set([
      "GROUNDED",
      "AOG",
      "MAINTENANCE",
      "STORED",
      "OUT_OF_SERVICE",
      "UNSERVICEABLE",
    ]);

    return targetRegs.map((regKey) => {
      const rawLabel =
        rawAssignedAircrafts.find((r) => normalizeReg(r) === regKey) || regKey;
      const c = camoMap.get(regKey) || null;
      const fItem = fleetMap.get(regKey) || null;

      const displayReg = c?.reg || fItem?.reg || rawLabel;
      const displayType = c?.type || fItem?.type || "";

      const rawStatus = String(
        fItem?.status && fItem.status !== "AIRWORTHY"
          ? fItem.status
          : c?.status || fItem?.status || "AIRWORTHY"
      )
        .trim()
        .toUpperCase();

      const mels = sourceMel
        .filter((m) => {
          if (normalizeReg(m?.reg) !== regKey) return false;
          const mst = String(m?.status || "OPEN")
            .trim()
            .toUpperCase();
          return mst === "OPEN" || mst === "DEFERRED";
        })
        .map((m) => ({
          ...m,
          dueDays: m?.dueDate ? daysUntil(m.dueDate) : null,
        }));

      const overdueMels = mels.filter(
        (m) => m.dueDays !== null && m.dueDays < 0
      );
      const days = c?.nextCheckDate ? daysUntil(c.nextCheckDate) : null;

      const isWorking =
        !nonWorkingSet.has(rawStatus) &&
        !(days !== null && days < 0) &&
        overdueMels.length === 0;

      const hasMel = mels.length > 0;

      let workingDetailAr = "نشطة وجاهزة للخدمة";
      let workingDetailEn = "Active & Serviceable";

      if (!isWorking) {
        if (rawStatus === "AOG") {
          workingDetailAr = "متوقفة لعطل فني (AOG)";
          workingDetailEn = "Aircraft On Ground (AOG)";
        } else if (rawStatus === "MAINTENANCE") {
          workingDetailAr = "تحت الصيانة حالياً";
          workingDetailEn = "Currently in Maintenance";
        } else if (rawStatus === "STORED") {
          workingDetailAr = "مخزنة خارج الخدمة";
          workingDetailEn = "Stored / Parked";
        } else if (rawStatus === "GROUNDED") {
          workingDetailAr = "متوقفة عن الطيران (Grounded)";
          workingDetailEn = "Grounded";
        } else if (overdueMels.length > 0) {
          workingDetailAr = "تجاوز مهلة إصلاح بند MEL";
          workingDetailEn = "MEL rectification overdue";
        } else {
          workingDetailAr = "غير جاهزة للخدمة حالياً";
          workingDetailEn = "Unserviceable · Out of Service";
        }
      }

      const nextCheckDate = fItem?.nextCheck || c?.nextCheckDate || "";
      const coaDate = fItem?.coaExpiry || c?.coaExpiry || "";
      const insDate = fItem?.insuranceExpiry || c?.insuranceExpiry || "";
      const lastCheckDate = fItem?.lastCheck || c?.lastCheckDate || "";
      const tahVal = Number(fItem?.tah ?? c?.tah ?? 0) || 0;
      const tacVal = Number(fItem?.tac ?? c?.tac ?? 0) || 0;

      return {
        id: c?.id || fItem?.id || regKey,
        reg: displayReg,
        type: displayType,
        rawStatus,
        mels,
        overdueMels,
        hasMel,
        isWorking,
        workingDetailAr,
        workingDetailEn,
        tah: tahVal,
        tac: tacVal,
        lastCheck: lastCheckDate ? String(lastCheckDate).slice(0, 10) : "",
        lastCheckType: fItem?.lastCheckType || c?.lastCheckType || "",
        nextCheck: nextCheckDate ? String(nextCheckDate).slice(0, 10) : "",
        nextCheckType: fItem?.nextCheckType || c?.nextCheckType || "",
        nextCheckDays: nextCheckDate ? daysUntil(nextCheckDate) : null,
        coaExpiry: coaDate ? String(coaDate).slice(0, 10) : "",
        coaDays: coaDate ? daysUntil(coaDate) : null,
        insuranceExpiry: insDate ? String(insDate).slice(0, 10) : "",
        insuranceDays: insDate ? daysUntil(insDate) : null,
        lastUpdatedAt: fItem?.lastUpdatedAt || c?.lastUpdatedAt || "",
        lastUpdatedBy: fItem?.lastUpdatedBy || c?.lastUpdatedBy || "",
      };
    });
  }, [
    assignedAircraftRegs,
    rawAssignedAircrafts,
    myCrewData?.id,
    fleetLocal,
    rawFleet,
    fleet,
    camoData,
    propCamoList,
    melData,
    propMelList,
  ]);

  const notOperationalCount = myAircraftStatus.filter(
    (a) => !a.isWorking
  ).length;
  const melAircraftCount = myAircraftStatus.filter((a) => a.hasMel).length;

  /* ═══ Completed Flights Computation ═══ */
  const portalCompletedBadgeCount = useMemo(() => {
    const base = canViewAllCompleted && !myCrewData?.id ? flights || [] : myFlights;
    return base.filter(isFlightCompleted).length;
  }, [canViewAllCompleted, myCrewData?.id, flights, myFlights]);

  const saveCompletedFlightInPortal = async (updatedFlight) => {
    if (!canEditCompleted) throw new Error("No permission");
    const autoStatus = computeAutoStatus(updatedFlight);
    const finalFlight = {
      ...updatedFlight,
      status: autoStatus,
      actual: { ...(updatedFlight.actual || {}) },
    };

    const persistOfflineFlight = () => {
      setFlights?.((prev) => {
        if (!Array.isArray(prev)) return prev;
        const next = prev.map((f) =>
          String(f.id) === String(finalFlight.id) ? finalFlight : f
        );
        writeSheetCache("Flights", next);
        return next;
      });
      enqueueOfflineAction({
        type: "UPDATE_FLIGHT",
        key: String(finalFlight.id),
        payload: { id: finalFlight.id, flight: finalFlight },
        labelAr: `حفظ سجل الرحلة ${finalFlight.flightNo || ""}`.trim(),
        labelEn: `Save Journey Log ${finalFlight.flightNo || ""}`.trim(),
      });
      setSyncStatus?.("offline");
      showToast(
        lbl(
          "📴 تم حفظ سجل الرحلة محلياً وسيُرفع تلقائياً عند عودة الإنترنت",
          "📴 Flight log saved offline and will sync automatically when connected"
        ),
        "info"
      );
    };

    if (!isNavigatorOnline()) {
      persistOfflineFlight();
      return;
    }

    setSyncStatus?.("syncing");
    try {
      const apiResponse = await flightsAPI.update(finalFlight.id, finalFlight);
      const savedFlight = {
        ...finalFlight,
        ...(apiResponse || {}),
        id: finalFlight.id,
        actual: { ...(apiResponse?.actual || {}), ...finalFlight.actual },
      };
      setFlights?.((prev) => {
        if (!Array.isArray(prev)) return prev;
        const next = prev.map((f) =>
          String(f.id) === String(savedFlight.id) ? savedFlight : f
        );
        writeSheetCache("Flights", next);
        return next;
      });
      setSyncStatus?.("synced");
      if (typeof reloadFlights === "function") {
        setTimeout(() => {
          reloadFlights().catch((err) =>
            console.warn("reloadFlights failed:", err)
          );
        }, 400);
      }
    } catch (e) {
      if (!isNavigatorOnline() || isLikelyNetworkError(e)) {
        persistOfflineFlight();
        return;
      }
      setSyncStatus?.("error");
      throw e;
    }
  };

  /* ═══ Compute Hours (My Hours icon — Block, Flight & Night Time Block) ═══ */
  const totalHours = useMemo(() => {
    const fmtHours4D = (min) => {
      const safe = Math.max(0, Math.round(Number(min) || 0));
      const h = Math.floor(safe / 60);
      const m = safe % 60;
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    };

    const computeFor = (flightsList) => {
      let blockMin = 0;
      let flightMin = 0;
      let nightMin = 0;
      let sectors = 0;
      const byPosition = {};

      flightsList.forEach((f) => {
        const a = f.actual || {};
        const baseStd = a.std || f.std;
        const baseSta = a.sta || f.sta;

        let bMin = 0;
        if (baseStd && baseSta) {
          const t1 = new Date(baseStd).getTime();
          const t2 = new Date(baseSta).getTime();
          if (!isNaN(t1) && !isNaN(t2) && t2 > t1) {
            bMin = Math.round((t2 - t1) / 60000);
          }
        }

        let fMin = 0;
        if (a.takeoff && a.landing) {
          const t1 = new Date(a.takeoff).getTime();
          const t2 = new Date(a.landing).getTime();
          if (!isNaN(t1) && !isNaN(t2) && t2 > t1) {
            fMin = Math.round((t2 - t1) / 60000);
          }
        }

        const nMin = getFlightNightBlockMinutes(f);

        blockMin += bMin;
        flightMin += fMin;
        nightMin += nMin;
        sectors += 1;

        const slots = safeArray(f.crewSlots);
        slots
          .filter((s) => String(s.crewId) === String(myCrewData.id))
          .forEach((slot) => {
            const pos =
              POS_SHORT_MAP[slot.position] ||
              slot.position?.toUpperCase() ||
              "—";
            if (!byPosition[pos]) {
              byPosition[pos] = { blockMin: 0, flightMin: 0, nightMin: 0, sectors: 0 };
            }
            byPosition[pos].blockMin += bMin;
            byPosition[pos].flightMin += fMin;
            byPosition[pos].nightMin += nMin;
            byPosition[pos].sectors += 1;
          });
      });

      return {
        blockMin,
        flightMin,
        nightMin,
        sectors,
        byPosition,
        blockHM: fmtHours4D(blockMin),
        flightHM: fmtHours4D(flightMin),
        nightHM: fmtHours4D(nightMin),
      };
    };

    const completedMyFlights = myFlights.filter(isFlightCompleted);
    const all = computeFor(completedMyFlights);
    const fromTs = hoursFromDate
      ? new Date(hoursFromDate + "T00:00:00Z").getTime()
      : null;
    const toTs = hoursToDate
      ? new Date(hoursToDate + "T23:59:59Z").getTime()
      : null;

    const filteredFlights = completedMyFlights.filter((f) => {
      const a = f.actual || {};
      const baseStd = a.std || f.std;
      if (!baseStd) return false;
      const tt = new Date(baseStd).getTime();
      if (isNaN(tt)) return false;
      if (fromTs !== null && tt < fromTs) return false;
      if (toTs !== null && tt > toTs) return false;
      return true;
    });

    const filtered = computeFor(filteredFlights);
    const isFiltered = Boolean(hoursFromDate || hoursToDate);

    return {
      all,
      filtered,
      filteredCount: filteredFlights.length,
      isFiltered,
      totalBlockMin: all.blockMin,
      totalFlightMin: all.flightMin,
      totalNightMin: all.nightMin,
      sectors: all.sectors,
      byPosition: all.byPosition,
      blockHM: all.blockHM,
      flightHM: all.flightHM,
      nightHM: all.nightHM,
    };
  }, [myFlights, myCrewData.id, hoursFromDate, hoursToDate]);

  const myAttachments = useMemo(() => {
    const raw = getDocs(myCrewData);
    return raw.map((d, i) => normalizeDoc(d, i)).filter(Boolean);
  }, [myCrewData]);

  const setRange = (range) => {
    const today = new Date();
    const to = today.toISOString().slice(0, 10);
    if (range === "thisMonth") {
      const d = new Date(today.getFullYear(), today.getMonth(), 1);
      setHoursFromDate(d.toISOString().slice(0, 10));
      setHoursToDate(to);
    } else if (range === "last30") {
      const d = new Date(today);
      d.setDate(d.getDate() - 30);
      setHoursFromDate(d.toISOString().slice(0, 10));
      setHoursToDate(to);
    } else if (range === "thisYear") {
      const d = new Date(today.getFullYear(), 0, 1);
      setHoursFromDate(d.toISOString().slice(0, 10));
      setHoursToDate(to);
    } else if (range === "all") {
      setHoursFromDate("");
      setHoursToDate("");
    }
  };

  const handleLogout = async () => {
    if (
      !(await confirmAction(
        lbl("هل تريد تسجيل الخروج؟", "Do you want to sign out?")
      ))
    )
      return;
    setDrawerOpen(false);
    if (typeof logout === "function") logout();
    else {
      localStorage.clear();
      window.location.reload();
    }
  };

  const getMyPosition = (flight) => {
    const slot = (flight.crewSlots || []).find(
      (s) => s.crewId === myCrewData.id
    );
    return POS_SHORT_MAP[slot?.position] || slot?.position || "—";
  };
  const getResolvedIcon = (tabId, defaultIcon) => {
    const customName = settings?.portalCustomIcons?.[tabId];
    if (customName && LUCIDE_ICON_MAP[customName]) {
      return LUCIDE_ICON_MAP[customName];
    }
    return defaultIcon;
  };

  const anyIconVisible =
    canSeeSchedule ||
    canSeeMyRoster ||
    canSeeCompletedFlights ||
    canSeeCatering ||
    canSeeAircraft ||
    canSeeLoadsheet ||
    canSeePerformance ||
    canSeeCerts ||
    canSeeFTL ||
    canSeeManuals ||
    canSeeHours ||
    canSeeOperations ||
    canSeeFlightForms ||
    canSeeGroundServices ||
    canViewGroundServicesDashboard ||
    canSeeJourneyLog ||
    canSeeTopManagement ||
    canSeeCrew ||
    canSeeFleet;

  const myRosterSummary = useMemo(() => {
    const todayStr = todayISO();
    const candidateIds = new Set(
      [myCrewData?.id, targetUser?.crewId, targetUser?.id]
        .filter(Boolean)
        .map((x) => String(x).trim())
    );
    const candidateNames = new Set(
      [myCrewData?.fullName, targetUser?.fullName, targetUser?.username]
        .filter(Boolean)
        .map((x) => String(x).trim().toLowerCase())
    );
    const mine = safeArray(roster).filter((r) => {
      if (candidateIds.size === 0 && candidateNames.size === 0) return false;
      const cid = String(r?.crewId || "").trim();
      const cname = String(r?.crewName || "").trim().toLowerCase();
      return (cid && candidateIds.has(cid)) || (cname && candidateNames.has(cname));
    });
    const list = mine.length > 0 || myCrewData?.id ? mine : safeArray(roster);
    const todayEntry = list.find((r) => r.date === todayStr) || null;
    const upcomingCount = list.filter((r) => r.date >= todayStr).length;
    return { todayEntry, upcomingCount };
  }, [roster, myCrewData?.id, myCrewData?.fullName, targetUser?.crewId, targetUser?.id, targetUser?.fullName, targetUser?.username]);

  const tmPendingApprovalsCount = useMemo(() => {
    const execPending = safeArray(tmData?.approvals).filter(
      (a) => a.status === "Pending"
    ).length;
    const lvPending = safeArray(tmLeaveLocal).filter(
      (l) => String(l.status || "pending").toLowerCase() === "pending"
    ).length;
    return execPending + lvPending;
  }, [tmData, tmLeaveLocal]);

  const viewTitleMap = {
    schedule: lbl("جدول رحلاتي", "My Schedule"),
    "my-roster": lbl("جدول الروستر", "My Roster Schedule"),
    "completed-flights": lbl("التقارير", "Mobile Reports"),
    catering: lbl("التموين", "Catering Management"),
    "aircraft-status": lbl("حالة طائرتي", "My Aircraft Status"),
    loadsheet: lbl("اللودشيت والتوازن", "Loadsheet & Balance"),
    performance: lbl("أداء الطائرة والمدرج (RTOW)", "Aircraft Performance & Runway Analysis (RTOW)"),
    certificates: lbl("الشهادات والمرفقات", "Certificates & Files"),
    ftl: lbl("ساعات الخدمة والراحة (FTL)", "Flight Time Limitations (FTL)"),
    manuals: lbl("الأدلة والمراجع", "Manuals & Library"),
    hours: lbl("ساعاتي (نظام 4 أرقام)", "My Hours (0000:00)"),
    operations: lbl("العمليات السريعة", "Operations"),
    "flight-forms": lbl("النماذج والجي دي", "Flight Forms & GenDec Hub"),
    "ground-services": lbl("خدمات الطيران", "Flight Services"),
    "ground-services-dashboard": lbl(
      "داشبورد مدير خدمات الطيران وتقارير المستخدمين",
      "Ground Services Manager Dashboard"
    ),
    "journey-log": lbl("سجل الرحلة الفعلي (24H)", "Journey Log (24H UTC)"),
    "top-management": lbl(
      "الإدارة العليا والمدير العام",
      "Top Management & General Manager"
    ),
    crew: lbl("الأطقم والوثائق", "Crew Directory & Documents"),
    fleet: lbl("الأسطول والمستندات", "Fleet Information & Documents"),
    quality: lbl("الجودة والامتثال", "Quality & Compliance"),
    training: lbl("التدريب والمهام", "Training & Tasks"),
    messages: lbl("الرسائل الداخلية", "Messages"),
  };

  /* Match any crew-captured JL or FTL photo reliably to a flight */
  const doesPhotoMatchFlight = useCallback((photo, flight) => {
    if (!photo || !flight) return false;
    if (photo.flightId && flight.id && String(photo.flightId) === String(flight.id)) {
      return true;
    }
    const pNo = String(photo.flightNo || "").trim().toLowerCase().replace(/\s+/g, "");
    const fNo = String(flight.flightNo || "").trim().toLowerCase().replace(/\s+/g, "");
    if (!pNo || !fNo || pNo !== fNo) return false;
    const fDate = String(flight.actual?.std || flight.std || flight.date || "").slice(0, 10);
    const fSchedDate = String(flight.std || flight.date || "").slice(0, 10);
    const pDate = String(photo.flightDate || photo.capturedAt || "").slice(0, 10);
    if (pDate && (pDate === fDate || pDate === fSchedDate)) return true;
    const pDep = String(photo.dep || "").trim().toUpperCase();
    const pArr = String(photo.arr || "").trim().toUpperCase();
    const fDep = String(flight.dep || "").trim().toUpperCase();
    const fArr = String(flight.arr || "").trim().toUpperCase();
    return Boolean(!pDate && pDep && pArr && pDep === fDep && pArr === fArr);
  }, []);

  /* Flights available in Journey Log & Quick 24H Complete */
  const quickCompletableFlights = useMemo(() => {
    const canSeeAll =
      canViewAllCompleted ||
      canViewAllSchedule ||
      checkPerm(targetUser, "schedule.edit") ||
      checkPerm(targetUser, "schedule.jl_edit") ||
      checkPerm(targetUser, "portal.journey_log");
    const source = canSeeAll ? flights || [] : myFlights;
    return [...source].sort(
      (a, b) =>
        new Date(b.std || 0).getTime() - new Date(a.std || 0).getTime()
    );
  }, [canViewAllCompleted, canViewAllSchedule, targetUser, flights, myFlights]);

  const journeyLogStats = useMemo(() => {
    let pending = 0;
    let completed = 0;
    let withPhotos = 0;
    quickCompletableFlights.forEach((f) => {
      if (isFlightCompleted(f)) completed++;
      else pending++;
      const hasJl = (jlPhotos || []).some((p) => doesPhotoMatchFlight(p, f));
      const hasFtl = (ftlPhotos || []).some((p) => doesPhotoMatchFlight(p, f));
      if (hasJl || hasFtl) withPhotos++;
    });
    return {
      all: quickCompletableFlights.length,
      pending,
      completed,
      withPhotos,
    };
  }, [quickCompletableFlights, jlPhotos, ftlPhotos, doesPhotoMatchFlight]);

  const journeyLogFlights = useMemo(() => {
    const q = jlSearch.trim().toLowerCase();
    return quickCompletableFlights.filter((f) => {
      const done = isFlightCompleted(f);
      if (jlFilterMode === "pending" && done) return false;
      if (jlFilterMode === "completed" && !done) return false;
      if (jlFilterMode === "with-photos") {
        const hasJl = (jlPhotos || []).some((p) => doesPhotoMatchFlight(p, f));
        const hasFtl = (ftlPhotos || []).some((p) => doesPhotoMatchFlight(p, f));
        if (!hasJl && !hasFtl) return false;
      }
      if (!q) return true;
      return (
        String(f.flightNo || "").toLowerCase().includes(q) ||
        String(f.dep || "").toLowerCase().includes(q) ||
        String(f.arr || "").toLowerCase().includes(q) ||
        String(f.acft || "").toLowerCase().includes(q) ||
        String(f.std || "").slice(0, 10).includes(q)
      );
    });
  }, [quickCompletableFlights, jlSearch, jlFilterMode, jlPhotos, ftlPhotos, doesPhotoMatchFlight]);

  return (
    <div
      className="min-h-screen font-sans theme-transition"
      style={{
        ...activeVars,
        backgroundColor: THEME.bg,
        color: THEME.text,
      }}
      dir={isRtl ? "rtl" : "ltr"}
    >
      {previewCrewPortal && (
        <div className="bg-amber-500 text-white text-xs font-bold py-1.5 px-3 text-center">
          {lbl(
            "وضع المعاينة لبوابة الطاقم (Admin Preview)",
            "Crew Portal Preview Mode (Admin Preview)"
          )}
        </div>
      )}

      {/* ═══ Floating In-App Heads-Up Alert (Mobile & Desktop) ═══ */}
      {canSeeNotifications && floatingAlert && (
        <div
          className="fixed top-3 inset-x-3 sm:inset-x-auto sm:right-6 sm:w-96 z-[99999] p-3.5 rounded-2xl shadow-2xl border backdrop-blur-xl transition-all duration-300 animate-in slide-in-from-top-4"
          style={{
            backgroundColor: darkMode ? "rgba(15, 23, 42, 0.96)" : "rgba(255, 255, 255, 0.97)",
            borderColor: THEME.accent || "#3b82f6",
            boxShadow: "0 20px 45px -10px rgba(0,0,0,0.5), 0 0 25px rgba(59, 130, 246, 0.35)",
          }}
          role="alert"
        >
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-lg animate-pulse"
              style={{ background: THEME.gradient || "linear-gradient(135deg, #2563eb, #1d4ed8)" }}
            >
              <Bell className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-500 border border-blue-500/30">
                  {floatingAlert.flightNo ? `✈️ ${floatingAlert.flightNo}` : lbl("إشعار فوري", "Live Alert")}
                </span>
                <span className="text-[10px] text-gray-400 font-mono">
                  {new Date().toLocaleTimeString(langMode === "ar" ? "ar-EG" : "en-GB", { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
              <p className="text-xs font-bold mt-1.5 leading-snug break-words" style={{ color: THEME.text }}>
                {formatNotificationText(floatingAlert, langMode)}
              </p>
              <div className="flex items-center gap-2 mt-3">
                {canSeeSchedule && (
                  <button
                    type="button"
                    onClick={() => {
                      markNotificationRead(floatingAlert);
                      setFloatingAlert(null);
                      setActiveView("schedule");
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold text-white shadow-sm flex items-center gap-1.5 transition hover:opacity-90 active:scale-95"
                    style={{ background: THEME.gradient }}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{lbl("عرض جدولي", "View Schedule")}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    markNotificationRead(floatingAlert);
                    setFloatingAlert(null);
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition hover:bg-black/5 dark:hover:bg-white/5"
                  style={{
                    borderColor: THEME.borderLight,
                    color: THEME.textMuted,
                  }}
                >
                  {lbl("تم الإطلاع", "Dismiss")}
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFloatingAlert(null)}
              className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition"
              aria-label="Close alert"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ═══ Header (Main Bar — Only Menu Toggle, Title & Notifications Icon) ═══ */}
      <header
        className="sticky top-0 z-30 shadow-sm"
        style={{
          backgroundColor: THEME.header,
          backdropFilter: "blur(12px)",
          borderBottom: `1px solid ${THEME.borderLight}`,
        }}
      >
        <div className="w-full flex items-center justify-between gap-3 px-3 py-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition hover:opacity-85 shrink-0"
              style={{ backgroundColor: THEME.surfaceSubtle }}
              aria-label="Open menu"
            >
              <Menu className="w-6 h-6" style={{ color: THEME.text }} />
            </button>

            <h1
              className="text-lg sm:text-xl font-bold truncate"
              style={{ color: THEME.text }}
            >
              {lbl("داش بورد", "Dashboard")}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
          {canUseVoiceAi && (
            <button
              type="button"
              onClick={() => setVoiceAiOpen(true)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition relative cursor-pointer"
              style={{
                backgroundColor: THEME.surfaceSubtle,
                borderColor: THEME.borderLight,
                color: THEME.accent || "#0284c7",
              }}
              title={lbl("الأوامر الصوتية الذكية", "Voice AI Assistant")}
              aria-label="Voice AI Assistant"
            >
              <Mic className="w-5 h-5" />
            </button>
          )}
          {canSeeReports &&
            settings?.reportsEnabled !== false &&
            (settings?.reportsPlacement || "both") !== "main_bar" &&
            (settings?.reportsPlacement || "both") !== "hidden" &&
            settings?.reportsHeaderIcon !== false && (() => {
              const newRpts = isReportsOfficer ? getNewIncidentReportsCount(portalIncidentReports) : 0;
              return (
                <button
                  type="button"
                  onClick={() => setReportsCenterOpen(true)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition relative cursor-pointer"
                  style={{
                    backgroundColor: THEME.surfaceSubtle,
                    borderColor: THEME.borderLight,
                    color: THEME.text,
                  }}
                  title={lbl("التبليغات", "Reports")}
                  aria-label="Reports"
                >
                  <Flag className="w-5 h-5 text-rose-500" />
                  {newRpts > 0 && (
                    <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[10px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center font-bold font-mono tabular-nums">
                      {newRpts}
                    </span>
                  )}
                </button>
              );
            })()}

          {canSeeMessages &&
            settings?.messagesEnabled !== false &&
            (settings?.messagesPlacement || "both") !== "main_bar" &&
            (settings?.messagesPlacement || "both") !== "hidden" &&
            settings?.messagesHeaderIcon !== false && (() => {
              const unreadMsgs = getUnreadMessagesCount(portalMessages, targetUser, isMessagesAdmin);
              return (
                <button
                  type="button"
                  onClick={() => setMessagesOpen(true)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition relative cursor-pointer"
                  style={{
                    backgroundColor: THEME.surfaceSubtle,
                    borderColor: THEME.borderLight,
                    color: THEME.text,
                  }}
                  title={lbl("الرسائل", "Messages")}
                  aria-label="Messages"
                >
                  <Mail className="w-5 h-5 text-sky-500" />
                  {unreadMsgs > 0 && (
                    <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[10px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center font-bold font-mono tabular-nums">
                      {unreadMsgs}
                    </span>
                  )}
                </button>
              );
            })()}

          {canSeeNotifications && (
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setNotifOpen((o) => !o)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition relative"
              style={{
                backgroundColor: THEME.surfaceSubtle,
                borderColor: THEME.borderLight,
              }}
              title={lbl("إشعارات الرحلات", "Flight Notifications")}
              aria-label="Flight Notifications"
            >
              <ThreeDIcon
                name="bell"
                size={18}
                theme={THEME}
                darkMode={darkMode}
                className="shrink-0"
              />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[10px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center font-bold font-mono tabular-nums">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setNotifOpen(false)}
                />
                <div
                  className="absolute end-0 mt-2 w-80 sm:w-96 max-h-[75vh] flex flex-col rounded-2xl shadow-2xl z-50 overflow-hidden border backdrop-blur-xl"
                  style={{
                    backgroundColor: THEME.card,
                    borderColor: THEME.borderLight,
                    color: THEME.text,
                    boxShadow: "0 20px 40px -10px rgba(0,0,0,0.35)",
                  }}
                >
                  {/* Clean Header with Mark All Read & Clear All */}
                  <div
                    className="px-4 py-3 flex items-center justify-between gap-2 border-b"
                    style={{ borderColor: THEME.borderLight }}
                  >
                    <div className="font-bold text-sm flex items-center gap-2">
                      <Bell className="w-4 h-4 text-sky-500" />
                      <span>{lbl("الإشعارات", "Notifications")}</span>
                      {unreadNotificationsCount > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-sky-500 text-white text-[10px] font-mono tabular-nums font-bold">
                          {unreadNotificationsCount}
                        </span>
                      ) : (
                        notifications.length > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-gray-500/20 text-gray-500 text-[10px] font-mono tabular-nums font-bold">
                            {notifications.length}
                          </span>
                        )
                      )}
                    </div>
                    
                    {notifications.length > 0 && (
                      <div className="flex items-center gap-2.5">
                        {unreadNotificationsCount > 0 && (
                          <button
                            type="button"
                            onClick={() => markAllNotificationsRead(notifications)}
                            className="text-[11px] font-bold flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline transition"
                            title={lbl("تحديد الكل كمقروء", "Mark all as read")}
                          >
                            <CheckCheck className="w-3.5 h-3.5" />
                            <span>{lbl("مقروء", "Read")}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteAllNotifications(notifications)}
                          className="text-[11px] font-bold flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:underline transition"
                          title={lbl("مسح جميع الإشعارات", "Delete all notifications")}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{lbl("مسح الكل", "Delete All")}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Clean Notification List Only */}
                  <div className="overflow-y-auto max-h-80 divide-y" style={{ borderColor: THEME.borderLight }}>
                    {notifications.length === 0 ? (
                      <div className="py-10 px-4 text-center text-xs" style={{ color: THEME.textMuted }}>
                        <Bell className="w-8 h-8 mx-auto mb-2 opacity-30 text-gray-400" />
                        <div>{lbl("لا توجد إشعارات حالياً", "No notifications right now.")}</div>
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className="w-full text-start px-4 py-3 transition flex items-center justify-between gap-3 hover:bg-black/5 dark:hover:bg-white/5 group"
                          style={{
                            backgroundColor: !n.read ? "rgba(59, 130, 246, 0.08)" : "transparent",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              markNotificationRead(n);
                              setNotifOpen(false);
                              if (canSeeSchedule) setActiveView("schedule");
                            }}
                            className="flex items-start gap-3 flex-1 min-w-0 text-start"
                          >
                            <span
                              className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                                !n.read ? "bg-sky-500 animate-pulse" : "bg-transparent"
                              }`}
                            />
                            <div className="flex-1 min-w-0">
                                <div
                                  className={`text-xs leading-snug break-words ${
                                    !n.read ? "font-bold" : "font-normal"
                                  }`}
                                  style={{ color: THEME.text }}
                                >
                                  {formatNotificationText(n, langMode)}
                                </div>
                                <div
                                  className="text-[10px] mt-1 font-mono tabular-nums flex items-center gap-2 flex-wrap"
                                  style={{ color: THEME.textMuted }}
                                >
                                  <span>
                                    {n.createdAtIso
                                      ? new Date(n.createdAtIso).toLocaleString(langMode === "ar" ? "ar-EG" : "en-GB", {
                                          month: "short",
                                          day: "numeric",
                                          hour: "2-digit",
                                          minute: "2-digit",
                                        })
                                      : ""}
                                  </span>
                                {n.flightNo && (
                                  <span className="px-1.5 py-0.2 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 font-bold inline-flex items-center gap-1">
                                    <Plane className="w-3 h-3 text-sky-400" />
                                    <span>{n.flightNo}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          {/* Individual Notification Delete Button */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteNotification(n);
                            }}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition shrink-0 self-center"
                            title={lbl("مسح الإشعار", "Delete notification")}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
          )}
          </div>
        </div>
      </header>

      {/* ═══ Modern Utility-Only Side Drawer ═══ */}
      {drawerOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <aside
            className="fixed top-0 start-0 bottom-0 z-50 w-80 max-w-[88vw] shadow-2xl flex flex-col"
            style={{
              backgroundColor: THEME.card,
              borderInlineEnd: `1px solid ${THEME.borderLight}`,
            }}
          >
            {/* User Identity Header */}
            <div
              className="px-4 py-4 flex items-center justify-between gap-2"
              style={{ borderBottom: `1px solid ${THEME.borderLight}` }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center font-bold text-white shadow-md shrink-0"
                  style={{ background: THEME.gradient }}
                >
                  {(resolvedCrewUser.baseName || "U")
                    .split(" ")
                    .map((x) => x[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div
                    className="font-bold text-sm truncate"
                    style={{ color: THEME.text }}
                    title={resolvedCrewUser.fullNameWithTitle}
                  >
                    {resolvedCrewUser.fullNameWithTitle}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-sky-500/15 text-sky-500 dark:text-sky-400 border border-sky-500/25 shrink-0">
                      {resolvedCrewUser.posShort}
                    </span>
                    <span
                      className="text-[11px] font-medium truncate"
                      style={{ color: THEME.textMuted }}
                      title={resolvedCrewUser.posFull}
                    >
                      {resolvedCrewUser.posFull}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition hover:opacity-80 shrink-0"
                style={{ backgroundColor: THEME.surfaceSubtle }}
                aria-label="Close"
              >
                <X className="w-5 h-5" style={{ color: THEME.text }} />
              </button>
            </div>

            {/* Organized Modern Utilities */}
            <nav className="flex-1 overflow-y-auto p-3.5 space-y-2">
              {canSeeDirectory && (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setDirectoryOpen(true);
                  }}
                  className="w-full min-h-[48px] flex items-center gap-3 px-3 py-2.5 rounded-2xl border transition hover:opacity-90 text-start"
                  style={{
                    backgroundColor: THEME.surfaceSubtle,
                    borderColor: THEME.borderLight,
                    color: THEME.text,
                  }}
                >
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                    <PhoneCall className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate">
                      {lbl("دليل الاتصال", "Operational Directory")}
                    </div>
                    <div className="text-[10.5px] truncate" style={{ color: THEME.textMuted }}>
                      {lbl("أرقام العمليات والأطقم", "Crew & dispatch contacts")}
                    </div>
                  </div>
                </button>
              )}

              {canSeeAirportDirectory && (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setAirportDirectoryOpen(true);
                  }}
                  className="w-full min-h-[48px] flex items-center gap-3 px-3 py-2.5 rounded-2xl border transition hover:opacity-90 text-start"
                  style={{
                    backgroundColor: THEME.surfaceSubtle,
                    borderColor: THEME.borderLight,
                    color: THEME.text,
                  }}
                >
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0">
                    <Compass className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate">
                      {lbl("دليل المطارات", "Airport Directory")}
                    </div>
                    <div className="text-[10.5px] truncate" style={{ color: THEME.textMuted }}>
                      {lbl("معلومات المطارات والاتصال", "Aerodromes & station info")}
                    </div>
                  </div>
                </button>
              )}

              {/* Unified Settings Group: Themes, Language, Password, Mobile Biometric */}
              {canSeeSettingsDrawer && (
              <div
                className="rounded-2xl border overflow-hidden"
                style={{
                  backgroundColor: THEME.surfaceSubtle,
                  borderColor: THEME.borderLight,
                }}
              >
                <button
                  type="button"
                  onClick={() => setSettingsMenuOpen((o) => !o)}
                  className="w-full min-h-[48px] px-3 py-2.5 flex items-center justify-between gap-2 text-xs font-bold transition"
                  style={{ color: THEME.text }}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
                      <Settings className="w-4 h-4" />
                    </span>
                    <span className="min-w-0 text-start">
                      <span className="block truncate">{lbl("الإعدادات", "Settings")}</span>
                      <span className="block text-[10.5px] font-normal truncate" style={{ color: THEME.textMuted }}>
                        {lbl("الثيمات · اللغة · الأيقونات · الرقم السري", "Themes · Language · Icons · Password")}
                      </span>
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 transition-transform ${
                      settingsMenuOpen ? "rotate-180" : ""
                    }`}
                    style={{ color: THEME.textMuted }}
                  />
                </button>

                {settingsMenuOpen && (
                  <div
                    className="p-2.5 space-y-2.5 border-t"
                    style={{
                      backgroundColor: THEME.card,
                      borderColor: THEME.borderLight,
                    }}
                  >
                    {/* 1. System Language */}
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold px-0.5" style={{ color: THEME.text }}>
                        <Globe className="w-3.5 h-3.5 shrink-0" style={{ color: THEME.accent }} />
                        <span>{lbl("لغة النظام", "System Language")}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {LANG_MODE_OPTIONS.map((opt) => {
                          const active = langMode === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleSelectPortalLangMode(opt.id)}
                              className={`min-h-[38px] px-1.5 py-1 rounded-xl text-[11px] font-bold border transition flex items-center justify-center text-center whitespace-nowrap ${
                                active ? "text-white shadow-sm" : "hover:opacity-90"
                              }`}
                              style={
                                active
                                  ? { background: THEME.gradient, borderColor: "transparent" }
                                  : {
                                      backgroundColor: THEME.surfaceSubtle,
                                      borderColor: THEME.borderLight,
                                      color: THEME.text,
                                    }
                              }
                            >
                              {opt.id === "ar"
                                ? "عربي"
                                : opt.id === "en"
                                ? "English"
                                : "عربي + EN"}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 2. Themes & Light/Dark */}
                    {canToggleTheme && typeof setDarkMode === "function" && (
                      <div
                        className="rounded-xl border overflow-hidden"
                        style={{
                          backgroundColor: THEME.surfaceSubtle,
                          borderColor: THEME.borderLight,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setThemeMenuOpen((o) => !o)}
                          className="w-full min-h-[42px] px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] font-bold transition"
                          style={{ color: THEME.text }}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Palette className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                            <span className="truncate">
                              {lbl("الثيمات والمظهر", "Themes & Display")} · {lbl(themeData?.nameAr, themeData?.name)}
                            </span>
                          </span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                              themeMenuOpen ? "rotate-180" : ""
                            }`}
                            style={{ color: THEME.textMuted }}
                          />
                        </button>

                        {themeMenuOpen && (
                          <div
                            className="p-2 space-y-2 border-t"
                            style={{
                              backgroundColor: THEME.card,
                              borderColor: THEME.borderLight,
                            }}
                          >
                            <div
                              className="grid grid-cols-2 rounded-xl p-1 border gap-1"
                              style={{
                                backgroundColor: THEME.surfaceSubtle,
                                borderColor: THEME.borderLight,
                              }}
                            >
                              <button
                                type="button"
                                onClick={() => setDarkMode(false)}
                                className={`min-h-[36px] px-2 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition ${
                                  !darkMode ? "text-white shadow-sm" : "opacity-75"
                                }`}
                                style={
                                  !darkMode
                                    ? { backgroundColor: THEME.accent }
                                    : { color: THEME.text }
                                }
                              >
                                <Sun className="w-3.5 h-3.5" />
                                <span>{lbl("نهاري", "Light")}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDarkMode(true)}
                                className={`min-h-[36px] px-2 py-1 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition ${
                                  darkMode ? "text-white shadow-sm" : "opacity-75"
                                }`}
                                style={
                                  darkMode
                                    ? { backgroundColor: THEME.accent }
                                    : { color: THEME.text }
                                }
                              >
                                <Moon className="w-3.5 h-3.5" />
                                <span>{lbl("ليلي", "Dark")}</span>
                              </button>
                            </div>

                            <div className="max-h-40 overflow-y-auto grid grid-cols-2 gap-1.5">
                              {portalThemesList.map((thm) => {
                                const isSel = themeData?.id === thm.id;
                                return (
                                  <button
                                    key={thm.id}
                                    type="button"
                                    onClick={() => handlePortalSelectTheme(thm.id)}
                                    className="flex items-center gap-1.5 p-2 rounded-xl border text-start transition"
                                    style={{
                                      backgroundColor: isSel
                                        ? THEME.surfaceSubtle
                                        : "transparent",
                                      borderColor: isSel
                                        ? THEME.accent
                                        : THEME.borderLight,
                                      color: THEME.text,
                                    }}
                                  >
                                    <span
                                      className="w-3.5 h-3.5 rounded-md shrink-0 border border-black/15"
                                      style={{
                                        background:
                                          thm.vars?.["--brand-gradient"] ||
                                          thm.preview,
                                      }}
                                    />
                                    <span className="text-[10.5px] font-bold truncate flex-1">
                                      {lbl(thm.nameAr, thm.name)}
                                    </span>
                                    {isSel && (
                                      <Check
                                        className="w-3 h-3 shrink-0"
                                        style={{ color: THEME.accent }}
                                      />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* 3. Mobile Biometric Login Enrollment */}
                    {canManageBiometric && (
                      <div
                        className="rounded-xl border p-2.5 space-y-2"
                        style={{
                          backgroundColor: THEME.surfaceSubtle,
                          borderColor: THEME.borderLight,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="flex items-center gap-2 text-[11px] font-bold min-w-0"
                            style={{ color: THEME.text }}
                          >
                            <Fingerprint className="w-4 h-4 text-sky-500 shrink-0" />
                            <span className="truncate">
                              {lbl("بصمة الدخول (الهاتف)", "Biometric Login (Phone)")}
                            </span>
                          </span>
                          {(bioServerStatus?.enrolledOnThisDevice ||
                            (bioBinding?.credentialId &&
                              String(bioBinding.username || "").toLowerCase() ===
                                String(targetUser?.username || "").toLowerCase())) && (
                            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                              {lbl("مفعّلة", "Active")}
                            </span>
                          )}
                        </div>

                        {!bioSupported ? (
                          <div
                            className="text-[10.5px] leading-relaxed"
                            style={{ color: THEME.textMuted }}
                          >
                            {lbl(
                              "المتصفح الحالي لا يدعم البصمة — افتح النظام من متصفح الهاتف أو التطبيق المثبّت.",
                              "Current browser does not support WebAuthn biometrics — open in mobile browser or installed app."
                            )}
                          </div>
                        ) : (
                          <>
                            <div
                              className="text-[10.5px] leading-relaxed"
                              style={{ color: THEME.textMuted }}
                            >
                              {bioServerStatus?.enrolledOnThisDevice ||
                              (bioBinding?.credentialId &&
                                String(bioBinding.username || "").toLowerCase() ===
                                  String(targetUser?.username || "").toLowerCase())
                                ? lbl(
                                    `الجهاز معرّف (${bioBinding?.deviceLabel || bioServerStatus?.deviceLabel || "Phone"}) للدخول السريع عبر واجهة الهاتف فقط.`,
                                    `Device enrolled (${bioBinding?.deviceLabel || bioServerStatus?.deviceLabel || "Phone"}) for phone login.`
                                  )
                                : lbl(
                                    "عرّف بصمة الإصبع أو الوجه على هذا الهاتف للدخول السريع في شاشة الهاتف فقط.",
                                    "Enroll Touch ID / Face ID on this phone for quick mobile sign-in."
                                  )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={bioBusy}
                                onClick={handleEnrollBiometric}
                                className="flex-1 min-h-[40px] px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-white flex items-center justify-center gap-1.5 transition hover:opacity-95 disabled:opacity-50 cursor-pointer"
                                style={{ background: THEME.gradient }}
                              >
                                {bioBusy ? (
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                                ) : (
                                  <Fingerprint className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span className="truncate">
                                  {bioServerStatus?.enrolledOnThisDevice ||
                                  (bioBinding?.credentialId &&
                                    String(bioBinding.username || "").toLowerCase() ===
                                      String(targetUser?.username || "").toLowerCase())
                                    ? lbl("تحديث البصمة", "Re-enroll")
                                    : lbl("تعريف البصمة", "Setup Biometrics")}
                                </span>
                              </button>
                              {(bioServerStatus?.enrolledOnThisDevice ||
                                bioBinding?.credentialId) && (
                                <button
                                  type="button"
                                  disabled={bioBusy}
                                  onClick={handleRevokeBiometric}
                                  className="min-h-[40px] px-2.5 py-1.5 rounded-xl text-[11px] font-bold border border-rose-500/35 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition disabled:opacity-50 cursor-pointer"
                                  title={lbl("إزالة البصمة", "Remove Biometrics")}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {/* 5. Dashboard Widgets Customization (Drag & Drop, Show/Hide Icons & Widgets, Reset) */}
                    <div
                      className="rounded-xl border overflow-hidden"
                      style={{
                        backgroundColor: THEME.surfaceSubtle,
                        borderColor: THEME.borderLight,
                      }}
                    >
                      <div className="p-2.5 space-y-2">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          <span className="text-[11px] font-bold" style={{ color: THEME.text }}>
                            {lbl("تخصيص ودجت الداشبورد", "Dashboard Widgets")}
                          </span>
                        </div>
                        <div className="text-[10px] leading-relaxed" style={{ color: THEME.textMuted }}>
                          {lbl(
                            "التحكم بالسحب والإفلات، تغيير الأحجام، وتثبيت وإظهار ودجت الطيران والمتار.",
                            "Drag & drop widgets, change card sizes, add METAR & aviation weather."
                          )}
                        </div>
                        <div className="space-y-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerOpen(false);
                              setDashboardEditMode(true);
                            }}
                            className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl text-[10.5px] font-bold text-white flex items-center justify-center gap-1.5 shadow-sm transition hover:opacity-95 cursor-pointer"
                            style={{ background: THEME.gradient }}
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                            <span>{lbl("تعديل وترتيب الودجت بالسحب والإفلات", "Edit & Reorder Widgets")}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                const uid = String(targetUser?.id || targetUser?.username || user?.id || "default").trim().toLowerCase();
                                localStorage.removeItem(`aeroops.portal.widgetsLayout.${uid}`);
                                showAllPortalIcons();
                                setDashboardEditMode(false);
                                showToast(lbl("↺ تمت استعادة تخطيط الودجت الافتراضي", "↺ Default widgets restored"), "info");
                              } catch {}
                            }}
                            className="w-full min-h-[30px] px-2 rounded-lg text-[10px] font-bold border flex items-center justify-center gap-1.5 transition hover:opacity-85 cursor-pointer"
                            style={{
                              backgroundColor: THEME.card,
                              borderColor: THEME.borderLight,
                              color: THEME.textMuted,
                            }}
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{lbl("استعادة التخطيط الافتراضي", "Reset to Default")}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* 5. Change Password (Last in Settings) */}
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        openMyPasswordModal();
                      }}
                      className="w-full min-h-[42px] flex items-center gap-2.5 px-2.5 py-2 rounded-xl border transition hover:opacity-90 text-start cursor-pointer"
                      style={{
                        backgroundColor: THEME.surfaceSubtle,
                        borderColor: THEME.borderLight,
                        color: THEME.text,
                      }}
                    >
                      <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span className="text-[11px] font-bold truncate">
                        {lbl("تغيير الرقم السري", "Change Password")}
                      </span>
                    </button>
                  </div>
                )}
              </div>
              )}

              <PWAInstallButton
                settings={settings}
                variant="menu"
                label={lbl("تثبيت التطبيق", "Install App")}
                onAction={() => setDrawerOpen(false)}
              />
            </nav>

            {/* Drawer Footer (QR Code anchored cleanly at the bottom) */}
            <div
              className="p-3.5 space-y-2"
              style={{ borderTop: `1px solid ${THEME.borderLight}` }}
            >
              {canSeeQrConnect && (
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setQrScannerOpen(true);
                }}
                className="w-full min-h-[46px] flex items-center gap-3 px-3 py-2 rounded-xl border transition hover:opacity-90 text-start"
                style={{
                  backgroundColor: THEME.surfaceSubtle,
                  borderColor: THEME.borderLight,
                  color: THEME.text,
                }}
              >
                <div className="w-8 h-8 rounded-lg bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
                  <QrCode className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold truncate">
                    {lbl("الاتصال عبر الباركود", "QR Code Connect")}
                  </div>
                  <div className="text-[10px] truncate" style={{ color: THEME.textMuted }}>
                    {lbl("ربط جلسة الكمبيوتر فوراً", "Sign in desktop via QR scan")}
                  </div>
                </div>
              </button>
              )}

              {canSwitchToStandard && typeof onSwitchToStandard === "function" && (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onSwitchToStandard();
                  }}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition whitespace-nowrap"
                >
                  <Monitor className="w-4 h-4 shrink-0" />
                  <span>{lbl("التبديل للنظام العادي", "Switch to Standard System")}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold transition"
              >
                <LogOut className="w-4 h-4" />
                <span>{lbl("تسجيل الخروج", "Sign Out")}</span>
              </button>
            </div>
          </aside>
        </>
      )}

      {/* ═══ Main Home Grid ═══ */}
      <main className="relative w-full min-h-[80vh] px-2 sm:px-3">
        {/* Large Page Background Watermark Logo (behind entire grid) */}
        {portalIconStyle === "watermark_logo" && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden p-6 z-0 select-none">
            {toDisplayImageUrl(portalWatermarkLogo) ? (
              <img
                src={toDisplayImageUrl(portalWatermarkLogo)}
                alt="Company Watermark"
                className="w-[340px] sm:w-[520px] md:w-[680px] max-w-[85vw] max-h-[70vh] object-contain transition-all duration-300"
                style={{
                  opacity: portalWatermarkOpacity ?? 0.18,
                  filter: darkMode ? "brightness(1.2) contrast(1.1)" : "none",
                }}
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            ) : (
              <Shield
                className="w-[300px] sm:w-[450px] h-[300px] sm:h-[450px] text-muted-foreground transition-all duration-300"
                style={{ opacity: (portalWatermarkOpacity ?? 0.18) * 0.7 }}
              />
            )}
          </div>
        )}

        <div className="relative z-10 space-y-2 max-w-6xl mx-auto">
        <div
          className="px-3 sm:px-4 pt-3 pb-0.5 flex items-center justify-between flex-wrap gap-2 text-xs sm:text-sm"
          style={{ color: THEME.textMuted }}
        >
          <div>
            {lbl("مرحباً، ", "Welcome, ")}
            <span className="font-bold" style={{ color: THEME.text }}>
              {resolvedCrewUser.fullNameWithTitle}
            </span>
          </div>
        </div>

        {(!isOnline || outboxItems.length > 0) && (
          <div className="px-4 pb-1">
            <div
              className={`rounded-xl p-3 border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                !isOnline
                  ? "bg-amber-500/10 border-amber-500/35"
                  : "bg-sky-500/10 border-sky-500/35"
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    !isOnline
                      ? "bg-amber-500/20 text-amber-600 dark:text-amber-300"
                      : "bg-sky-500/20 text-sky-600 dark:text-sky-300"
                  }`}
                >
                  {!isOnline ? (
                    <WifiOff className="w-4 h-4" />
                  ) : (
                    <RefreshCw className={`w-4 h-4 ${syncingOutbox ? "animate-spin" : ""}`} />
                  )}
                </div>
                <div className="min-w-0 text-xs">
                  <div className="font-bold" style={{ color: THEME.text }}>
                    {!isOnline
                      ? lbl(
                          "أوفلاين مود (Offline Mode) — جميع تعديلاتك وتوقيعاتك تُحفظ محلياً",
                          "Offline Mode — Edits, Photos & Signatures Saved Locally"
                        )
                      : lbl(
                          `يوجد ${outboxItems.length} تعديل محفوظ أوفلاين بانتظار الرفع للسحابة`,
                          `${outboxItems.length} offline change(s) pending cloud sync`
                        )}
                  </div>
                  {outboxItems.length > 0 && (
                    <div className="text-[11px] mt-0.5 truncate" style={{ color: THEME.textMuted }}>
                      {outboxItems
                        .slice(0, 3)
                        .map((item) => lbl(item.labelAr, item.labelEn) || item.type)
                        .join(" · ")}
                      {outboxItems.length > 3 ? ` (+${outboxItems.length - 3})` : ""}
                    </div>
                  )}
                </div>
              </div>
              {outboxItems.length > 0 && (
                <button
                  type="button"
                  onClick={handleManualOutboxSync}
                  disabled={!isOnline || syncingOutbox}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-white shadow-sm shrink-0 disabled:opacity-50 flex items-center gap-1.5"
                  style={{ background: THEME.gradient }}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingOutbox ? "animate-spin" : ""}`} />
                  <span>{lbl("مزامنة الآن", "Sync Now")}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* ═══ Mobile & Lock Screen Push Notification Card (Shows ONLY when notifications allowed & not enabled yet) ═══ */}
        {canSeeNotifications && notifPerm !== "granted" && (
          <div className="px-3 sm:px-4 pb-1">
            <div
              className="rounded-2xl p-3.5 sm:p-4 border transition-all"
              style={{
                backgroundColor: darkMode ? "rgba(30, 41, 59, 0.72)" : "rgba(248, 250, 252, 0.96)",
                borderColor: "rgba(59, 130, 246, 0.28)",
              }}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: "rgba(59, 130, 246, 0.14)",
                      color: "#2563eb",
                    }}
                  >
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs sm:text-sm" style={{ color: THEME.text }}>
                        {lbl(
                          "إشعارات الهاتف وشاشة القفل",
                          "Mobile & Lock Screen Notifications"
                        )}
                      </span>
                      <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                        · {lbl("غير مفعّلة", "Inactive")}
                      </span>
                    </div>
                    <p className="text-xs mt-1 leading-relaxed" style={{ color: THEME.textMuted }}>
                      {lbl(
                        "فعّل إشعارات الهاتف لتلقي رحلاتك وتحديثات الطاقم فوراً على شاشة القفل.",
                        "Enable phone notifications to receive flight updates and duty alerts on your lock screen."
                      )}
                    </p>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center flex-wrap gap-2 shrink-0 self-stretch sm:self-center">
                  <button
                    type="button"
                    onClick={handleEnableLockscreenNotifs}
                    className="flex-1 sm:flex-initial min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-2 transition hover:opacity-95 active:scale-95 whitespace-nowrap"
                    style={{ background: THEME.gradient || "linear-gradient(135deg, #2563eb, #1d4ed8)" }}
                  >
                    <Bell className="w-4 h-4 shrink-0" />
                    <span>{lbl("تفعيل إشعارات الهاتف", "Enable Phone Alerts")}</span>
                  </button>

                  {isIos && !isStandalone && (
                    <button
                      type="button"
                      onClick={() => setShowIosHelp((v) => !v)}
                      className="min-h-[42px] px-3 py-2 rounded-xl text-[11px] font-semibold border text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30 transition flex items-center gap-1 whitespace-nowrap"
                      style={{ borderColor: "rgba(56, 189, 248, 0.35)" }}
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>{lbl("إعداد آيفون", "iPhone Setup")}</span>
                    </button>
                  )}
                </div>
              </div>

              {isIos && !isStandalone && showIosHelp && (
                <div
                  className="mt-3 text-xs rounded-xl p-3 space-y-1.5 leading-relaxed"
                  style={{
                    backgroundColor: darkMode ? "rgba(15, 23, 42, 0.55)" : "rgba(241, 245, 249, 0.85)",
                    color: THEME.textMuted,
                  }}
                >
                  <div className="font-bold text-xs" style={{ color: THEME.text }}>
                    {lbl("📱 لتفعيل إشعارات شاشة القفل على آيفون (iOS 16.4+):", "📱 iPhone Lock Screen Alerts (iOS 16.4+):")}
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="font-bold text-blue-500">1.</span>
                    <span>{lbl("اضغط على زر المشاركة (⎋) في أسفل Safari.", "Tap the Share button (⎋) at the bottom of Safari.")}</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="font-bold text-blue-500">2.</span>
                    <span>{lbl("اختر «إضافة إلى الشاشة الرئيسية».", "Select 'Add to Home Screen'.")}</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="font-bold text-blue-500">3.</span>
                    <span>{lbl("افتح التطبيق من الشاشة الرئيسية واضغط «تفعيل إشعارات الهاتف».", "Open from Home Screen and tap 'Enable Phone Alerts'.")}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
        {canSeeNotifications && latestUnreadNotification && (
          <div className="px-3 sm:px-4 pt-1 pb-1">
            <div
              className="rounded-2xl p-3.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{
                backgroundColor: "rgba(59, 130, 246, 0.09)",
                borderColor: "rgba(59, 130, 246, 0.35)",
                color: THEME.text,
              }}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-white flex-shrink-0"
                  style={{ background: THEME.gradient }}
                >
                  <Bell className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold">
                      {lbl("إشعار عمليات جديد", "New Operations Notification")}
                    </span>
                    {unreadNotificationsCount > 1 && (
                      <span className="text-[11px] font-bold font-mono tabular-nums text-rose-500">
                        · +{unreadNotificationsCount - 1}
                      </span>
                    )}
                  </div>
                  <p className="text-xs mt-0.5 font-medium leading-relaxed break-words">
                    {formatNotificationText(latestUnreadNotification, langMode)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 self-stretch sm:self-center flex-shrink-0">
                {canSeeSchedule && (
                  <button
                    type="button"
                    onClick={() => {
                      markNotificationRead(latestUnreadNotification);
                      setActiveView("schedule");
                    }}
                    className="flex-1 sm:flex-initial min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold text-white whitespace-nowrap"
                    style={{ background: THEME.gradient }}
                  >
                    {lbl("عرض جدولي", "View Schedule")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => markAllNotificationsRead(notifications)}
                  className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border transition whitespace-nowrap"
                  style={{
                    backgroundColor: THEME.card,
                    borderColor: THEME.borderLight,
                    color: THEME.textMuted,
                  }}
                >
                  {lbl("تحديد كمقروء", "Dismiss")}
                </button>
              </div>
            </div>
          </div>
        )}

        {!anyIconVisible ? (
          <div className="p-3 sm:p-4">
            <div
              className="rounded-2xl p-8 text-center border"
              style={{
                backgroundColor: THEME.card,
                borderColor: THEME.borderLight,
              }}
            >
              <Lock
                className="w-10 h-10 mx-auto mb-3 opacity-60"
                style={{ color: THEME.accent }}
              />
              <div
                className="font-bold text-base mb-1"
                style={{ color: THEME.text }}
              >
                {lbl(
                  "لا توجد أيقونات مفعّلة لحسابك في بوابة الطاقم",
                  "No Crew Portal icons are enabled for your role"
                )}
              </div>
              <p className="text-xs" style={{ color: THEME.textMuted }}>
                {lbl(
                  "يرجى مراجعة مسؤول النظام لتفعيل صلاحيات أيقونات بوابة الطاقم.",
                  "Please contact your administrator to enable Crew Portal icon permissions."
                )}
              </p>
            </div>
          </div>
        ) : (
          (() => {
            const nowMs = Date.now();
            const upcomingFlightsList = safeArray(portalFlights)
              .filter((f) => {
                const t = new Date(f?.actual?.std || f?.std || f?.date || 0).getTime();
                return Number.isFinite(t) && t >= nowMs - 2 * 3600 * 1000 && String(f?.status || "").toLowerCase() !== "cancelled";
              })
              .sort((a, b) => new Date(a?.actual?.std || a?.std || a?.date || 0).getTime() - new Date(b?.actual?.std || b?.std || b?.date || 0).getTime());

            const unreadAlerts = safeArray(notifications).filter((n) => !n.read);
            const latestAlert = unreadAlerts[0] || safeArray(notifications)[0];
            const fleetArr = safeArray(fleet);
            const crewArr = safeArray(crew);
            const pendingJl = safeArray(quickCompletableFlights).filter((f) => !isFlightCompleted(f)).length;
            const handledCount = safeArray(flights).filter(
              (fl) =>
                fl?.groundServices?.supervisorName ||
                fl?.groundServices?.savedAt ||
                (fl?.groundServices?.events || []).length > 0
            ).length;

            const iconItems = [
              canSeeSchedule && {
                id: "schedule",
                threeDIcon: "schedule",
                icon: getResolvedIcon("schedule", Calendar),
                label: myCrewData?.id || canViewAllSchedule ? lbl("جدولي", "My Schedule") : lbl("جدول الرحلات", "Flight Schedule"),
                subLabel: canViewAllSchedule
                  ? lbl("كامل الرحلات", "All Flights")
                  : myCrewData?.id
                  ? lbl("رحلاتي المجدولة", "Assigned Flights")
                  : lbl("جدول رحلات العمليات", "Operations Schedule"),
                onClick: () => setActiveView("schedule"),
              },
              canSeeMyRoster && {
                id: "my-roster",
                threeDIcon: "my-roster",
                icon: getResolvedIcon("my-roster", CalendarDays),
                label: lbl("جدولي الروستر", "My Roster"),
                subLabel: myRosterSummary.todayEntry
                  ? `${ROSTER_TYPES[myRosterSummary.todayEntry.type]?.icon || "📅"} ${lbl(
                      ROSTER_TYPES[myRosterSummary.todayEntry.type]?.label_ar || myRosterSummary.todayEntry.type,
                      ROSTER_TYPES[myRosterSummary.todayEntry.type]?.label_en || myRosterSummary.todayEntry.type
                    )}${myRosterSummary.todayEntry.startTime ? ` · ${myRosterSummary.todayEntry.startTime}` : ""}`
                  : lbl("معلومات وجدول الروستر", "Duty Roster & Schedule"),
                badge: myRosterSummary.upcomingCount > 0 ? myRosterSummary.upcomingCount : null,
                badgeColor: "sky",
                onClick: () => setActiveView("my-roster"),
              },
              canSeeCompletedFlights && {
                id: "completed-flights",
                threeDIcon: "reports",
                icon: getResolvedIcon("completed-flights", BarChart3),
                label: lbl("التقارير", "Reports"),
                subLabel: lbl("تصدير سريع للهاتف PDF · CSV", "Mobile Reports & Exports"),
                badge: portalCompletedBadgeCount > 0 ? portalCompletedBadgeCount : null,
                badgeColor: "emerald",
                onClick: () => setActiveView("completed-flights"),
              },
              canSeeCatering && {
                id: "catering",
                threeDIcon: "catering",
                icon: getResolvedIcon("catering", UtensilsCrossed),
                label: lbl("التموين", "Catering"),
                subLabel: canCateringCreate || canCateringEdit
                  ? lbl("طلبات وقوالب التموين", "Orders & Templates")
                  : lbl("عرض وطباعة التموين", "View & Print"),
                onClick: () => setActiveView("catering"),
              },
              canSeeAircraft && {
                id: "aircraft-status",
                threeDIcon: "aircraft-status",
                icon: getResolvedIcon("aircraft-status", Plane),
                label: lbl("حالة طائرتي", "My Aircraft Status"),
                subLabel: myAircraftStatus.length === 1
                  ? `${myAircraftStatus[0].reg} · ${
                      myAircraftStatus[0].isWorking
                        ? myAircraftStatus[0].hasMel
                          ? lbl(`${myAircraftStatus[0].mels.length} MEL نشط`, `${myAircraftStatus[0].mels.length} Active MEL`)
                          : lbl("في الخدمة", "In Service")
                        : lbl("خارج الخدمة", "Out of Service")
                    }`
                  : myAircraftStatus.length > 1
                  ? `${myAircraftStatus.filter((a) => a.isWorking).length}/${myAircraftStatus.length} ${lbl("في الخدمة", "in service")}`
                  : lbl("غير معيّنة", "Not Assigned"),
                badge: notOperationalCount > 0 ? notOperationalCount : melAircraftCount > 0 ? melAircraftCount : myAircraftStatus.length > 0 ? myAircraftStatus.length : null,
                badgeColor: notOperationalCount > 0 ? "rose" : melAircraftCount > 0 ? "amber" : "emerald",
                onClick: () => setActiveView("aircraft-status"),
              },
              canSeeLoadsheet && {
                id: "loadsheet",
                threeDIcon: "loadsheet",
                icon: getResolvedIcon("loadsheet", Scale),
                label: lbl("اللودشيت", "Loadsheet"),
                subLabel: assignedAircraftRegs.length > 1
                  ? `${assignedAircraftRegs.length} ${lbl("طائرات معينة · التوازن والتوقيع", "Tails · W&B & Sign")}`
                  : assignedAircraftRegs.length === 1
                  ? `${myAircraftStatus[0]?.reg || rawAssignedAircrafts[0] || assignedAircraftRegs[0]} · ${lbl("التوازن والتوقيع الإلكتروني", "CG Envelope & E-Sign")}`
                  : lbl("حساب التوازن والتوقيع الإلكتروني", "W&B, Envelope & E-Sign"),
                badge: assignedAircraftRegs.length > 0 ? assignedAircraftRegs.length : null,
                badgeColor: "sky",
                onClick: () => setActiveView("loadsheet"),
              },
              canSeePerformance && {
                id: "performance",
                threeDIcon: "performance",
                icon: getResolvedIcon("performance", Gauge),
                label: lbl("أداء الطائرة (RTOW)", "Performance (RTOW)"),
                subLabel: lbl("تحليل المدرج · يدوي أو من رحلة", "Runway Analysis · Flight / Manual"),
                badge: "RTOW",
                badgeColor: "emerald",
                onClick: () => setActiveView("performance"),
              },
              canSeeGroundServices && {
                id: "ground-services",
                threeDIcon: "aircraft-status",
                icon: getResolvedIcon("ground-services", Wrench),
                label: lbl("خدمات الطيران", "Flight Services"),
                subLabel: lbl("متابعة المناولة الأرضية والخدمات الثماني", "Ground Handling & 8 Services Tracking"),
                onClick: () => setActiveView("ground-services"),
              },
              canViewGroundServicesDashboard && {
                id: "ground-services-dashboard",
                threeDIcon: "completed-flights",
                icon: getResolvedIcon("ground-services-dashboard", BarChart3),
                label: lbl("داشبورد خدمات الطيران", "Handling Dashboard"),
                subLabel: lbl("بحث ومتابعة وتعديل خدمات الرحلات", "Flight Services Tracking & Reports"),
                badge: handledCount > 0 ? handledCount : null,
                badgeColor: "sky",
                onClick: () => setActiveView("ground-services-dashboard"),
              },
              canSeeCerts && {
                id: "certificates",
                threeDIcon: "certificates",
                icon: getResolvedIcon("certificates", Award),
                label: lbl("الشهادات", "Certificates"),
                subLabel: lbl("الوثائق والمرفقات", "Licenses & Docs"),
                badge: canSeeFiles && myAttachments.length > 0 ? myAttachments.length : null,
                badgeColor: "sky",
                onClick: () => setActiveView("certificates"),
              },
              canSeeFTL && {
                id: "ftl",
                threeDIcon: "ftl",
                icon: getResolvedIcon("ftl", Clock),
                label: "FTL",
                subLabel: lbl("حدود الطيران والخدمة", "Duty & Flight Limits"),
                onClick: () => setActiveView("ftl"),
              },
              canSeeManuals && {
                id: "manuals",
                threeDIcon: "manuals",
                icon: getResolvedIcon("manuals", BookOpen),
                label: lbl("الأدلة", "Manuals"),
                subLabel: lbl("مكتبة العمليات", "Operations Library"),
                onClick: () => setActiveView("manuals"),
              },
              canSeeHours && {
                id: "hours",
                threeDIcon: "hours",
                icon: getResolvedIcon("hours", TrendingUp),
                label: lbl("ساعاتي", "My Hours"),
                subLabel: `${totalHours.blockHM || "00:00"} · ${totalHours.sectors || 0} ${lbl("قطاع", "sec")}`,
                badge: totalHours.blockHM || "00:00",
                badgeColor: "sky",
                onClick: () => setActiveView("hours"),
              },
              canSeeOperations && {
                id: "operations",
                threeDIcon: "operations",
                icon: getResolvedIcon("operations", PlaneTakeoff),
                label: lbl("العمليات", "Operations"),
                subLabel: lbl("الرحلات والطاقم", "Flights & Crew"),
                onClick: () => setActiveView("operations"),
              },
              canSeeFlightForms && {
                id: "flight-forms",
                threeDIcon: "flight-forms",
                icon: getResolvedIcon("flight-forms", FileCheck2),
                label: lbl("النماذج والجي دي", "Forms & GD"),
                subLabel: lbl("تحميل النماذج والإقرار", "Flight Forms & PDF"),
                onClick: () => setActiveView("flight-forms"),
              },
              canSeeJourneyLog && {
                id: "journey-log",
                threeDIcon: "journey-log",
                icon: getResolvedIcon("journey-log", ClipboardCheck),
                label: lbl("سجل الرحلة (JL)", "Journey Log"),
                subLabel: lbl("إدخال معطيات الرحلة 24H", "Post-Flight 24H Log"),
                badge: pendingJl || null,
                badgeColor: "sky",
                onClick: () => setActiveView("journey-log"),
              },
              canSeeCrew && {
                id: "crew",
                threeDIcon: "certificates",
                icon: getResolvedIcon("crew", Users),
                label: lbl("الأطقم", "Crew"),
                subLabel: lbl("معلومات الطاقم والوثائق", "Profiles & Docs"),
                badge: crewArr.length || null,
                badgeColor: "sky",
                onClick: () => setActiveView("crew"),
              },
              canSeeFleet && {
                id: "fleet",
                threeDIcon: "aircraft-status",
                icon: getResolvedIcon("fleet", Plane),
                label: lbl("الأسطول", "Fleet"),
                subLabel: lbl("معلومات الطائرات والمستندات", "Aircraft & Docs"),
                badge: fleetArr.length || null,
                badgeColor: "emerald",
                onClick: () => setActiveView("fleet"),
              },
              canSeeQuality && {
                id: "quality",
                threeDIcon: "certificates",
                icon: getResolvedIcon("quality", ShieldCheck),
                label: lbl("الجودة", "Quality"),
                subLabel: lbl("داشبورد ومعلومات الجودة", "Quality Dashboard & Info"),
                badge: null,
                badgeColor: "emerald",
                onClick: () => setActiveView("quality"),
              },
              canSeeTraining && {
                id: "training",
                threeDIcon: "manuals",
                icon: getResolvedIcon("training", GraduationCap),
                label: lbl("التدريب", "Training"),
                subLabel: lbl("داشبورد التدريب والمهام", "Training Dashboard & Tasks"),
                badge: null,
                badgeColor: "amber",
                onClick: () => setActiveView("training"),
              },
              canSeeMessages &&
                settings?.messagesEnabled !== false &&
                (settings?.messagesPlacement || "both") !== "main_bar" &&
                (settings?.messagesPlacement || "both") !== "hidden" &&
                settings?.messagesPortalTile !== false && {
                  id: "messages",
                  threeDIcon: "bell",
                  icon: getResolvedIcon("messages", Mail),
                  label: lbl("الرسائل", "Messages"),
                  subLabel: isMessagesAdmin
                    ? lbl("إرسال واستقبال رسائل المستخدمين", "Send & Receive User Messages")
                    : lbl("رسائل مسؤول النظام والردود", "Officer Messages & Replies"),
                  badge: (() => {
                    const cnt = getUnreadMessagesCount(portalMessages, targetUser, isMessagesAdmin);
                    return cnt > 0 ? cnt : null;
                  })(),
                  badgeColor: "rose",
                  onClick: () => setActiveView("messages"),
                },
              canSeeReports &&
                settings?.reportsEnabled !== false &&
                (settings?.reportsPlacement || "both") !== "main_bar" &&
                (settings?.reportsPlacement || "both") !== "hidden" &&
                settings?.reportsPortalTile !== false && {
                  id: "incident-reports",
                  threeDIcon: "bell",
                  icon: getResolvedIcon("incident-reports", Flag),
                  label: lbl("التبليغات", "Reports"),
                  subLabel: isReportsOfficer
                    ? lbl("عرض ومراجعة البلاغات الواردة", "Review Incoming Reports")
                    : lbl("إرسال بلاغ مع صورة أو مستند", "Submit Report & Attachments"),
                  badge: (() => {
                    const cnt = isReportsOfficer ? getNewIncidentReportsCount(portalIncidentReports) : 0;
                    return cnt > 0 ? cnt : null;
                  })(),
                  badgeColor: "rose",
                  onClick: () => setActiveView("incident-reports"),
                },
              canSeeTopManagement && {
                id: "top-management",
                threeDIcon: "top-management",
                icon: getResolvedIcon("top-management", Crown),
                label: lbl("الإدارة العليا والمدير العام", "Top Management & GM"),
                subLabel: lbl("الاعتمادات والتوجيهات والرقابة", "GM Decisions & Overview"),
                badge: tmPendingApprovalsCount > 0 ? tmPendingApprovalsCount : null,
                badgeColor: "rose",
                onClick: () => setActiveView("top-management"),
              },
              canUseVoiceAi && {
                id: "voice-ai",
                threeDIcon: "bell",
                icon: getResolvedIcon("voice-ai", Mic),
                label: lbl("الأوامر الصوتية", "Voice AI"),
                subLabel: canVoiceDispatch
                  ? lbl("رحلات · ميتار · نماذج · إضافة رحلة", "Flights · METAR · Forms · Dispatch")
                  : canVoiceForms
                  ? lbl("رحلات · ميتار · نماذج وواتساب", "Flights · METAR · Forms & WA")
                  : lbl("معلومات الرحلة والطقس بالصوت", "Voice Flight & METAR Info"),
                badge: "AI",
                badgeColor: "sky",
                onClick: () => setVoiceAiOpen(true),
              },
            ].filter(Boolean);

            const dashboardUid = String(
              targetUser?.id || targetUser?.username || user?.id || "default"
            )
              .trim()
              .toLowerCase();

            return (
              <PortalWidgetsDashboard
                uid={dashboardUid}
                THEME={THEME}
                darkMode={darkMode}
                isRtl={isRtl}
                externalEditMode={dashboardEditMode}
                onCloseExternalEdit={() => setDashboardEditMode(false)}
                iconItems={iconItems}
                hiddenIconIds={hiddenPortalIcons}
                onToggleIconVisibility={togglePortalIconVisibility}
                onResetHiddenIcons={showAllPortalIcons}
                onOpenView={(view) => setActiveView(view)}
                stats={{
                  canSeeSchedule,
                  canSeeMyRoster,
                  canSeeCompletedFlights,
                  canSeeCatering,
                  canSeeAircraft,
                  canSeeJourneyLog,
                  canSeeFleet,
                  canSeeCrew,
                  canSeeHours,
                  canSeeGroundServices,
                  canViewGroundServicesDashboard,
                  canSeeFlightForms,
                  canSeeTopManagement,
                  canSeeNotifications,
                  nextFlight: upcomingFlightsList[0] || null,
                  totalScheduledFlights: safeArray(portalFlights).length,
                  unreadAlertsCount: unreadAlerts.length,
                  totalAlertsCount: safeArray(notifications).length,
                  latestAlertText: latestAlert ? formatNotificationText(latestAlert, langMode) : "",
                  onOpenNotifications: () => setNotifOpen(true),
                  rosterTodayLabel: myRosterSummary.todayEntry
                    ? `${ROSTER_TYPES[myRosterSummary.todayEntry.type]?.icon || "📅"} ${lbl(
                        ROSTER_TYPES[myRosterSummary.todayEntry.type]?.label_ar || myRosterSummary.todayEntry.type,
                        ROSTER_TYPES[myRosterSummary.todayEntry.type]?.label_en || myRosterSummary.todayEntry.type
                      )}`
                    : lbl("لا توجد مناوبة اليوم", "No Duty Today"),
                  rosterUpcomingCount: myRosterSummary.upcomingCount || 0,
                  pendingJlCount: pendingJl,
                  totalJlTflPhotos: safeArray(jlPhotos).length + safeArray(ftlPhotos).length,
                  fleetTotalCount: fleetArr.length,
                  fleetOperationalCount: Math.max(0, fleetArr.length - notOperationalCount),
                  fleetNotOpCount: notOperationalCount,
                  fleetMelCount: melAircraftCount,
                  crewTotalCount: crewArr.length,
                  crewActiveCount: crewArr.filter((c) => c.status === "active").length,
                  totalBlockHM: totalHours.blockHM || "00:00",
                  totalSectors: totalHours.sectors || 0,
                  completedCount: portalCompletedBadgeCount || 0,
                  groundServicesCount: handledCount,
                  tmPendingApprovalsCount,
                }}
                renderIconTile={(ic, isDark) => (
                  <PortalCard
                    threeDIcon={ic.threeDIcon}
                    icon={ic.icon}
                    portalIconStyle={portalIconStyle}
                    watermarkLogoUrl={portalWatermarkLogo}
                    watermarkOpacity={portalWatermarkOpacity}
                    label={ic.label}
                    subLabel={ic.subLabel}
                    badge={ic.badge}
                    badgeColor={ic.badgeColor || "sky"}
                    onClick={ic.onClick}
                    THEME={THEME}
                    darkMode={isDark}
                  />
                )}
              />
            );
          })()
        )}
        </div>
      </main>

      {/* ═══ Overlay Views ═══ */}
      {activeView && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto"
          style={{
            ...activeVars,
            backgroundColor: THEME.bg,
            color: THEME.text,
          }}
          dir={isRtl ? "rtl" : "ltr"}
        >
          <div
            className="sticky top-0 z-20 shadow-sm"
            style={{
              backgroundColor: THEME.header,
              backdropFilter: "blur(12px)",
              borderBottom: `1px solid ${THEME.borderLight}`,
            }}
          >
            <div className="w-full max-w-6xl mx-auto px-3 py-2 flex justify-between items-center gap-2.5 min-h-[52px]">
              <div className="flex items-center gap-2.5 min-w-0">
                <ThreeDIcon
                  name={activeView}
                  size={24}
                  theme={THEME}
                  darkMode={darkMode}
                  interactive={false}
                  className="shrink-0"
                />
                <h2
                  className="font-bold text-sm sm:text-base truncate"
                  style={{ color: THEME.text }}
                >
                  {viewTitleMap[activeView] || activeView}
                </h2>
              </div>
              <button
                onClick={() => setActiveView(null)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 text-xs font-bold border shrink-0"
                style={{
                  backgroundColor: THEME.card,
                  borderColor: THEME.borderLight,
                  color: THEME.text,
                }}
              >
                <X className="w-4 h-4" />
                <span>{lbl("إغلاق", "Close")}</span>
              </button>
            </div>
          </div>

          <div className="w-full max-w-6xl mx-auto p-2.5 sm:p-4 pb-10">
            {/* ═══════════ SCHEDULE ═══════════ */}
            {activeView === "schedule" && canSeeSchedule && (() => {
              const showAllActive = canViewAllSchedule;
              const scheduleCalendarFlights = showAllActive ? (flights || []) : myFlights;
              const activeSelectedFlight = selectedFlight
                ? scheduleCalendarFlights.find((f) => String(f.id) === String(selectedFlight.id)) ||
                  (flights || []).find((f) => String(f.id) === String(selectedFlight.id)) ||
                  selectedFlight
                : null;
              const thisFlightPhotos = activeSelectedFlight
                ? (jlPhotos || []).filter((p) => String(p.flightId) === String(activeSelectedFlight.id))
                : [];
              const thisFlightFtlPhotos = activeSelectedFlight
                ? (ftlPhotos || []).filter(
                    (p) =>
                      String(p.flightId) === String(activeSelectedFlight.id) ||
                      (p.flightNo === activeSelectedFlight.flightNo &&
                        p.flightDate === String(activeSelectedFlight.std || "").slice(0, 10))
                  )
                : [];

              return (
                <div className="space-y-3">
                  {!myCrewData?.id && !showAllActive && (
                    <div
                      className="px-3.5 py-2.5 rounded-xl border text-xs font-medium"
                      style={{
                        backgroundColor: THEME.card,
                        borderColor: THEME.borderLight,
                        color: THEME.textMuted,
                      }}
                    >
                      {lbl(
                        "يعرض هذا القسم الرحلات المعيّنة لك فقط.",
                        "This view displays flights assigned to you only."
                      )}
                    </div>
                  )}

                  <CalendarView
                    flights={scheduleCalendarFlights}
                    selectedDate={selectedDateForCalendar}
                    setSelectedDate={setSelectedDateForCalendar}
                    timeMode="UTC"
                    isPast={(f) => {
                      if (!f.std) return false;
                      const a = f.actual || {};
                      const isCompleted = a.std && a.sta;
                      if (isCompleted) return false;
                      return (
                        new Date(f.std).getTime() < Date.now() - 30 * 60 * 1000
                      );
                    }}
                    crew={crew}
                    hideInlineCaptureButtons={true}
                    enableJlPhoto={enableScheduleJlPhoto}
                    jlPhotoCountsByFlight={jlPhotoCountsByFlight}
                    enableFtlPhoto={enableScheduleJlPhoto}
                    ftlPhotoCountsByFlight={ftlPhotoCountsByFlight}
                    onAirportClick={(code, flightDate) => {
                      if (code) setAirportCardTarget({ code, flightDate });
                    }}
                    onSelectFlight={(flight) => {
                      setJlPhotoTflInput(flight?.actual?.flightLogRef || "");
                      setJlPhotoNotesInput("");
                      setFtlPhotoRefInput("");
                      setFtlPhotoNotesInput("");
                      setSchedulePhotoTab(null);
                      setSelectedFlight(flight);
                    }}
                  />

                  {/* Full-Page Smooth Modern Flight Information & Documents View */}
                  {activeSelectedFlight && (() => {
                    const f = activeSelectedFlight;
                    const act = f.actual || {};
                    const allAcft = [...(fleet || []), ...(fleetLocal || [])];
                    const acftInfo = allAcft.find(
                      (a) => normalizeReg(a.reg) === normalizeReg(f.acft)
                    );
                    const legs = Array.isArray(f.legs) ? f.legs : [];
                    const alternates = [f.altn, f.altn2].filter(
                      (x) => x && String(x).trim()
                    );
                    const blockActualDur =
                      act.std && act.sta
                        ? calcDuration(act.std, act.sta)
                        : act.blockHours || "—";
                    const flightActualDur =
                      act.takeoff && act.landing
                        ? calcDuration(act.takeoff, act.landing)
                        : act.flightHours || "—";
                    const hasFuelInfo = Boolean(
                      f.fuel?.blockFuel ||
                        f.fuel?.tripFuel ||
                        f.fuel?.uplift ||
                        act.fuelRemain ||
                        act.fuelUplift ||
                        act.fuelBurn
                    );
                    const hasWbInfo = Boolean(
                      f.wb?.zfw || f.wb?.tow || f.wb?.ldw || f.wb?.cg || f.wb?.doi
                    );

                    const renderAirportBtn = (icao, labelText, subTime, actTime) => {
                      const code = String(icao || "").trim().toUpperCase();
                      return (
                        <div className="text-center min-w-[84px]">
                          <div
                            className="text-[10px] uppercase font-bold"
                            style={{ color: THEME.textMuted }}
                          >
                            {labelText}
                          </div>
                          {code ? (
                            <button
                              type="button"
                              onClick={() =>
                                setAirportCardTarget({
                                  code,
                                  flightDate: f.std,
                                })
                              }
                              className="group mt-0.5 inline-flex flex-col items-center px-2.5 py-1 rounded-xl border transition hover:scale-105 cursor-pointer"
                              style={{
                                backgroundColor: THEME.card,
                                borderColor: THEME.accent,
                              }}
                              title={lbl(
                                "اضغط لعرض بطاقة معلومات المطار والطقس",
                                "Click for full airport card & weather"
                              )}
                            >
                              <span
                                className="text-xl sm:text-2xl font-black font-mono flex items-center gap-1"
                                style={{ color: THEME.text }}
                              >
                                <span>{code}</span>
                                <Compass
                                  className="w-3.5 h-3.5 opacity-70 group-hover:opacity-100 transition"
                                  style={{ color: THEME.accent }}
                                />
                              </span>
                              <span
                                className="text-[9px] font-bold"
                                style={{ color: THEME.accent }}
                              >
                                {lbl("بطاقة المطار", "Airport Card")}
                              </span>
                            </button>
                          ) : (
                            <div
                              className="text-2xl font-black font-mono mt-0.5"
                              style={{ color: THEME.text }}
                            >
                              —
                            </div>
                          )}
                          {subTime && (
                            <div
                              className="text-xs font-bold font-mono tabular-nums mt-1"
                              style={{ color: THEME.accent }}
                            >
                              {subTime}
                            </div>
                          )}
                          {actTime && (
                            <div className="text-[10px] font-mono tabular-nums text-emerald-500 font-bold">
                              ACT {actTime}
                            </div>
                          )}
                        </div>
                      );
                    };

                    const flightDocs = Array.isArray(f.flightDocuments) ? f.flightDocuments : [];
                    const depHandlerResolved = resolveHandlingCompanyInfo(
                      f.depHandling,
                      f.dep,
                      handlingCatalog,
                      flights,
                      f.depHandlingInfo
                    );
                    const arrHandlerResolved = resolveHandlingCompanyInfo(
                      f.arrHandling,
                      f.arr,
                      handlingCatalog,
                      flights,
                      f.arrHandlingInfo
                    );
                    const hasPermitsInfo = Boolean(
                      f.departurePermit || f.landingPermit || f.overflightPermit || f.permits
                    );
                    const hasHandlingInfo = Boolean(
                      f.depHandling || f.arrHandling || f.handling || f.fbo || f.services
                    );
                    const allBriefSectors = [
                      {
                        label: "S1",
                        flightNo: f.flightNo,
                        dep: f.dep,
                        arr: f.arr,
                        std: f.std,
                        sta: f.sta,
                        pax: f.pax,
                        acft: f.acft,
                        depHandling: f.depHandling,
                        arrHandling: f.arrHandling,
                        depHandlingInfo: depHandlerResolved,
                        arrHandlingInfo: arrHandlerResolved,
                        departurePermit: f.departurePermit || "",
                        landingPermit: f.landingPermit || "",
                        overflightPermit: f.overflightPermit || "",
                        permits: f.permits || "",
                        altn: f.altn || "",
                        altn2: f.altn2 || "",
                        services: f.services || "",
                      },
                      ...legs.map((lg, idx) => ({
                        label: `S${idx + 2}`,
                        flightNo: lg.flightNo || f.flightNo,
                        dep: lg.dep,
                        arr: lg.arr,
                        std: lg.std,
                        sta: lg.sta,
                        pax: lg.pax,
                        acft: lg.acft || f.acft,
                        depHandling: lg.depHandling || f.depHandling || "",
                        arrHandling: lg.arrHandling || f.arrHandling || "",
                        depHandlingInfo: resolveHandlingCompanyInfo(
                          lg.depHandling || f.depHandling,
                          lg.dep,
                          handlingCatalog,
                          flights,
                          lg.depHandlingInfo || f.depHandlingInfo
                        ),
                        arrHandlingInfo: resolveHandlingCompanyInfo(
                          lg.arrHandling || f.arrHandling,
                          lg.arr,
                          handlingCatalog,
                          flights,
                          lg.arrHandlingInfo || f.arrHandlingInfo
                        ),
                        departurePermit: lg.departurePermit || f.departurePermit || "",
                        landingPermit: lg.landingPermit || f.landingPermit || "",
                        overflightPermit: lg.overflightPermit || f.overflightPermit || "",
                        permits: lg.permits || f.permits || "",
                        altn: lg.altn || "",
                        altn2: lg.altn2 || "",
                        services: lg.services || "",
                      })),
                    ];
                    const BackChevron = langMode === "en" ? ArrowLeft : ArrowRight;

                    return (
                    <div
                      ref={scheduleDetailRef}
                      dir={langMode === "en" ? "ltr" : "rtl"}
                      className="fixed inset-0 z-[55] flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200"
                      style={{
                        backgroundColor: THEME.bg,
                        color: THEME.text,
                      }}
                    >
                      {/* Full-Page Sticky Header Strip */}
                      <div
                        className="px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 shrink-0 shadow-sm safe-top"
                        style={{
                          background: THEME.gradient,
                          color: "#ffffff",
                        }}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => setSelectedFlight(null)}
                            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl hover:bg-white/20 active:scale-95 transition cursor-pointer shrink-0"
                            title={lbl("رجوع للجدول", "Back to Schedule")}
                            aria-label={lbl("رجوع", "Back")}
                          >
                            <BackChevron className="w-5 h-5" />
                          </button>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-black font-mono text-base sm:text-lg tracking-tight">
                                {f.flightNo}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-black/20 font-mono text-[11px] font-bold">
                                {f.acft || "—"}
                                {(acftInfo?.type || f.acftType)
                                  ? ` · ${acftInfo?.type || f.acftType}`
                                  : ""}
                              </span>
                              {f.tripNo && (
                                <span className="px-2 py-0.5 rounded-md bg-white/15 font-mono text-[10px] font-bold">
                                  #{f.tripNo}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-white/85 font-mono truncate">
                              {fmtShortDate(f.std)} · {f.dep || "—"} → {f.arr || "—"} · {calcDuration(f.std, f.sta)}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold border bg-black/25 border-white/20 text-white">
                            {f.status || "SCHEDULED"}
                          </span>
                        </div>
                      </div>

                      {/* Full-Page Scrollable Content Container */}
                      <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-3.5 pb-12">
                        <div className="max-w-3xl mx-auto space-y-3">
                          {/* Card 1: Clean Route, Airports & Times */}
                          <div
                            className="p-3.5 sm:p-4 rounded-2xl border shadow-2xs space-y-3"
                            style={{
                              backgroundColor: THEME.card,
                              borderColor: THEME.borderLight,
                            }}
                          >
                            <div className="flex items-center justify-between gap-2 sm:gap-4">
                              {renderAirportBtn(
                                f.dep,
                                lbl("المغادرة (DEP)", "DEP"),
                                f.std ? `${fmtHM(f.std)}Z` : "—",
                                act.std ? `${fmtHM(act.std)}Z` : ""
                              )}

                              <div className="flex-1 flex flex-col items-center px-1 sm:px-2">
                                <span
                                  className="text-[11px] font-mono font-bold tabular-nums mb-1"
                                  style={{ color: THEME.textMuted }}
                                >
                                  {calcDuration(f.std, f.sta)}
                                </span>
                                <div className="w-full flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                  <div
                                    className="flex-1 border-t-2 border-dashed"
                                    style={{ borderColor: THEME.borderLight }}
                                  />
                                  <Plane
                                    className="w-4 h-4 shrink-0"
                                    style={{ color: THEME.accent }}
                                  />
                                  <div
                                    className="flex-1 border-t-2 border-dashed"
                                    style={{ borderColor: THEME.borderLight }}
                                  />
                                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                                </div>
                                <span
                                  className="text-[10px] font-mono mt-1 text-center"
                                  style={{ color: THEME.textMuted }}
                                >
                                  {act.flightLogRef
                                    ? `JL #${act.flightLogRef}`
                                    : f.flightNature === "FERRY"
                                    ? "FERRY"
                                    : `PAX${f.pax !== undefined && f.pax !== null && f.pax !== "" ? ` (${f.pax})` : ""}`}
                                </span>
                              </div>

                              {renderAirportBtn(
                                f.arr,
                                lbl("الوصول (ARR)", "ARR"),
                                f.sta ? `${fmtHM(f.sta)}Z` : "—",
                                act.sta ? `${fmtHM(act.sta)}Z` : ""
                              )}
                            </div>

                            {/* Alternates, Route & Actual Times */}
                            {(alternates.length > 0 || f.route || act.std || act.takeoff || act.landing || act.sta || act.delayCode) && (
                              <div className="pt-2 border-t space-y-2 text-[11px]" style={{ borderColor: THEME.borderLight }}>
                                {alternates.length > 0 && (
                                  <div className="flex items-center flex-wrap gap-1.5">
                                    <span className="font-bold text-[10px] uppercase" style={{ color: THEME.textMuted }}>
                                      {lbl("البديلة (ALTN):", "Alternates:")}
                                    </span>
                                    {alternates.map((altCode, aIdx) => (
                                      <button
                                        key={`${altCode}-${aIdx}`}
                                        type="button"
                                        onClick={() =>
                                          setAirportCardTarget({
                                            code: String(altCode).trim().toUpperCase(),
                                            flightDate: f.std,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono font-bold text-[11px] hover:opacity-80 cursor-pointer border"
                                        style={{
                                          backgroundColor: THEME.surfaceSubtle,
                                          borderColor: THEME.borderLight,
                                          color: THEME.accent,
                                        }}
                                      >
                                        <Compass className="w-3 h-3" />
                                        <span>{String(altCode).trim().toUpperCase()}</span>
                                      </button>
                                    ))}
                                  </div>
                                )}

                                {f.route && (
                                  <div className="font-mono text-[10.5px] break-all" style={{ color: THEME.textMuted }}>
                                    <span className="font-bold" style={{ color: THEME.text }}>
                                      {lbl("المسار:", "ATS:")}{" "}
                                    </span>
                                    {f.route}
                                  </div>
                                )}

                                {(act.std || act.takeoff || act.landing || act.sta || act.delayCode) && (
                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono text-[10.5px] tabular-nums">
                                    <div className="px-2.5 py-1.5 rounded-lg" style={{ backgroundColor: THEME.surfaceSubtle }}>
                                      <span className="opacity-65">BLOFF </span>
                                      <span className="font-bold text-emerald-500">
                                        {act.std ? `${fmtHM(act.std)}Z` : "—"}
                                      </span>
                                    </div>
                                    <div className="px-2.5 py-1.5 rounded-lg" style={{ backgroundColor: THEME.surfaceSubtle }}>
                                      <span className="opacity-65">T/O </span>
                                      <span className="font-bold text-sky-500">
                                        {act.takeoff ? `${fmtHM(act.takeoff)}Z` : "—"}
                                      </span>
                                    </div>
                                    <div className="px-2.5 py-1.5 rounded-lg" style={{ backgroundColor: THEME.surfaceSubtle }}>
                                      <span className="opacity-65">LDG </span>
                                      <span className="font-bold text-sky-500">
                                        {act.landing ? `${fmtHM(act.landing)}Z` : "—"}
                                      </span>
                                    </div>
                                    <div className="px-2.5 py-1.5 rounded-lg" style={{ backgroundColor: THEME.surfaceSubtle }}>
                                      <span className="opacity-65">BLON </span>
                                      <span className="font-bold text-emerald-500">
                                        {act.sta ? `${fmtHM(act.sta)}Z` : "—"}
                                      </span>
                                    </div>
                                  </div>
                                )}

                                {(blockActualDur !== "—" || flightActualDur !== "—" || act.delayCode) && (
                                  <div className="flex flex-wrap items-center gap-2.5 text-[10.5px] font-mono tabular-nums">
                                    {blockActualDur !== "—" && (
                                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                        BLK {blockActualDur}
                                      </span>
                                    )}
                                    {flightActualDur !== "—" && (
                                      <span className="text-sky-600 dark:text-sky-400 font-bold">
                                        FLT {flightActualDur}
                                      </span>
                                    )}
                                    {act.delayCode && (
                                      <span className="text-amber-600 dark:text-amber-400 font-bold">
                                        DLY {act.delayCode}
                                        {act.delayMinutes ? ` (${act.delayMinutes}m)` : ""}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Card 2: Operational Info, Ground Handling & Fuel/WB */}
                          <div
                            className="p-3.5 sm:p-4 rounded-2xl border shadow-2xs space-y-3"
                            style={{
                              backgroundColor: THEME.card,
                              borderColor: THEME.borderLight,
                            }}
                          >
                            <div className="grid grid-cols-3 gap-2.5 text-xs">
                              <div>
                                <div className="text-[10px] uppercase font-bold" style={{ color: THEME.textMuted }}>
                                  {lbl("وظيفتي", "My Position")}
                                </div>
                                <div className="font-bold font-mono mt-0.5" style={{ color: THEME.accent }}>
                                  {getMyPosition(f)}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] uppercase font-bold" style={{ color: THEME.textMuted }}>
                                  {lbl("الطائرة", "Aircraft")}
                                </div>
                                <div className="font-bold font-mono mt-0.5" style={{ color: THEME.text }}>
                                  {f.acft || "—"}
                                  {acftInfo?.type ? ` · ${acftInfo.type}` : ""}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] uppercase font-bold" style={{ color: THEME.textMuted }}>
                                  {lbl("الركاب / الشحن", "PAX / Cargo")}
                                </div>
                                <div className="font-bold font-mono mt-0.5" style={{ color: THEME.text }}>
                                  {f.pax ?? 0} PAX
                                  {f.cargo ? ` · ${f.cargo}kg` : ""}
                                  {f.baggage ? ` · BAG ${f.baggage}` : ""}
                                </div>
                              </div>
                            </div>

                            {(f.client || f.assignee || hasPermitsInfo || f.paxManifest) && (
                              <div className="space-y-2 pt-2 border-t text-xs" style={{ borderColor: THEME.borderLight }}>
                                {(f.client || f.assignee || f.paxManifest) && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                    {(f.client || f.assignee) && (
                                      <div>
                                        <span style={{ color: THEME.textMuted }}>{lbl("العميل:", "Client:")} </span>
                                        <span className="font-bold" style={{ color: THEME.text }}>
                                          {f.client || f.assignee}
                                        </span>
                                      </div>
                                    )}
                                    {f.paxManifest && (
                                      <div className="sm:col-span-2">
                                        <span style={{ color: THEME.textMuted }}>{lbl("الركاب:", "Manifest:")} </span>
                                        <span className="font-bold" style={{ color: THEME.text }}>{f.paxManifest}</span>
                                      </div>
                                    )}
                                  </div>
                                )}
                                {hasPermitsInfo && (
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                                    {f.departurePermit && (
                                      <div className="px-2.5 py-1.5 rounded-xl border text-[11px]" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                        <div className="text-[9.5px] font-bold uppercase" style={{ color: THEME.textMuted }}>
                                          {lbl("تصريح الإقلاع", "DEP Permit")}
                                        </div>
                                        <div className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                          {f.departurePermit}
                                        </div>
                                      </div>
                                    )}
                                    {f.landingPermit && (
                                      <div className="px-2.5 py-1.5 rounded-xl border text-[11px]" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                        <div className="text-[9.5px] font-bold uppercase" style={{ color: THEME.textMuted }}>
                                          {lbl("تصريح الهبوط", "LDG Permit")}
                                        </div>
                                        <div className="font-mono font-bold text-sky-600 dark:text-sky-400">
                                          {f.landingPermit}
                                        </div>
                                      </div>
                                    )}
                                    {f.overflightPermit && (
                                      <div className="px-2.5 py-1.5 rounded-xl border text-[11px]" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                        <div className="text-[9.5px] font-bold uppercase" style={{ color: THEME.textMuted }}>
                                          {lbl("تصريح العبور", "OVF Permit")}
                                        </div>
                                        <div className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                                          {f.overflightPermit}
                                        </div>
                                      </div>
                                    )}
                                    {f.permits && (
                                      <div className="sm:col-span-3 text-[11px]">
                                        <span style={{ color: THEME.textMuted }}>{lbl("مرجع التصاريح:", "Permits Ref:")} </span>
                                        <span className="font-bold" style={{ color: THEME.text }}>{f.permits}</span>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Departure & Arrival Ground Handling Info */}
                            {hasHandlingInfo && (
                              <div className="pt-2 border-t space-y-2" style={{ borderColor: THEME.borderLight }}>
                                <div className="text-[10.5px] font-bold uppercase flex items-center gap-1.5" style={{ color: THEME.textMuted }}>
                                  <Building2 className="w-3.5 h-3.5 text-sky-500" />
                                  <span>{lbl("شركات الهاندلينج والخدمات الأرضية", "Ground Handling")}</span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {f.depHandling && (
                                    <div className="p-2.5 rounded-xl border text-xs space-y-0.5" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                      <div className="flex items-center gap-1 text-[10px] font-bold text-sky-500">
                                        <PlaneTakeoff className="w-3 h-3" />
                                        <span>{lbl("هاندلينج الإقلاع", "DEP Handling")} ({f.dep || "—"})</span>
                                      </div>
                                      <div className="font-bold">{f.depHandling}</div>
                                      {depHandlerResolved && (depHandlerResolved.vhf || depHandlerResolved.phone || depHandlerResolved.email || depHandlerResolved.contactPerson) && (
                                        <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[10px]" style={{ color: THEME.textMuted }}>
                                          {depHandlerResolved.contactPerson && <span>{depHandlerResolved.contactPerson}</span>}
                                          {depHandlerResolved.vhf && <span>VHF {depHandlerResolved.vhf}</span>}
                                          {depHandlerResolved.phone && <span>{depHandlerResolved.phone}</span>}
                                          {depHandlerResolved.email && <span>{depHandlerResolved.email}</span>}
                                        </div>
                                      )}
                                      {depHandlerResolved?.servicesNotes && (
                                        <div className="text-[10px]" style={{ color: THEME.textMuted }}>
                                          {depHandlerResolved.servicesNotes}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                  {f.arrHandling && (
                                    <div className="p-2.5 rounded-xl border text-xs space-y-0.5" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                      <div className="flex items-center gap-1 text-[10px] font-bold text-indigo-500">
                                        <PlaneLanding className="w-3 h-3" />
                                        <span>{lbl("هاندلينج الهبوط", "ARR Handling")} ({f.arr || "—"})</span>
                                      </div>
                                      <div className="font-bold">{f.arrHandling}</div>
                                      {arrHandlerResolved && (arrHandlerResolved.vhf || arrHandlerResolved.phone || arrHandlerResolved.email || arrHandlerResolved.contactPerson) && (
                                        <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[10px]" style={{ color: THEME.textMuted }}>
                                          {arrHandlerResolved.contactPerson && <span>{arrHandlerResolved.contactPerson}</span>}
                                          {arrHandlerResolved.vhf && <span>VHF {arrHandlerResolved.vhf}</span>}
                                          {arrHandlerResolved.phone && <span>{arrHandlerResolved.phone}</span>}
                                          {arrHandlerResolved.email && <span>{arrHandlerResolved.email}</span>}
                                        </div>
                                      )}
                                      {arrHandlerResolved?.servicesNotes && (
                                        <div className="text-[10px]" style={{ color: THEME.textMuted }}>
                                          {arrHandlerResolved.servicesNotes}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                                {(f.handling || f.fbo) && !f.depHandling && !f.arrHandling && (
                                  <div className="text-xs">
                                    <span style={{ color: THEME.textMuted }}>{lbl("الهاندلنج:", "Handling:")} </span>
                                    <span className="font-bold">{f.handling || f.fbo}</span>
                                  </div>
                                )}
                                {f.services && (
                                  <div className="text-xs">
                                    <span style={{ color: THEME.textMuted }}>{lbl("الخدمات:", "Services:")} </span>
                                    <span className="font-medium">{f.services}</span>
                                  </div>
                                )}
                              </div>
                            )}

                            {(hasFuelInfo || hasWbInfo) && (
                              <div className="flex flex-wrap gap-3 pt-2 border-t text-[11px] font-mono tabular-nums" style={{ borderColor: THEME.borderLight }}>
                                {hasFuelInfo && (
                                  <span className="inline-flex items-center gap-1 font-bold" style={{ color: THEME.text }}>
                                    <Fuel className="w-3.5 h-3.5 text-amber-500" />
                                    {f.fuel?.blockFuel ? `BLK:${f.fuel.blockFuel}` : ""}
                                    {f.fuel?.tripFuel ? ` TRIP:${f.fuel.tripFuel}` : ""}
                                    {act.fuelUplift ? ` UPL:${act.fuelUplift}` : ""}
                                    {act.fuelRemain ? ` REM:${act.fuelRemain}` : ""}
                                  </span>
                                )}
                                {hasWbInfo && (
                                  <span className="inline-flex items-center gap-1 font-bold" style={{ color: THEME.text }}>
                                    <Scale className="w-3.5 h-3.5 text-indigo-500" />
                                    {f.wb?.zfw ? `ZFW:${f.wb.zfw}` : ""}
                                    {f.wb?.tow ? ` TOW:${f.wb.tow}` : ""}
                                    {f.wb?.ldw ? ` LDW:${f.wb.ldw}` : ""}
                                    {f.wb?.cg ? ` CG:${f.wb.cg}` : ""}
                                  </span>
                                )}
                              </div>
                            )}

                            {(f.notes || act.notes) && (
                              <div
                                className="text-xs px-3 py-2 rounded-xl border space-y-1"
                                style={{
                                  backgroundColor: THEME.surfaceSubtle,
                                  borderColor: THEME.borderLight,
                                  color: THEME.textMuted,
                                }}
                              >
                                {f.notes && <div>📝 {f.notes}</div>}
                                {act.notes && <div>📋 {act.notes}</div>}
                              </div>
                            )}
                          </div>

                          {/* Card 3: Full Flight Crew Roster (NO Phone call icons) */}
                          <div
                            className="p-3.5 sm:p-4 rounded-2xl border shadow-2xs space-y-2.5"
                            style={{
                              backgroundColor: THEME.card,
                              borderColor: THEME.borderLight,
                            }}
                          >
                            <div className="text-[11px] uppercase font-bold flex items-center justify-between" style={{ color: THEME.textMuted }}>
                              <span>{lbl("طاقم الرحلة", "Flight Crew")}</span>
                              <span className="font-mono">{(f.crewSlots || []).length}</span>
                            </div>
                            {(f.crewSlots || []).length === 0 ? (
                              <div className="text-xs py-1" style={{ color: THEME.textMuted }}>
                                {lbl("لم يتم تعيين طاقم لهذه الرحلة", "Crew not assigned")}
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {(f.crewSlots || []).map((slot, i) => {
                                  const m = crew.find((c) => c.id === slot.crewId);
                                  if (!m) return null;
                                  const isMe = m.id === myCrewData.id;
                                  return (
                                    <div
                                      key={i}
                                      className="px-3 py-2 rounded-xl text-xs font-bold border flex items-center justify-between gap-2"
                                      style={{
                                        backgroundColor: isMe
                                          ? `${THEME.accent}18`
                                          : THEME.surfaceSubtle,
                                        color: isMe ? THEME.accent : THEME.text,
                                        borderColor: isMe
                                          ? THEME.accent
                                          : THEME.borderLight,
                                      }}
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 shrink-0">
                                          {POS_SHORT_MAP[slot.position] || slot.position}
                                        </span>
                                        <span className="truncate">{m.fullName || m.empNo}</span>
                                      </div>
                                      {m.empNo && (
                                        <span className="font-mono text-[10px] opacity-65 shrink-0">
                                          {m.empNo}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {/* Card 4 + 4B Side-by-Side: Flight Documents & Flight Brief (فلايت بريف) */}
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
                            {/* Card 4: Flight Documents (ملف / مستندات الرحلة — عرض أو تحميل) */}
                            <div
                              className="p-3.5 sm:p-4 rounded-2xl border shadow-2xs space-y-2.5"
                              style={{
                                backgroundColor: THEME.card,
                                borderColor: THEME.borderLight,
                              }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="text-[11px] uppercase font-bold flex items-center gap-1.5" style={{ color: THEME.textMuted }}>
                                  <FileText className="w-3.5 h-3.5 text-amber-500" />
                                  <span>{lbl("ملف ومستندات الرحلة", "Flight Documents")}</span>
                                </div>
                                <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
                                  {flightDocs.length}
                                </span>
                              </div>

                              {flightDocs.length === 0 ? (
                                <div
                                  className="p-4 rounded-xl border border-dashed text-center text-xs"
                                  style={{ borderColor: THEME.borderLight, color: THEME.textMuted }}
                                >
                                  {lbl("لا توجد ملفات مرفقة لهذه الرحلة", "No flight files attached yet")}
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  {flightDocs.map((doc) => {
                                    const viewSrc = doc.fileId
                                      ? `/api/drive-file/${doc.fileId}`
                                      : doc.proxyUrl || doc.url || doc.fileUrl || "";
                                    const dlSrc = doc.fileUrl || viewSrc;
                                    const isImg =
                                      /^image\//i.test(doc.mimeType || "") ||
                                      /\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(doc.fileName || doc.title || "");
                                    const sizeKb = doc.size ? `${Math.max(1, Math.round(doc.size / 1024))} KB` : "";

                                    return (
                                      <div
                                        key={doc.id}
                                        className="p-2.5 rounded-xl border flex items-center justify-between gap-2"
                                        style={{
                                          backgroundColor: THEME.surfaceSubtle,
                                          borderColor: THEME.borderLight,
                                        }}
                                      >
                                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                          <div className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                                            <FileText className="w-4 h-4" />
                                          </div>
                                          <div className="min-w-0 flex-1">
                                            <div className="text-xs font-bold truncate" style={{ color: THEME.text }}>
                                              {doc.title || doc.fileName}
                                            </div>
                                            <div className="text-[10.5px] font-mono truncate" style={{ color: THEME.textMuted }}>
                                              {doc.fileName}
                                              {sizeKb ? ` · ${sizeKb}` : ""}
                                            </div>
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                          {viewSrc && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setPreviewDoc({
                                                  name: doc.title || doc.fileName || "Flight File",
                                                  url: viewSrc,
                                                  downloadUrl: dlSrc,
                                                  isImage: isImg,
                                                })
                                              }
                                              className="min-h-[38px] px-2.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition hover:opacity-85 cursor-pointer"
                                              style={{
                                                backgroundColor: THEME.card,
                                                borderColor: THEME.borderLight,
                                                color: THEME.accent,
                                              }}
                                            >
                                              <Eye className="w-3.5 h-3.5" />
                                              <span>{lbl("عرض", "View")}</span>
                                            </button>
                                          )}
                                          {dlSrc && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                downloadPhotoAsset(
                                                  toDisplayImageUrl(dlSrc) || dlSrc,
                                                  doc.fileName || doc.title || "flight_file"
                                                ).catch(() => {})
                                              }
                                              className="min-h-[38px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                                            >
                                              <Download className="w-3.5 h-3.5" />
                                              <span>{lbl("تحميل", "Download")}</span>
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            {/* Card 4B: Flight Brief (فلايت بريف — معلومات الرحلة، السكترات، الهاندلينج، التصاريح) */}
                            <div
                              className="p-3.5 sm:p-4 rounded-2xl border shadow-2xs space-y-2.5"
                              style={{
                                backgroundColor: THEME.card,
                                borderColor: THEME.borderLight,
                              }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="text-[11px] uppercase font-bold flex items-center gap-1.5" style={{ color: THEME.textMuted }}>
                                  <FileCheck2 className="w-3.5 h-3.5 text-sky-500" />
                                  <span>{lbl("فلايت بريف", "Flight Brief")}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setBriefModalOpen(true)}
                                  className="min-h-[34px] px-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>{lbl("عرض كامل / طباعة", "Full Brief / Print")}</span>
                                </button>
                              </div>

                              {/* Brief Key Summary */}
                              <div
                                className="p-2.5 rounded-xl border grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]"
                                style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                              >
                                <div>
                                  <div className="text-[9.5px] uppercase font-bold" style={{ color: THEME.textMuted }}>
                                    {lbl("الرحلة / الطائرة", "FLT / ACFT")}
                                  </div>
                                  <div className="font-mono font-bold">
                                    {f.flightNo} · {f.acft || "—"}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[9.5px] uppercase font-bold" style={{ color: THEME.textMuted }}>
                                    {lbl("التاريخ والقطاعات", "Date & Sectors")}
                                  </div>
                                  <div className="font-mono font-bold">
                                    {fmtShortDate(f.std)} · {allBriefSectors.length} {lbl("قطاع", "sec")}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[9.5px] uppercase font-bold" style={{ color: THEME.textMuted }}>
                                    {lbl("الوقود / الحمولة", "Fuel / Load")}
                                  </div>
                                  <div className="font-mono font-bold">
                                    {f.pax ?? 0} PAX
                                    {f.fuel?.blockFuel ? ` · BLK ${f.fuel.blockFuel}` : ""}
                                  </div>
                                </div>
                              </div>

                              {/* Brief Permits Strip */}
                              <div className="space-y-1">
                                <div className="text-[10px] font-bold uppercase flex items-center gap-1" style={{ color: THEME.textMuted }}>
                                  <ShieldCheck className="w-3 h-3 text-emerald-500" />
                                  <span>{lbl("تصاريح الرحلة", "Permits & Clearances")}</span>
                                </div>
                                <div className="grid grid-cols-3 gap-1.5 text-[10.5px]">
                                  <div className="px-2 py-1.5 rounded-lg border" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                    <div className="text-[9px] font-bold" style={{ color: THEME.textMuted }}>
                                      {lbl("الإقلاع", "DEP")}
                                    </div>
                                    <div className="font-mono font-bold truncate">
                                      {f.departurePermit || "—"}
                                    </div>
                                  </div>
                                  <div className="px-2 py-1.5 rounded-lg border" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                    <div className="text-[9px] font-bold" style={{ color: THEME.textMuted }}>
                                      {lbl("الهبوط", "LDG")}
                                    </div>
                                    <div className="font-mono font-bold truncate">
                                      {f.landingPermit || "—"}
                                    </div>
                                  </div>
                                  <div className="px-2 py-1.5 rounded-lg border" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                    <div className="text-[9px] font-bold" style={{ color: THEME.textMuted }}>
                                      {lbl("العبور", "OVF")}
                                    </div>
                                    <div className="font-mono font-bold truncate">
                                      {f.overflightPermit || "—"}
                                    </div>
                                  </div>
                                </div>
                                {f.permits && (
                                  <div className="text-[10.5px] px-2 py-1 rounded-lg" style={{ backgroundColor: THEME.surfaceSubtle, color: THEME.textMuted }}>
                                    {f.permits}
                                  </div>
                                )}
                              </div>

                              {/* Brief Assigned Handling Companies */}
                              <div className="space-y-1">
                                <div className="text-[10px] font-bold uppercase flex items-center gap-1" style={{ color: THEME.textMuted }}>
                                  <Building2 className="w-3 h-3 text-sky-500" />
                                  <span>{lbl("شركات الهاندلينج المعينة", "Assigned Handling")}</span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10.5px]">
                                  <div className="px-2.5 py-1.5 rounded-lg border" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                    <div className="text-[9px] font-bold text-sky-500">
                                      {lbl("إقلاع", "DEP")} ({f.dep || "—"})
                                    </div>
                                    <div className="font-bold truncate">{f.depHandling || "—"}</div>
                                    {depHandlerResolved && (depHandlerResolved.phone || depHandlerResolved.vhf) && (
                                      <div className="font-mono text-[9.5px] truncate" style={{ color: THEME.textMuted }}>
                                        {[depHandlerResolved.vhf ? `VHF ${depHandlerResolved.vhf}` : "", depHandlerResolved.phone].filter(Boolean).join(" · ")}
                                      </div>
                                    )}
                                  </div>
                                  <div className="px-2.5 py-1.5 rounded-lg border" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                    <div className="text-[9px] font-bold text-indigo-500">
                                      {lbl("هبوط", "ARR")} ({f.arr || "—"})
                                    </div>
                                    <div className="font-bold truncate">{f.arrHandling || "—"}</div>
                                    {arrHandlerResolved && (arrHandlerResolved.phone || arrHandlerResolved.vhf) && (
                                      <div className="font-mono text-[9.5px] truncate" style={{ color: THEME.textMuted }}>
                                        {[arrHandlerResolved.vhf ? `VHF ${arrHandlerResolved.vhf}` : "", arrHandlerResolved.phone].filter(Boolean).join(" · ")}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Brief All Sectors Preview */}
                              <div className="space-y-1">
                                <div className="text-[10px] font-bold uppercase flex items-center gap-1" style={{ color: THEME.textMuted }}>
                                  <Navigation className="w-3 h-3 text-sky-500" />
                                  <span>{lbl("ملخص السكترات", "Sectors Overview")} ({allBriefSectors.length})</span>
                                </div>
                                <div className="space-y-1 max-h-36 overflow-y-auto">
                                  {allBriefSectors.map((sec, sIdx) => (
                                    <div
                                      key={sIdx}
                                      className="px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-[10.5px] font-mono"
                                      style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                                    >
                                      <div className="min-w-0 truncate">
                                        <span className="font-black text-sky-500">{sec.label}</span>{" "}
                                        <span className="font-bold">{sec.dep || "—"}→{sec.arr || "—"}</span>
                                        {(sec.depHandling || sec.arrHandling) && (
                                          <span className="opacity-75">
                                            {" · "}
                                            {[sec.depHandling, sec.arrHandling].filter(Boolean).join(" / ")}
                                          </span>
                                        )}
                                      </div>
                                      <span className="shrink-0 tabular-nums opacity-80">
                                        {sec.std ? `${fmtHM(sec.std)}Z` : "—"}–{sec.sta ? `${fmtHM(sec.sta)}Z` : "—"}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Full-Screen Printable Flight Brief Modal */}
                          {briefModalOpen && (
                            <div
                              className="fixed inset-0 z-[75] flex items-center justify-center p-2 sm:p-5 bg-slate-950/75 backdrop-blur-xs print:static print:p-0 print:bg-white"
                              onClick={() => setBriefModalOpen(false)}
                            >
                              <div
                                dir={langMode === "en" ? "ltr" : "rtl"}
                                className="w-full max-w-4xl max-h-[92vh] rounded-2xl border shadow-2xl overflow-hidden flex flex-col print:max-h-none print:border-0 print:shadow-none print:rounded-none"
                                style={{
                                  backgroundColor: THEME.card,
                                  borderColor: THEME.borderLight,
                                  color: THEME.text,
                                }}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div
                                  className="px-4 py-3 flex items-center justify-between gap-2 shrink-0 print:hidden"
                                  style={{ background: THEME.gradient, color: "#ffffff" }}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <FileCheck2 className="w-5 h-5 shrink-0" />
                                    <div className="min-w-0">
                                      <div className="font-black text-sm truncate">
                                        {lbl("فلايت بريف — ملخص العمليات الكامل", "FLIGHT BRIEF — Complete Dispatch Sheet")}
                                      </div>
                                      <div className="font-mono text-[11px] text-white/85 truncate">
                                        {f.flightNo} · {f.acft || "—"} · {fmtShortDate(f.std)}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (typeof window !== "undefined" && typeof window.print === "function") {
                                          window.print();
                                        }
                                      }}
                                      className="min-h-[38px] px-3 rounded-lg bg-white/20 hover:bg-white/30 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                                    >
                                      <Printer className="w-4 h-4" />
                                      <span>{lbl("طباعة", "Print")}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setBriefModalOpen(false)}
                                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-white/20 text-white transition cursor-pointer"
                                    >
                                      <X className="w-5 h-5" />
                                    </button>
                                  </div>
                                </div>

                                <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 print:overflow-visible print:text-black">
                                  {/* Brief Header Banner */}
                                  <div className="p-3.5 rounded-xl border grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                    <div>
                                      <div className="text-[10px] font-bold uppercase" style={{ color: THEME.textMuted }}>
                                        {lbl("رقم الرحلة / الطلب", "Flight / Trip")}
                                      </div>
                                      <div className="font-mono font-black text-sm mt-0.5">
                                        {f.flightNo}{f.tripNo ? ` (#${f.tripNo})` : ""}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-[10px] font-bold uppercase" style={{ color: THEME.textMuted }}>
                                        {lbl("الطائرة والطراز", "Aircraft")}
                                      </div>
                                      <div className="font-mono font-bold mt-0.5">
                                        {f.acft || "—"}{acftInfo?.type ? ` · ${acftInfo.type}` : ""}
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-[10px] font-bold uppercase" style={{ color: THEME.textMuted }}>
                                        {lbl("المسار الرئيسي", "Primary Route")}
                                      </div>
                                      <div className="font-mono font-bold mt-0.5">
                                        {f.dep || "—"} → {f.arr || "—"} ({f.std ? `${fmtHM(f.std)}Z` : "—"}–{f.sta ? `${fmtHM(f.sta)}Z` : "—"})
                                      </div>
                                    </div>
                                    <div>
                                      <div className="text-[10px] font-bold uppercase" style={{ color: THEME.textMuted }}>
                                        {lbl("الحمولة والوقود", "Load & Fuel")}
                                      </div>
                                      <div className="font-mono font-bold mt-0.5">
                                        {f.pax ?? 0} PAX{f.cargo ? ` · ${f.cargo}kg` : ""}{f.fuel?.blockFuel ? ` · BLK ${f.fuel.blockFuel}` : ""}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Alternates, Route & W&B */}
                                  {(alternates.length > 0 || f.route || hasWbInfo || f.client || f.assignee) && (
                                    <div className="p-3 rounded-xl border grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                      {alternates.length > 0 && (
                                        <div>
                                          <span className="font-bold" style={{ color: THEME.textMuted }}>{lbl("المطارات البديلة:", "Alternates:")} </span>
                                          <span className="font-mono font-bold">{alternates.join(", ")}</span>
                                        </div>
                                      )}
                                      {(f.client || f.assignee) && (
                                        <div>
                                          <span className="font-bold" style={{ color: THEME.textMuted }}>{lbl("العميل / المسؤول:", "Client / Dispatch:")} </span>
                                          <span className="font-bold">{[f.client, f.assignee].filter(Boolean).join(" · ")}</span>
                                        </div>
                                      )}
                                      {f.route && (
                                        <div className="sm:col-span-2 font-mono text-[11px] break-all">
                                          <span className="font-bold" style={{ color: THEME.textMuted }}>{lbl("المسار الملاحي:", "ATS Route:")} </span>
                                          {f.route}
                                        </div>
                                      )}
                                      {hasWbInfo && (
                                        <div className="sm:col-span-2 font-mono text-[11px]">
                                          {[f.wb?.zfw ? `ZFW ${f.wb.zfw}` : "", f.wb?.tow ? `TOW ${f.wb.tow}` : "", f.wb?.ldw ? `LDW ${f.wb.ldw}` : "", f.wb?.cg ? `CG ${f.wb.cg}` : ""].filter(Boolean).join(" · ")}
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {/* Brief Permits Section */}
                                  <div className="space-y-1.5">
                                    <div className="text-xs font-bold uppercase flex items-center gap-1.5" style={{ color: THEME.textMuted }}>
                                      <ShieldCheck className="w-4 h-4 text-emerald-500" />
                                      <span>{lbl("تصاريح الإقلاع والهبوط والعبور", "Departure, Landing & Overflight Permits")}</span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                                      <div className="p-2.5 rounded-xl border" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                        <div className="text-[10px] font-bold" style={{ color: THEME.textMuted }}>{lbl("تصريح الإقلاع", "Departure Permit")}</div>
                                        <div className="font-mono font-bold mt-0.5 text-emerald-600 dark:text-emerald-400">{f.departurePermit || "—"}</div>
                                      </div>
                                      <div className="p-2.5 rounded-xl border" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                        <div className="text-[10px] font-bold" style={{ color: THEME.textMuted }}>{lbl("تصريح الهبوط", "Landing Permit")}</div>
                                        <div className="font-mono font-bold mt-0.5 text-sky-600 dark:text-sky-400">{f.landingPermit || "—"}</div>
                                      </div>
                                      <div className="p-2.5 rounded-xl border" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                        <div className="text-[10px] font-bold" style={{ color: THEME.textMuted }}>{lbl("تصريح العبور", "Overflight Permit")}</div>
                                        <div className="font-mono font-bold mt-0.5 text-indigo-600 dark:text-indigo-400">{f.overflightPermit || "—"}</div>
                                      </div>
                                    </div>
                                    {f.permits && (
                                      <div className="p-2.5 rounded-xl border text-xs" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                        <span className="font-bold" style={{ color: THEME.textMuted }}>{lbl("ملاحظات التصاريح:", "Permit Remarks:")} </span>
                                        <span>{f.permits}</span>
                                      </div>
                                    )}
                                  </div>

                                  {/* Brief Ground Handling Companies */}
                                  <div className="space-y-1.5">
                                    <div className="text-xs font-bold uppercase flex items-center gap-1.5" style={{ color: THEME.textMuted }}>
                                      <Building2 className="w-4 h-4 text-sky-500" />
                                      <span>{lbl("شركات الهاندلينج والخدمات الأرضية المعينة", "Assigned Ground Handling Companies")}</span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                      {[
                                        { title: lbl("مطار الإقلاع (DEP)", "Departure Station"), icao: f.dep, name: f.depHandling, info: depHandlerResolved },
                                        { title: lbl("مطار الهبوط (ARR)", "Arrival Station"), icao: f.arr, name: f.arrHandling, info: arrHandlerResolved },
                                      ].map((item, hIdx) => (
                                        <div key={hIdx} className="p-3 rounded-xl border space-y-1" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                          <div className="text-[10px] font-bold text-sky-600 dark:text-sky-400">
                                            {item.title} · {item.icao || "—"}
                                          </div>
                                          <div className="font-bold text-sm">{item.name || "—"}</div>
                                          {item.info && (
                                            <div className="space-y-0.5 text-[11px] font-mono" style={{ color: THEME.textMuted }}>
                                              {item.info.contactPerson && <div>{lbl("المشرف:", "Contact:")} {item.info.contactPerson}</div>}
                                              {item.info.phone && <div>TEL: {item.info.phone}</div>}
                                              {item.info.vhf && <div>VHF: {item.info.vhf}</div>}
                                              {item.info.email && <div>EMAIL: {item.info.email}</div>}
                                              {item.info.servicesNotes && <div className="font-sans pt-0.5">{item.info.servicesNotes}</div>}
                                            </div>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </div>

                                  {/* Brief All Sectors Table */}
                                  <div className="space-y-1.5">
                                    <div className="text-xs font-bold uppercase flex items-center gap-1.5" style={{ color: THEME.textMuted }}>
                                      <Navigation className="w-4 h-4 text-sky-500" />
                                      <span>{lbl("جميع السكترات والتصاريح لكل قطاع", "All Flight Sectors & Sector Details")} ({allBriefSectors.length})</span>
                                    </div>
                                    <div className="space-y-2">
                                      {allBriefSectors.map((sec, sIdx) => (
                                        <div
                                          key={sIdx}
                                          className="p-3 rounded-xl border space-y-1.5 text-xs"
                                          style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                                        >
                                          <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                                            <div className="flex items-center gap-2 font-bold">
                                              <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400">
                                                {sec.label}
                                              </span>
                                              <span>{sec.flightNo}</span>
                                              <span>{sec.dep || "—"} → {sec.arr || "—"}</span>
                                            </div>
                                            <div className="tabular-nums font-bold">
                                              {sec.std ? `${fmtHM(sec.std)}Z` : "—"} → {sec.sta ? `${fmtHM(sec.sta)}Z` : "—"} ({calcDuration(sec.std, sec.sta)})
                                            </div>
                                          </div>
                                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                                            <div>
                                              <span style={{ color: THEME.textMuted }}>{lbl("هاندلينج الإقلاع:", "DEP Handler:")} </span>
                                              <span className="font-bold">{sec.depHandling || "—"}</span>
                                              {sec.depHandlingInfo?.vhf && <span className="font-mono opacity-75"> (VHF {sec.depHandlingInfo.vhf})</span>}
                                            </div>
                                            <div>
                                              <span style={{ color: THEME.textMuted }}>{lbl("هاندلينج الهبوط:", "ARR Handler:")} </span>
                                              <span className="font-bold">{sec.arrHandling || "—"}</span>
                                              {sec.arrHandlingInfo?.vhf && <span className="font-mono opacity-75"> (VHF {sec.arrHandlingInfo.vhf})</span>}
                                            </div>
                                          </div>
                                          {(sec.departurePermit || sec.landingPermit || sec.overflightPermit || sec.permits) && (
                                            <div className="flex flex-wrap gap-2 text-[10.5px] font-mono pt-1 border-t" style={{ borderColor: THEME.borderLight }}>
                                              {sec.departurePermit && <span>DEP PMT: <strong>{sec.departurePermit}</strong></span>}
                                              {sec.landingPermit && <span>LDG PMT: <strong>{sec.landingPermit}</strong></span>}
                                              {sec.overflightPermit && <span>OVF PMT: <strong>{sec.overflightPermit}</strong></span>}
                                              {sec.permits && <span className="font-sans">{sec.permits}</span>}
                                            </div>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </div>

                                  {/* Crew Roster Summary inside Brief */}
                                  <div className="space-y-1.5">
                                    <div className="text-xs font-bold uppercase flex items-center gap-1.5" style={{ color: THEME.textMuted }}>
                                      <Users className="w-4 h-4 text-sky-500" />
                                      <span>{lbl("الطاقم المعين للرحلة", "Assigned Flight Crew")} ({(f.crewSlots || []).length})</span>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {(f.crewSlots || []).map((slot, cIdx) => {
                                        const m = crew.find((cm) => cm.id === slot.crewId);
                                        if (!m) return null;
                                        return (
                                          <span
                                            key={cIdx}
                                            className="px-2.5 py-1 rounded-lg border text-xs font-bold"
                                            style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                                          >
                                            <span className="font-mono opacity-75">{POS_SHORT_MAP[slot.position] || slot.position}: </span>
                                            {m.fullName || m.empNo}
                                          </span>
                                        );
                                      })}
                                      {(f.crewSlots || []).length === 0 && (
                                        <span className="text-xs" style={{ color: THEME.textMuted }}>
                                          {lbl("لم يتم تعيين طاقم", "No crew assigned")}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {(f.services || f.notes || act.notes) && (
                                    <div className="p-3 rounded-xl border text-xs space-y-1" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
                                      {f.services && <div><strong>{lbl("الخدمات:", "Services:")}</strong> {f.services}</div>}
                                      {f.notes && <div><strong>{lbl("ملاحظات:", "Notes:")}</strong> {f.notes}</div>}
                                      {act.notes && <div><strong>{lbl("ملاحظات التشغيل:", "Ops Notes:")}</strong> {act.notes}</div>}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Card 5: Multi-Sector Rotation Legs with Clickable Airports */}
                          {legs.length > 0 && (
                            <div
                              className="p-3.5 rounded-2xl border shadow-2xs space-y-2"
                              style={{
                                backgroundColor: THEME.card,
                                borderColor: THEME.borderLight,
                              }}
                            >
                              <div
                                className="text-[11px] font-bold uppercase flex items-center gap-1.5"
                                style={{ color: THEME.textMuted }}
                              >
                                <Navigation className="w-3.5 h-3.5" style={{ color: THEME.accent }} />
                                <span>{lbl("القطاعات الإضافية للرحلة", "Additional Flight Sectors")} ({legs.length})</span>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                {legs.map((leg, lIdx) => (
                                  <div
                                    key={lIdx}
                                    className="px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs font-mono"
                                    style={{
                                      backgroundColor: THEME.surfaceSubtle,
                                      borderColor: THEME.borderLight,
                                      color: THEME.text,
                                    }}
                                  >
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-bold opacity-70">S{lIdx + 2}</span>
                                      <span className="font-bold" style={{ color: THEME.accent }}>
                                        {leg.flightNo || f.flightNo}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          leg.dep && setAirportCardTarget({ code: leg.dep, flightDate: leg.std || f.std })
                                        }
                                        className="px-2 py-1 rounded font-bold hover:opacity-80 cursor-pointer"
                                        style={{ backgroundColor: THEME.card, color: THEME.accent }}
                                      >
                                        {leg.dep || "—"}
                                      </button>
                                      <span>→</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          leg.arr && setAirportCardTarget({ code: leg.arr, flightDate: leg.std || f.std })
                                        }
                                        className="px-2 py-1 rounded font-bold hover:opacity-80 cursor-pointer"
                                        style={{ backgroundColor: THEME.card, color: THEME.accent }}
                                      >
                                        {leg.arr || "—"}
                                      </button>
                                    </div>
                                    <div className="text-[10.5px] opacity-80 tabular-nums">
                                      {leg.std ? `${fmtHM(leg.std)}Z` : "—"} → {leg.sta ? `${fmtHM(leg.sta)}Z` : "—"}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                        {/* Compact JL & FTL Photo Icon Buttons — Tap to open photo info */}
                        {(enableScheduleJlPhoto || thisFlightPhotos.length > 0 || thisFlightFtlPhotos.length > 0) && (
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setSchedulePhotoTab((cur) => (cur === "jl" ? null : "jl"))
                                }
                                className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer ${
                                  schedulePhotoTab === "jl"
                                    ? "bg-sky-600 text-white border-sky-600 shadow-sm"
                                    : "hover:opacity-90"
                                }`}
                                style={
                                  schedulePhotoTab === "jl"
                                    ? undefined
                                    : {
                                        backgroundColor: THEME.surfaceSubtle,
                                        borderColor: THEME.borderLight,
                                        color: THEME.text,
                                      }
                                }
                                title={lbl("معلومات تصوير الجورني لوق", "Journey Log Photo Info")}
                              >
                                <Camera
                                  className={`w-4 h-4 shrink-0 ${
                                    schedulePhotoTab === "jl" ? "text-white" : "text-sky-500"
                                  }`}
                                />
                                <span>{lbl("جورني لوق (JL)", "Journey Log (JL)")}</span>
                                <span
                                  className={`font-mono text-[10.5px] font-black px-1.5 py-0.5 rounded-md tabular-nums ${
                                    schedulePhotoTab === "jl"
                                      ? "bg-white/25 text-white"
                                      : "bg-sky-500/15 text-sky-600 dark:text-sky-400"
                                  }`}
                                >
                                  {thisFlightPhotos.length}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setSchedulePhotoTab((cur) => (cur === "ftl" ? null : "ftl"))
                                }
                                className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer ${
                                  schedulePhotoTab === "ftl"
                                    ? "bg-amber-600 text-white border-amber-600 shadow-sm"
                                    : "hover:opacity-90"
                                }`}
                                style={
                                  schedulePhotoTab === "ftl"
                                    ? undefined
                                    : {
                                        backgroundColor: THEME.surfaceSubtle,
                                        borderColor: THEME.borderLight,
                                        color: THEME.text,
                                      }
                                }
                                title={lbl("معلومات تصوير TFL", "TFL Photo Info")}
                              >
                                <Clock
                                  className={`w-4 h-4 shrink-0 ${
                                    schedulePhotoTab === "ftl" ? "text-white" : "text-amber-500"
                                  }`}
                                />
                                <span>{lbl("تي إف إل (TFL)", "TFL")}</span>
                                <span
                                  className={`font-mono text-[10.5px] font-black px-1.5 py-0.5 rounded-md tabular-nums ${
                                    schedulePhotoTab === "ftl"
                                      ? "bg-white/25 text-white"
                                      : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                  }`}
                                >
                                  {thisFlightFtlPhotos.length}
                                </span>
                              </button>
                            </div>

                            {/* Expanded Journey Log Photo Info Panel */}
                            {schedulePhotoTab === "jl" && (
                            <div
                              className="p-3 rounded-xl space-y-2.5 border animate-in fade-in duration-150"
                              style={{
                                backgroundColor: THEME.surfaceSubtle,
                                borderColor: THEME.borderLight,
                              }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: THEME.text }}>
                                  <Camera className="w-4 h-4 text-sky-500" />
                                  <span>
                                    {lbl(
                                      `تصوير وحفظ الجورني لوق (${thisFlightPhotos.length})`,
                                      `Journey Log Photo (${thisFlightPhotos.length})`
                                    )}
                                  </span>
                                </div>
                                {thisFlightPhotos.length > 0 && canSeeJourneyLog && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveView("journey-log")}
                                    className="text-[11px] font-bold text-sky-500 hover:underline"
                                  >
                                    {lbl("فتح الأرشيف", "Open Archive")}
                                  </button>
                                )}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={jlPhotoTflInput}
                                  onChange={(e) => setJlPhotoTflInput(e.target.value)}
                                  placeholder={lbl("رقم التفل / JL (اختياري)", "TFL / JL No (optional)")}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-mono border"
                                  style={{
                                    backgroundColor: THEME.card,
                                    borderColor: THEME.borderLight,
                                    color: THEME.text,
                                  }}
                                />
                                <input
                                  type="text"
                                  value={jlPhotoNotesInput}
                                  onChange={(e) => setJlPhotoNotesInput(e.target.value)}
                                  placeholder={lbl("ملاحظة سريعة (اختياري)", "Quick note (optional)")}
                                  className="px-2.5 py-1.5 rounded-lg text-xs border"
                                  style={{
                                    backgroundColor: THEME.card,
                                    borderColor: THEME.borderLight,
                                    color: THEME.text,
                                  }}
                                />
                              </div>

                              <input
                                ref={modalCameraInputRef}
                                type="file"
                                accept="image/*"
                                capture="environment"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = "";
                                  if (file) {
                                    setScannerTarget({
                                      docType: "jl",
                                      flight: activeSelectedFlight,
                                      initialFile: file,
                                    });
                                  }
                                }}
                              />
                              <input
                                ref={modalGalleryInputRef}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = "";
                                  if (file) {
                                    setScannerTarget({
                                      docType: "jl",
                                      flight: activeSelectedFlight,
                                      initialFile: file,
                                    });
                                  }
                                }}
                              />

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={jlPhotoUploading}
                                  onClick={() =>
                                    setScannerTarget({
                                      docType: "jl",
                                      flight: activeSelectedFlight,
                                      initialFile: null,
                                    })
                                  }
                                  className="flex-1 min-h-[42px] py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                                >
                                  <Camera className="w-4 h-4" />
                                  <span>
                                    {jlPhotoUploading
                                      ? lbl("جاري الرفع والحفظ...", "Saving...")
                                      : lbl("سكنر كاميرا JL", "JL Smart Scan")}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={jlPhotoUploading}
                                  onClick={() => modalGalleryInputRef.current?.click()}
                                  className="min-h-[42px] py-2 px-3.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition hover:opacity-85 disabled:opacity-50"
                                  style={{
                                    backgroundColor: THEME.card,
                                    borderColor: THEME.borderLight,
                                    color: THEME.text,
                                  }}
                                >
                                  <Upload className="w-4 h-4 text-emerald-500" />
                                  <span>{lbl("من الجهاز", "Upload")}</span>
                                </button>
                              </div>

                              {thisFlightPhotos.length > 0 && (
                                <div className="grid grid-cols-3 gap-2 pt-1">
                                  {thisFlightPhotos.map((p) => {
                                    const imgUrl = resolveJlPhotoPreviewUrl(p);
                                    const pName = p.fileName || `${p.flightNo || "JL"}.jpg`;
                                    return (
                                      <div
                                        key={p.id}
                                        className="relative rounded-lg overflow-hidden border h-20 bg-slate-900 group"
                                        style={{ borderColor: THEME.borderLight }}
                                      >
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPreviewDoc({
                                              name: pName,
                                              url: imgUrl,
                                              isImage: true,
                                            })
                                          }
                                          className="w-full h-full block"
                                        >
                                          {imgUrl && (
                                            <img
                                              src={imgUrl}
                                              alt="JL"
                                              className="w-full h-full object-cover"
                                            />
                                          )}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => downloadPhotoAsset(imgUrl, pName).catch(() => {})}
                                          className="absolute top-1 start-1 p-1 rounded bg-emerald-600/90 text-white opacity-90 hover:opacity-100"
                                          title={lbl("تحميل", "Download")}
                                        >
                                          <Download className="w-2.5 h-2.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteJlPhoto(p.id)}
                                          className="absolute top-1 end-1 p-1 rounded bg-rose-600/90 text-white opacity-90 hover:opacity-100"
                                          title={lbl("حذف", "Delete")}
                                        >
                                          <Trash2 className="w-2.5 h-2.5" />
                                        </button>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                            )}

                            {/* Expanded TFL Photo Info Panel */}
                            {schedulePhotoTab === "ftl" && (
                            <div
                              className="p-3 rounded-xl space-y-2.5 border animate-in fade-in duration-150"
                              style={{
                                backgroundColor: THEME.surfaceSubtle,
                                borderColor: THEME.borderLight,
                              }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: THEME.text }}>
                                  <Clock className="w-4 h-4 text-amber-500" />
                                  <span>
                                    {lbl(
                                      `تصوير وحفظ TFL (${thisFlightFtlPhotos.length})`,
                                      `TFL Photo Capture (${thisFlightFtlPhotos.length})`
                                    )}
                                  </span>
                                </div>
                                {thisFlightFtlPhotos.length > 0 && canSeeJourneyLog && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveView("journey-log")}
                                    className="text-[11px] font-bold text-amber-500 hover:underline"
                                  >
                                    {lbl("في الجورني لوق", "View in JL")}
                                  </button>
                                )}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={ftlPhotoRefInput}
                                  onChange={(e) => setFtlPhotoRefInput(e.target.value)}
                                  placeholder={lbl("مرجع TFL (اختياري)", "TFL Ref (optional)")}
                                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-mono border"
                                  style={{
                                    backgroundColor: THEME.card,
                                    borderColor: THEME.borderLight,
                                    color: THEME.text,
                                  }}
                                />
                                <input
                                  type="text"
                                  value={ftlPhotoNotesInput}
                                  onChange={(e) => setFtlPhotoNotesInput(e.target.value)}
                                  placeholder={lbl("ملاحظة TFL (اختياري)", "TFL note (optional)")}
                                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs border"
                                  style={{
                                    backgroundColor: THEME.card,
                                    borderColor: THEME.borderLight,
                                    color: THEME.text,
                                  }}
                                />
                              </div>

                              <input
                                ref={modalFtlCameraInputRef}
                                type="file"
                                accept="image/*"
                                capture="environment"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = "";
                                  if (file) {
                                    setScannerTarget({
                                      docType: "ftl",
                                      flight: activeSelectedFlight,
                                      initialFile: file,
                                    });
                                  }
                                }}
                              />
                              <input
                                ref={modalFtlGalleryInputRef}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = "";
                                  if (file) {
                                    setScannerTarget({
                                      docType: "ftl",
                                      flight: activeSelectedFlight,
                                      initialFile: file,
                                    });
                                  }
                                }}
                              />

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={ftlPhotoUploading}
                                  onClick={() =>
                                    setScannerTarget({
                                      docType: "ftl",
                                      flight: activeSelectedFlight,
                                      initialFile: null,
                                    })
                                  }
                                  className="flex-1 min-h-[42px] py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                                >
                                  <Camera className="w-4 h-4" />
                                  <span>
                                    {ftlPhotoUploading
                                      ? lbl("جاري الرفع والحفظ...", "Saving...")
                                      : lbl("سكنر كاميرا TFL", "TFL Smart Scan")}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={ftlPhotoUploading}
                                  onClick={() => modalFtlGalleryInputRef.current?.click()}
                                  className="min-h-[42px] py-2 px-3.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition hover:opacity-85 disabled:opacity-50"
                                  style={{
                                    backgroundColor: THEME.card,
                                    borderColor: THEME.borderLight,
                                    color: THEME.text,
                                  }}
                                >
                                  <Upload className="w-4 h-4 text-amber-500" />
                                  <span>{lbl("من الجهاز", "Upload")}</span>
                                </button>
                              </div>

                              {thisFlightFtlPhotos.length > 0 && (
                                <div className="grid grid-cols-3 gap-2 pt-1">
                                  {thisFlightFtlPhotos.map((fp) => {
                                    const imgUrl = resolveFtlPhotoPreviewUrl(fp);
                                    const fName = fp.fileName || `TFL_${fp.flightNo || "FLT"}.jpg`;
                                    return (
                                      <div
                                        key={fp.id}
                                        className="relative rounded-lg overflow-hidden border h-20 bg-slate-900 group"
                                        style={{ borderColor: THEME.borderLight }}
                                      >
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPreviewDoc({
                                              name: fName,
                                              url: imgUrl,
                                              isImage: true,
                                            })
                                          }
                                          className="w-full h-full block"
                                        >
                                          {imgUrl && (
                                            <img
                                              src={imgUrl}
                                              alt="TFL"
                                              className="w-full h-full object-cover"
                                            />
                                          )}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => downloadPhotoAsset(imgUrl, fName).catch(() => {})}
                                          className="absolute top-1 start-1 p-1 rounded bg-emerald-600/90 text-white opacity-90 hover:opacity-100"
                                          title={lbl("تحميل", "Download")}
                                        >
                                          <Download className="w-2.5 h-2.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteFtlPhoto(fp.id)}
                                          className="absolute top-1 end-1 p-1 rounded bg-rose-600/90 text-white opacity-90 hover:opacity-100"
                                          title={lbl("حذف", "Delete")}
                                        >
                                          <Trash2 className="w-2.5 h-2.5" />
                                        </button>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                            )}
                          </div>
                        )}

                        {/* Complete Flight Action */}
                        {canEditCompleted && (
                          <button
                            type="button"
                            onClick={() => {
                              const target = activeSelectedFlight;
                              setSelectedFlight(null);
                              setEditingCompletedFlight(target);
                            }}
                            className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>
                              {lbl("إكمال / تعديل أوقات الرحلة (24H)", "Complete / Edit Flight Times (24H)")}
                            </span>
                          </button>
                        )}
                        </div>
                      </div>
                    </div>
                    );
                  })()}
                </div>
              );
            })()}

            {/* ═══════════ MOBILE REPORTS HUB (FULL PARITY WITH MAIN REPORTS MODULE) ═══════════ */}
            {activeView === "completed-flights" && canSeeCompletedFlights && (
              <PortalReportsView
                flights={flights}
                crew={crew}
                fleet={fleet}
                camoList={camoData.length > 0 ? camoData : propCamoList}
                melList={melData.length > 0 ? melData : propMelList}
                roster={roster}
                standby={standby}
                leave={leave}
                training={resolvedTraining}
                users={users}
                roles={roles}
                settings={settings}
                user={targetUser}
                myCrewData={myCrewData}
                previewCrewPortal={previewCrewPortal}
                canViewAll={canViewAllCompleted}
                canEditCompleted={canEditCompleted}
                canExportStamp={canExportCompletedStamp}
                canExportNoStamp={canExportCompletedNoStamp}
                quickCompletableFlights={quickCompletableFlights}
                onEditFlight={(fl) => setEditingCompletedFlight(fl)}
                THEME={THEME}
                lbl={lbl}
              />
            )}

            {/* ═══════════ CATERING ═══════════ */}
            {activeView === "catering" && canSeeCatering && (
              <CateringModule
                flights={flights}
                settings={settings}
                user={targetUser}
                setSyncStatus={setSyncStatus}
              />
            )}

            {/* ═══════════ MY AIRCRAFT STATUS ═══════════ */}
            {activeView === "aircraft-status" && canSeeAircraft && (() => {
              const readyCount = myAircraftStatus.filter((a) => a.isWorking && !a.hasMel).length;
              const attentionCount = myAircraftStatus.filter((a) => !a.isWorking || a.hasMel).length;
              const visibleAircraft = myAircraftStatus.filter((a) => {
                if (aircraftStatusFilter === "service") return a.isWorking;
                if (aircraftStatusFilter === "attention") return !a.isWorking || a.hasMel;
                return true;
              });
              const emeraldTone = isDarkSurface ? "#34d399" : "#047857";
              const roseTone = isDarkSurface ? "#fb7185" : "#be123c";
              const amberTone = isDarkSurface ? "#fbbf24" : "#b45309";

              const fmtDaysLeft = (d) => {
                if (d === null || d === undefined || Number.isNaN(d)) return "";
                if (d < 0) return lbl(`متأخر ${Math.abs(d)} ي`, `${Math.abs(d)}d overdue`);
                if (d === 0) return lbl("اليوم", "Due today");
                return lbl(`متبقي ${d} ي`, `${d}d left`);
              };

              const dueTone = (d) => {
                if (d === null || d === undefined || Number.isNaN(d)) return THEME.textMuted;
                if (d < 0) return roseTone;
                if (d <= 30) return amberTone;
                return THEME.textMuted;
              };

              return (
                <div className="max-w-4xl mx-auto py-1 space-y-4">
                  {/* Top Summary & Controls Row */}
                  {myAircraftStatus.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                      <div className="space-y-0.5 min-w-0">
                        <h2
                          className="text-base sm:text-lg font-extrabold tracking-tight"
                          style={{ color: THEME.text }}
                        >
                          {lbl("حالة طائرتي", "My Aircraft Status")}
                        </h2>
                        <div
                          className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs tabular-nums"
                          style={{ color: THEME.textMuted }}
                        >
                          <span>
                            {myAircraftStatus.length}{" "}
                            {lbl(
                              myAircraftStatus.length === 1 ? "طائرة" : "طائرات",
                              myAircraftStatus.length === 1 ? "aircraft" : "aircraft"
                            )}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span style={{ color: emeraldTone }}>
                            {readyCount} {lbl("جاهزة بالكامل", "clear")}
                          </span>
                          {attentionCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span style={{ color: notOperationalCount > 0 ? roseTone : amberTone }}>
                                {attentionCount} {lbl("تحتاج متابعة", "need attention")}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {myAircraftStatus.length > 1 && (
                          <div
                            className="inline-flex items-center gap-0.5 p-1 rounded-lg border"
                            style={{
                              backgroundColor: THEME.surfaceSubtle,
                              borderColor: THEME.borderLight,
                            }}
                          >
                            {[
                              { id: "all", label: lbl("الكل", "All") },
                              { id: "service", label: lbl("في الخدمة", "In Service") },
                              { id: "attention", label: lbl("متابعة / MEL", "MEL / Alert") },
                            ].map((opt) => {
                              const active = aircraftStatusFilter === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setAircraftStatusFilter(opt.id)}
                                  className="px-3 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
                                  style={
                                    active
                                      ? {
                                          backgroundColor: THEME.card,
                                          color: THEME.text,
                                          boxShadow: "0 1px 2px rgba(0,0,0,0.06)",
                                        }
                                      : { color: THEME.textMuted }
                                  }
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={refreshAircraftStatus}
                          disabled={camoLoading}
                          className="h-9 px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition hover:opacity-85 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                          style={{
                            backgroundColor: THEME.card,
                            borderColor: THEME.borderLight,
                            color: THEME.text,
                          }}
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${camoLoading ? "animate-spin" : ""}`}
                          />
                          <span>{lbl("تحديث", "Refresh")}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {camoLoading &&
                  myAircraftStatus.length === 0 &&
                  assignedAircraftRegs.length > 0 ? (
                    <div
                      className="rounded-2xl border p-6 space-y-4"
                      style={{
                        backgroundColor: THEME.card,
                        borderColor: THEME.borderLight,
                      }}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl" style={{ backgroundColor: THEME.surfaceSubtle }} />
                        <div className="space-y-2 flex-1">
                          <div className="h-5 w-32 rounded" style={{ backgroundColor: THEME.surfaceSubtle }} />
                          <div className="h-3.5 w-44 rounded" style={{ backgroundColor: THEME.surfaceSubtle }} />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t" style={{ borderColor: THEME.borderLight }}>
                        <div className="h-14 rounded-lg" style={{ backgroundColor: THEME.surfaceSubtle }} />
                        <div className="h-14 rounded-lg" style={{ backgroundColor: THEME.surfaceSubtle }} />
                      </div>
                    </div>
                  ) : myAircraftStatus.length === 0 ? (
                    <div
                      className="rounded-2xl border p-10 text-center"
                      style={{
                        backgroundColor: THEME.card,
                        borderColor: THEME.borderLight,
                      }}
                    >
                      <div
                        className="w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center"
                        style={{
                          backgroundColor: `${THEME.accent}12`,
                          border: `1px solid ${THEME.accent}24`,
                        }}
                      >
                        <ThreeDIcon
                          name="aircraft-status"
                          size={48}
                          theme={THEME}
                          darkMode={darkMode}
                        />
                      </div>
                      <h3
                        className="text-base font-bold"
                        style={{ color: THEME.text }}
                      >
                        {lbl(
                          "لا توجد طائرة معيّنة لحسابك حالياً",
                          "No Assigned Aircraft"
                        )}
                      </h3>
                      <p
                        className="text-xs sm:text-sm mt-1.5 max-w-md mx-auto leading-relaxed"
                        style={{ color: THEME.textMuted }}
                      >
                        {lbl(
                          "تظهر هنا الحالة التشغيلية وحالة MEL ومواعيد الفحص للطائرة المعيّنة لك فور ربطها بملفك.",
                          "Operational status, MEL items, and check dates will appear here once an aircraft is assigned to your profile."
                        )}
                      </p>
                    </div>
                  ) : visibleAircraft.length === 0 ? (
                    <div
                      className="rounded-2xl border p-8 text-center text-sm"
                      style={{
                        backgroundColor: THEME.card,
                        borderColor: THEME.borderLight,
                        color: THEME.textMuted,
                      }}
                    >
                      {lbl("لا توجد طائرات ضمن هذا التصنيف", "No aircraft match this filter")}
                    </div>
                  ) : (
                    visibleAircraft.map((a) => {
                      const hasOverdueMel = a.overdueMels?.length > 0;
                      const opColor = a.isWorking ? emeraldTone : roseTone;
                      const melColor = !a.hasMel
                        ? emeraldTone
                        : hasOverdueMel
                        ? roseTone
                        : amberTone;

                      const specs = [
                        a.tah > 0
                          ? {
                              label: lbl("ساعات الطيران (TAH)", "Total Hours (TAH)"),
                              value: `${a.tah.toLocaleString(undefined, { maximumFractionDigits: 1 })} h`,
                              sub: "",
                              color: THEME.text,
                            }
                          : null,
                        a.tac > 0
                          ? {
                              label: lbl("الدورات (TAC)", "Total Cycles (TAC)"),
                              value: a.tac.toLocaleString(),
                              sub: "",
                              color: THEME.text,
                            }
                          : null,
                        a.nextCheck
                          ? {
                              label: lbl(
                                `الفحص القادم${a.nextCheckType ? ` (${a.nextCheckType})` : ""}`,
                                `Next Check${a.nextCheckType ? ` (${a.nextCheckType})` : ""}`
                              ),
                              value: a.nextCheck,
                              sub: fmtDaysLeft(a.nextCheckDays),
                              color: dueTone(a.nextCheckDays),
                            }
                          : null,
                        a.coaExpiry
                          ? {
                              label: lbl("شهادة الصلاحية (COA)", "COA Expiry"),
                              value: a.coaExpiry,
                              sub: fmtDaysLeft(a.coaDays),
                              color: dueTone(a.coaDays),
                            }
                          : null,
                      ].filter(Boolean);

                      return (
                        <section
                          key={a.id || a.reg}
                          className="rounded-2xl border overflow-hidden"
                          style={{
                            backgroundColor: THEME.card,
                            borderColor: THEME.borderLight,
                          }}
                        >
                          {/* Identity Header */}
                          <div className="px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div
                                className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
                                style={{
                                  backgroundColor: THEME.surfaceSubtle,
                                }}
                              >
                                <ThreeDIcon
                                  name="aircraft-status"
                                  size={36}
                                  theme={THEME}
                                  darkMode={darkMode}
                                  interactive={false}
                                />
                              </div>
                              <div className="min-w-0">
                                <div
                                  className="font-mono tabular-nums text-xl sm:text-2xl font-extrabold tracking-tight truncate"
                                  style={{ color: THEME.text }}
                                >
                                  {a.reg}
                                </div>
                                <div
                                  className="flex items-center gap-1.5 text-xs mt-0.5 truncate"
                                  style={{ color: THEME.textMuted }}
                                >
                                  {a.type && (
                                    <>
                                      <span>{a.type}</span>
                                      <span aria-hidden="true">·</span>
                                    </>
                                  )}
                                  <span>{lbl("الطائرة المعيّنة", "Assigned Aircraft")}</span>
                                </div>
                              </div>
                            </div>

                            {/* Unboxed inline status indicator (icon + text, never hue-only) */}
                            <div
                              className="flex items-center gap-1.5 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0"
                              style={{ color: opColor }}
                            >
                              {a.isWorking ? (
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                              ) : a.rawStatus === "MAINTENANCE" ? (
                                <Wrench className="w-4 h-4 shrink-0" />
                              ) : (
                                <XCircle className="w-4 h-4 shrink-0" />
                              )}
                              <span>
                                {a.isWorking
                                  ? lbl("في الخدمة", "In Service")
                                  : a.rawStatus === "MAINTENANCE"
                                  ? lbl("تحت الصيانة", "Maintenance")
                                  : a.rawStatus === "AOG"
                                  ? "AOG"
                                  : lbl("خارج الخدمة", "Out of Service")}
                              </span>
                            </div>
                          </div>

                          {/* Primary 2-Column Readiness Readout (hairline dividers only) */}
                          <div
                            className="grid grid-cols-1 sm:grid-cols-2 border-t"
                            style={{ borderColor: THEME.borderLight }}
                          >
                            {/* Operational Status */}
                            <div className="px-5 sm:px-6 py-4 space-y-1">
                              <div
                                className="text-xs font-medium"
                                style={{ color: THEME.textMuted }}
                              >
                                {lbl("الحالة التشغيلية", "Operational Status")}
                              </div>
                              <div
                                className="flex items-center gap-2 text-base font-bold"
                                style={{ color: opColor }}
                              >
                                {a.isWorking ? (
                                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                                ) : a.rawStatus === "MAINTENANCE" ? (
                                  <Wrench className="w-4 h-4 shrink-0" />
                                ) : (
                                  <XCircle className="w-4 h-4 shrink-0" />
                                )}
                                <span>
                                  {a.isWorking
                                    ? lbl("تعمل — جاهزة للعمليات", "Operational — Ready")
                                    : lbl("خارج الخدمة حالياً", "Out of Service")}
                                </span>
                              </div>
                              <p
                                className="text-xs leading-relaxed"
                                style={{ color: THEME.textMuted }}
                              >
                                {lbl(a.workingDetailAr, a.workingDetailEn)}
                              </p>
                            </div>

                            {/* MEL Status */}
                            <div
                              className="px-5 sm:px-6 py-4 space-y-1 border-t sm:border-t-0 sm:border-s"
                              style={{ borderColor: THEME.borderLight }}
                            >
                              <div
                                className="text-xs font-medium"
                                style={{ color: THEME.textMuted }}
                              >
                                {lbl("حالة MEL", "MEL Status")}
                              </div>
                              <div
                                className="flex items-center gap-2 text-base font-bold tabular-nums"
                                style={{ color: melColor }}
                              >
                                {a.hasMel ? (
                                  <AlertTriangle className="w-4 h-4 shrink-0" />
                                ) : (
                                  <ShieldCheck className="w-4 h-4 shrink-0" />
                                )}
                                <span>
                                  {a.hasMel
                                    ? lbl(
                                        `${a.mels.length} بند MEL نشط`,
                                        `${a.mels.length} Active MEL ${a.mels.length === 1 ? "Item" : "Items"}`
                                      )
                                    : lbl("لا يوجد MEL نشط (NIL)", "No Active MEL (NIL)")}
                                </span>
                              </div>
                              <p
                                className="text-xs leading-relaxed"
                                style={{ color: THEME.textMuted }}
                              >
                                {a.hasMel
                                  ? hasOverdueMel
                                    ? lbl(
                                        `يوجد ${a.overdueMels.length} بند متجاوز للمهلة`,
                                        `${a.overdueMels.length} overdue item(s) require immediate action`
                                      )
                                    : lbl(
                                        "بنود مؤجلة ضمن المهلة المسموحة",
                                        "Open/deferred items within rectification limit"
                                      )
                                  : lbl(
                                      "لا توجد أي عيوب أو بنود مؤجلة مفتوحة",
                                      "Zero open or deferred MEL items"
                                    )}
                              </p>
                            </div>
                          </div>

                          {/* Technical Specs Strip (only renders real non-empty fields) */}
                          {specs.length > 0 && (
                            <div
                              className="grid grid-cols-2 sm:grid-cols-4 border-t"
                              style={{
                                borderColor: THEME.borderLight,
                                backgroundColor: THEME.surfaceSubtle,
                              }}
                            >
                              {specs.map((spec, sIdx) => (
                                <div
                                  key={spec.label}
                                  className={`px-5 py-3 ${
                                    sIdx > 0 ? "sm:border-s" : ""
                                  } ${sIdx >= 2 ? "border-t sm:border-t-0" : ""} ${
                                    sIdx % 2 === 1 ? "border-s" : ""
                                  }`}
                                  style={{ borderColor: THEME.borderLight }}
                                >
                                  <div
                                    className="text-[11px] truncate"
                                    style={{ color: THEME.textMuted }}
                                  >
                                    {spec.label}
                                  </div>
                                  <div
                                    className="text-sm font-bold font-mono tabular-nums mt-0.5 truncate"
                                    style={{ color: THEME.text }}
                                  >
                                    {spec.value}
                                  </div>
                                  {spec.sub && (
                                    <div
                                      className="text-[11px] font-medium tabular-nums mt-0.5"
                                      style={{ color: spec.color }}
                                    >
                                      {spec.sub}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Active MEL Items List (compact hairline rows, no nested cards) */}
                          {a.hasMel && (
                            <div
                              className="border-t divide-y"
                              style={{
                                borderColor: THEME.borderLight,
                                "--tw-divide-opacity": 1,
                              }}
                            >
                              {a.mels.map((m, mIdx) => {
                                const isOverdue = m.dueDays !== null && m.dueDays < 0;
                                const refCode = m.itemNumber || m.melRef || m.ata || `MEL-${mIdx + 1}`;
                                return (
                                  <div
                                    key={m.id || mIdx}
                                    className="px-5 sm:px-6 py-3 flex items-start justify-between gap-3 text-xs"
                                    style={{ borderColor: THEME.borderLight }}
                                  >
                                    <div className="min-w-0 space-y-0.5">
                                      <div className="flex items-center flex-wrap gap-1.5 font-bold" style={{ color: THEME.text }}>
                                        <span className="font-mono tabular-nums">{refCode}</span>
                                        <span aria-hidden="true" style={{ color: THEME.textMuted }}>·</span>
                                        <span style={{ color: isOverdue ? roseTone : amberTone }}>
                                          {lbl(`فئة ${m.category || "C"}`, `Cat ${m.category || "C"}`)}
                                        </span>
                                      </div>
                                      {(m.description || m.title || m.defect) && (
                                        <div
                                          className="leading-relaxed truncate max-w-xl"
                                          style={{ color: THEME.textMuted }}
                                        >
                                          {m.description || m.title || m.defect}
                                        </div>
                                      )}
                                    </div>
                                    <div
                                      className="text-end shrink-0 tabular-nums font-mono"
                                      style={{ color: isOverdue ? roseTone : THEME.textMuted }}
                                    >
                                      {m.dueDate ? String(m.dueDate).slice(0, 10) : "—"}
                                      {m.dueDays !== null && (
                                        <div className="text-[11px] font-sans font-semibold mt-0.5">
                                          {fmtDaysLeft(m.dueDays)}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Quiet Last Updated Footer (real timestamp only) */}
                          {a.lastUpdatedAt && (
                            <div
                              className="px-5 sm:px-6 py-2 border-t text-[11px] flex items-center justify-between gap-2"
                              style={{
                                borderColor: THEME.borderLight,
                                color: THEME.textMuted,
                              }}
                            >
                              <span className="truncate">
                                {lbl("آخر تحديث", "Last updated")}
                                {a.lastUpdatedBy ? ` · ${a.lastUpdatedBy}` : ""}
                              </span>
                              <span className="font-mono tabular-nums shrink-0">
                                {String(a.lastUpdatedAt).replace("T", " ").slice(0, 16)}
                              </span>
                            </div>
                          )}
                        </section>
                      );
                    })
                  )}
                </div>
              );
            })()}

            {/* ═══════════ CERTIFICATES ═══════════ */}
            {activeView === "certificates" && canSeeCerts && (() => {
              const certInfoCards = [
                {
                  label: lbl("رقم الرخصة", "License No"),
                  value: String(myCrewData.licenseNo || "").trim(),
                  exp: String(myCrewData.licenseExpiry || "").trim(),
                },
                {
                  label: lbl("الفحص الطبي", "Medical"),
                  value: String(myCrewData.medicalExpiry || "").trim()
                    ? lbl("ساري", "Valid")
                    : "",
                  exp: String(myCrewData.medicalExpiry || "").trim(),
                },
                {
                  label: lbl("جواز السفر", "Passport No"),
                  value: String(myCrewData.passportNo || "").trim(),
                  exp: String(myCrewData.passportExpiry || "").trim(),
                },
              ].filter((doc) => Boolean(doc.value || doc.exp));

              const uploadedAttachments = myAttachments.filter((doc) =>
                Boolean(doc && doc.url && String(doc.url).trim())
              );

              const certGridCls =
                certInfoCards.length === 1
                  ? "grid grid-cols-1 gap-2.5"
                  : certInfoCards.length === 2
                  ? "grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                  : "grid grid-cols-1 sm:grid-cols-3 gap-2.5";

              return (
              <div className="space-y-3.5 max-w-4xl mx-auto">
                {certInfoCards.length > 0 && (
                <div>
                  <h3
                    className="text-xs font-bold mb-2 flex items-center gap-2"
                    style={{ color: THEME.textMuted }}
                  >
                    <Award className="w-4 h-4" />{" "}
                    {lbl("بيانات الشهادات والوثائق", "Certificates Info")}
                  </h3>
                  <div className={certGridCls}>
                    {certInfoCards.map((doc, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl border"
                        style={{
                          backgroundColor: THEME.card,
                          borderColor: THEME.borderLight,
                        }}
                      >
                        <div
                          className="font-bold text-xs"
                          style={{ color: THEME.textMuted }}
                        >
                          {doc.label}
                        </div>
                        {doc.value && (
                          <div
                            className="text-sm font-bold font-mono tabular-nums mt-0.5"
                            style={{ color: THEME.text }}
                          >
                            {doc.value}
                          </div>
                        )}
                        {doc.exp && (
                          <div className="text-[11px] text-amber-500 font-mono tabular-nums mt-0.5">
                            {lbl("الانتهاء:", "Expiry:")} {doc.exp}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                )}

                {canSeeFiles && uploadedAttachments.length > 0 && (
                  <div>
                    <h3
                      className="text-xs font-bold mb-2 flex items-center gap-2"
                      style={{ color: THEME.textMuted }}
                    >
                      <FileText className="w-4 h-4" />{" "}
                      {lbl("الملفات المرفقة", "Attached Files")} ({uploadedAttachments.length})
                    </h3>

                    {(() => {
                      const expired = uploadedAttachments.filter(
                        (d) => docStatus(d.expiry) === "expired"
                      ).length;
                      const critical = uploadedAttachments.filter(
                        (d) => docStatus(d.expiry) === "critical"
                      ).length;
                      if (expired === 0 && critical === 0) return null;
                      return (
                        <div className="mb-2.5 space-y-1.5">
                          {expired > 0 && (
                            <div className="p-2.5 bg-rose-500/15 border border-rose-500/40 rounded-xl text-rose-500 text-xs flex items-center gap-2 font-bold">
                              <ShieldAlert className="w-4 h-4 shrink-0" />
                              {expired}{" "}
                              {lbl(
                                "مستند منتهي الصلاحية — يرجى التجديد",
                                "expired document(s) — renewal required"
                              )}
                            </div>
                          )}
                          {critical > 0 && (
                            <div className="p-2.5 bg-amber-500/15 border border-amber-500/40 rounded-xl text-amber-500 text-xs flex items-center gap-2 font-bold">
                              <ShieldAlert className="w-4 h-4 shrink-0" />
                              {critical}{" "}
                              {lbl(
                                "مستند ينتهي خلال 15 يوم",
                                "document(s) expiring within 15 days"
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    <div className="space-y-2">
                        {uploadedAttachments.map((doc, idx) => {
                          const st = docStatus(doc.expiry);
                          const days = daysUntil(doc.expiry);
                          const cardBorder =
                            st === "expired"
                              ? {
                                  borderColor: "#f43f5e",
                                  backgroundColor: "rgba(244,63,94,0.08)",
                                }
                              : st === "critical"
                              ? {
                                  borderColor: "#fb923c",
                                  backgroundColor: "rgba(251,146,60,0.08)",
                                }
                              : st === "expiring"
                              ? {
                                  borderColor: "#f59e0b",
                                  backgroundColor: "rgba(245,158,11,0.06)",
                                }
                              : {
                                  borderColor: THEME.borderLight,
                                  backgroundColor: THEME.card,
                                };

                          return (
                            <div
                              key={idx}
                              className="p-3 rounded-xl border flex items-center justify-between gap-2.5 transition"
                              style={cardBorder}
                            >
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <div
                                  className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                                  style={{
                                    backgroundColor:
                                      st === "expired"
                                        ? "rgba(244,63,94,0.2)"
                                        : st === "critical"
                                        ? "rgba(251,146,60,0.2)"
                                        : st === "expiring"
                                        ? "rgba(245,158,11,0.2)"
                                        : THEME.surfaceSubtle,
                                  }}
                                >
                                  <FileText
                                    className="w-4 h-4"
                                    style={{
                                      color:
                                        st === "expired"
                                          ? "#f43f5e"
                                          : st === "critical"
                                          ? "#fb923c"
                                          : st === "expiring"
                                          ? "#f59e0b"
                                          : THEME.text,
                                    }}
                                  />
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div
                                    className="font-bold text-xs sm:text-sm truncate"
                                    style={{ color: THEME.text }}
                                    title={doc.name}
                                  >
                                    {doc.name.replace(/\.[^/.]+$/, "")}
                                  </div>
                                  {doc.expiry && days !== null && (
                                    <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-[11px] font-mono tabular-nums">
                                      <span style={{ color: THEME.textMuted }}>
                                        {String(doc.expiry).slice(0, 10)}
                                      </span>
                                      <span aria-hidden="true" style={{ color: THEME.textMuted }}>·</span>
                                      <span
                                        className={`font-bold ${
                                          st === "expired"
                                            ? "text-rose-500"
                                            : st === "critical" || st === "expiring"
                                            ? "text-amber-500"
                                            : "text-emerald-500"
                                        }`}
                                      >
                                        {days < 0
                                          ? lbl(
                                              `منتهي منذ ${Math.abs(days)} يوم`,
                                              `Expired ${Math.abs(days)}d ago`
                                            )
                                          : days === 0
                                          ? lbl("ينتهي اليوم", "Expires today")
                                          : lbl(`${days} يوم متبقٍ`, `${days}d remaining`)}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {doc.url ? (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    onClick={() => setPreviewDoc(doc)}
                                    className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center flex-shrink-0 transition"
                                    style={{
                                      backgroundColor: THEME.surfaceSubtle,
                                      color: THEME.text,
                                    }}
                                    title={lbl("عرض", "Preview")}
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>
                                  {canDownloadDocs && (
                                    <a
                                      href={doc.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      download={doc.name}
                                      className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center flex-shrink-0 transition"
                                      style={{
                                        backgroundColor: THEME.surfaceSubtle,
                                        color: THEME.text,
                                      }}
                                      title={lbl("تحميل", "Download")}
                                    >
                                      <Download className="w-4 h-4" />
                                    </a>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[10px] text-rose-500 italic">
                                  {lbl("رابط غير متاح", "Unavailable")}
                                </span>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}

                {certInfoCards.length === 0 && canSeeFiles && uploadedAttachments.length === 0 && (
                  <div
                    className="text-center py-8 rounded-xl border"
                    style={{
                      backgroundColor: THEME.card,
                      borderColor: THEME.borderLight,
                    }}
                  >
                    <FileText
                      className="w-8 h-8 mx-auto mb-2 opacity-50"
                      style={{ color: THEME.textMuted }}
                    />
                    <p
                      className="text-xs"
                      style={{ color: THEME.textMuted }}
                    >
                      {lbl("لا توجد معلومات شهادات أو ملفات محملة", "No certificates info or uploaded files")}
                    </p>
                  </div>
                )}

                {!canSeeFiles && (
                  <div className="p-3 bg-amber-500/15 border border-amber-500/30 rounded-lg text-amber-500 text-xs flex items-center gap-2 font-semibold">
                    <ShieldAlert className="w-4 h-4" />{" "}
                    {lbl(
                      "ليس لديك صلاحية عرض الملفات المرفقة",
                      "You do not have permission to view attached files"
                    )}
                  </div>
                )}
              </div>
              );
            })()}

            {/* ═══════════ FTL LIMITATIONS (SIMPLIFIED ASSIGNED CREW ONLY) ═══════════ */}
            {activeView === "ftl" && canSeeFTL && (
              <PortalFtlLimitationView
                crew={crew}
                myCrewData={myCrewData}
                flights={flights}
                settings={settings}
                THEME={THEME}
              />
            )}

            {/* ═══════════ MANUALS ═══════════ */}
            {activeView === "manuals" && canSeeManuals && (
              <div className="p-0.5 sm:p-1">
                <ManualsModule
                  settings={settings}
                  companyName={settings?.companyName}
                  lang={langMode}
                />
              </div>
            )}

            {/* ═══════════ COMPACT HH:MM (4-DIGIT) MY HOURS VIEW ═══════════ */}
            {activeView === "hours" && canSeeHours && (() => {
              const fmt4 = (min) => {
                const safe = Math.max(0, Math.round(Number(min) || 0));
                const h = Math.floor(safe / 60);
                const m = safe % 60;
                return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
              };
              const activeBreakdown = totalHours.isFiltered
                ? totalHours.filtered.byPosition
                : totalHours.all.byPosition;
              const recentCompleted = myFlights
                .filter(isFlightCompleted)
                .filter((f) => {
                  const baseStd = f.actual?.std || f.std;
                  if (!totalHours.isFiltered || !baseStd) return true;
                  const ts = new Date(baseStd).getTime();
                  if (isNaN(ts)) return false;
                  if (hoursFromDate && ts < new Date(hoursFromDate + "T00:00:00Z").getTime()) return false;
                  if (hoursToDate && ts > new Date(hoursToDate + "T23:59:59Z").getTime()) return false;
                  return true;
                })
                .sort((a, b) => new Date(b.actual?.std || b.std).getTime() - new Date(a.actual?.std || a.std).getTime())
                .slice(0, 12);

              return (
                <div className="space-y-3 max-w-4xl mx-auto">
                  {/* Compact 4-KPI Strip (0000:00 Format) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div
                      className="px-3 py-2.5 rounded-xl border"
                      style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                    >
                      <div className="text-[10px] font-bold uppercase flex items-center gap-1" style={{ color: THEME.textMuted }}>
                        <Timer className="w-3 h-3 text-sky-500" />
                        <span>{lbl("إجمالي البلوك", "All Block")}</span>
                      </div>
                      <div className="text-xl sm:text-2xl font-black font-mono tabular-nums mt-0.5" style={{ color: THEME.text }}>
                        {totalHours.isFiltered ? totalHours.filtered.blockHM : totalHours.all.blockHM}
                      </div>
                    </div>

                    <div
                      className="px-3 py-2.5 rounded-xl border"
                      style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                    >
                      <div className="text-[10px] font-bold uppercase flex items-center gap-1" style={{ color: THEME.textMuted }}>
                        <Plane className="w-3 h-3 text-emerald-500" />
                        <span>{lbl("إجمالي الطيران", "All Flight")}</span>
                      </div>
                      <div className="text-xl sm:text-2xl font-black font-mono tabular-nums mt-0.5 text-emerald-500">
                        {totalHours.isFiltered ? totalHours.filtered.flightHM : totalHours.all.flightHM}
                      </div>
                    </div>

                    <div
                      className="px-3 py-2.5 rounded-xl border"
                      style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                    >
                      <div className="text-[10px] font-bold uppercase flex items-center gap-1" style={{ color: THEME.textMuted }}>
                        <Moon className="w-3 h-3 text-indigo-400" />
                        <span>{lbl("نيت تيم بلوك", "Night Time Block")}</span>
                      </div>
                      <div className="text-xl sm:text-2xl font-black font-mono tabular-nums mt-0.5 text-indigo-400">
                        {totalHours.isFiltered ? totalHours.filtered.nightHM : totalHours.all.nightHM}
                      </div>
                    </div>

                    <div
                      className="px-3 py-2.5 rounded-xl border"
                      style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                    >
                      <div className="text-[10px] font-bold uppercase flex items-center gap-1" style={{ color: THEME.textMuted }}>
                        <Activity className="w-3 h-3 text-amber-500" />
                        <span>{lbl("القطاعات", "Sectors")}</span>
                      </div>
                      <div className="text-xl sm:text-2xl font-black font-mono tabular-nums mt-0.5" style={{ color: THEME.accent }}>
                        {totalHours.isFiltered ? totalHours.filtered.sectors : totalHours.all.sectors}
                      </div>
                    </div>
                  </div>

                  {/* Compact Period Filter & Quick Range Strip */}
                  <div
                    className="p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2"
                    style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <input
                        type="date"
                        value={hoursFromDate}
                        onChange={(e) => setHoursFromDate(e.target.value)}
                        className="px-2 py-1 rounded-lg text-xs font-mono tabular-nums border outline-none"
                        style={{ backgroundColor: THEME.bg, borderColor: THEME.borderLight, color: THEME.text }}
                      />
                      <span className="text-xs font-mono" style={{ color: THEME.textMuted }}>→</span>
                      <input
                        type="date"
                        value={hoursToDate}
                        onChange={(e) => setHoursToDate(e.target.value)}
                        className="px-2 py-1 rounded-lg text-xs font-mono tabular-nums border outline-none"
                        style={{ backgroundColor: THEME.bg, borderColor: THEME.borderLight, color: THEME.text }}
                      />
                    </div>

                    <div className="flex items-center gap-1 flex-wrap">
                      {[
                        { r: "thisMonth", l: lbl("الشهر", "Month") },
                        { r: "last30", l: lbl("30 يوم", "30d") },
                        { r: "thisYear", l: lbl("السنة", "Year") },
                        { r: "all", l: lbl("الكل", "All") },
                      ].map((btn) => (
                        <button
                          key={btn.r}
                          type="button"
                          onClick={() => setRange(btn.r)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg text-[11px] font-bold border transition hover:border-sky-500"
                          style={{
                            backgroundColor: THEME.surfaceSubtle,
                            color: THEME.text,
                            borderColor: THEME.borderLight,
                          }}
                        >
                          {btn.l}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Compact Position Breakdown (0000:00) */}
                  {Object.keys(activeBreakdown).length > 0 && (
                    <div
                      className="p-3 rounded-xl border space-y-2"
                      style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                    >
                      <div className="flex items-center justify-between text-xs font-bold flex-wrap gap-2">
                        <span className="flex items-center gap-1.5" style={{ color: THEME.text }}>
                          <Target className="w-3.5 h-3.5 text-sky-500" />
                          <span>
                            {totalHours.isFiltered
                              ? lbl("التفصيل حسب الوظيفة (الفترة)", "By Position (Filtered)")
                              : lbl("التفصيل حسب الوظيفة", "By Position")}
                          </span>
                        </span>
                        <span className="text-[10.5px] font-mono tabular-nums" style={{ color: THEME.textMuted }}>
                          {lbl("طيران:", "FLT:")} {totalHours.isFiltered ? totalHours.filtered.flightHM : totalHours.all.flightHM} · {lbl("ليلي:", "NIGHT:")} {totalHours.isFiltered ? totalHours.filtered.nightHM : totalHours.all.nightHM}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {Object.entries(activeBreakdown)
                          .sort(([a], [b]) => POS_ORDER.indexOf(a) - POS_ORDER.indexOf(b))
                          .map(([pos, data]) => (
                            <div
                              key={pos}
                              className="px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2"
                              style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                            >
                              <div>
                                <div className="text-xs font-black font-mono" style={{ color: THEME.text }}>{pos}</div>
                                <div className="text-[10px] font-mono tabular-nums" style={{ color: THEME.textMuted }}>
                                  {data.sectors} {lbl("قطاع", "sec")}
                                  {data.nightMin > 0 ? ` · N ${fmt4(data.nightMin)}` : ""}
                                </div>
                              </div>
                              <div className="text-sm font-black font-mono tabular-nums" style={{ color: THEME.accent }}>
                                {fmt4(data.blockMin)}
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                  {/* Compact Logged Sectors List (4-Digit Block, Flight & Night Block) */}
                  {recentCompleted.length > 0 && (
                    <div
                      className="rounded-xl border overflow-hidden"
                      style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                    >
                      <div
                        className="px-3 py-2 border-b text-[11px] font-bold flex items-center justify-between"
                        style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                      >
                        <span>{lbl("سجل القطاعات المحسوبة", "Logged Sectors")}</span>
                        <span className="font-mono tabular-nums" style={{ color: THEME.textMuted }}>
                          {recentCompleted.length}
                        </span>
                      </div>
                      <div className="divide-y max-h-64 overflow-y-auto" style={{ borderColor: THEME.borderLight }}>
                        {recentCompleted.map((f) => {
                          const a = f.actual || {};
                          const s1 = a.std || f.std;
                          const s2 = a.sta || f.sta;
                          const bMin = s1 && s2 ? Math.max(0, Math.round((new Date(s2) - new Date(s1)) / 60000)) : 0;
                          const fMin = a.takeoff && a.landing ? Math.max(0, Math.round((new Date(a.landing) - new Date(a.takeoff)) / 60000)) : 0;
                          const nMin = getFlightNightBlockMinutes(f);
                          return (
                            <div
                              key={f.id}
                              className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs font-mono tabular-nums"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-bold" style={{ color: THEME.accent }}>{f.flightNo}</span>
                                <span className="truncate" style={{ color: THEME.text }}>
                                  {f.dep}→{f.arr}
                                </span>
                                <span className="text-[10.5px] hidden sm:inline" style={{ color: THEME.textMuted }}>
                                  {String(s1 || "").slice(0, 10)}
                                </span>
                              </div>
                              <div className="flex items-center gap-2.5 shrink-0 font-bold">
                                <span title="Block Time" style={{ color: THEME.text }}>
                                  B {fmt4(bMin)}
                                </span>
                                <span title="Flight Time" className="text-emerald-500">
                                  F {fmt4(fMin)}
                                </span>
                                <span title="Night Time Block" className="text-indigo-400">
                                  N {fmt4(nMin)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* ═══════════ QUICK OPERATIONS HUB (CREW PORTAL ONLY) ═══════════ */}
            {activeView === "operations" && canSeeOperations && (
              <OperationsQuickHub
                flights={flights}
                setFlights={setFlights}
                reloadFlights={reloadFlights}
                crew={crew}
                fleet={fleet}
                settings={settings}
                user={targetUser}
                lang={langMode}
                previewMode={previewCrewPortal}
                setSyncStatus={setSyncStatus}
                onOpenSchedule={() => setActiveView("schedule")}
                onOpenFlightForms={(savedFlight) => {
                  setFormsHubFlightId(savedFlight?.id ? String(savedFlight.id) : null);
                  setActiveView("flight-forms");
                }}
              />
            )}

            {/* ═══════════ FLIGHT FORMS & GENDEC HUB (CREW PORTAL ONLY) ═══════════ */}
            {activeView === "flight-forms" && canSeeFlightForms && (
              <FlightFormsGdHub
                flights={flights}
                fleet={fleet}
                camoList={camoData.length > 0 ? camoData : safeArray(propCamoList)}
                crew={crew}
                settings={settings}
                user={targetUser}
                lang={langMode}
                previewMode={previewCrewPortal}
                initialFlightId={formsHubFlightId}
              />
            )}

            {/* ═══════════ GROUND SERVICES / FLIGHT SERVICES HUB ═══════════ */}
            {(activeView === "ground-services" && canSeeGroundServices) ||
            (activeView === "ground-services-dashboard" && canViewGroundServicesDashboard) ? (
              <GroundServicesPortalView
                flights={flights}
                setFlights={setFlights}
                reloadFlights={reloadFlights}
                fleet={fleet}
                settings={settings}
                setSettings={setSettings}
                users={users}
                crew={crew}
                myCrewData={myCrewData}
                targetUser={targetUser}
                canManage={canManageGroundServices}
                canViewDashboard={canViewGroundServicesDashboard}
                canReceiveNotify={canReceiveGroundServicesNotify}
                handlingOnly={activeView === "ground-services"}
                initialSection={
                  activeView === "ground-services-dashboard" ? "dashboard" : "handling"
                }
                THEME={THEME}
              />
            ) : null}

            {/* ═══════════ SIMPLIFIED JOURNEY LOG (CREW PORTAL ONLY) ═══════════ */}
            {activeView === "journey-log" && canSeeJourneyLog && (
              <div className="space-y-3">
                {/* Header + Filter Chips + Search */}
                <div
                  className="p-3 sm:p-4 rounded-2xl border space-y-2.5"
                  style={{
                    backgroundColor: THEME.card,
                    borderColor: THEME.borderLight,
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                        style={{ background: THEME.gradient }}
                      >
                        <ClipboardCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <h3
                          className="text-sm font-bold"
                          style={{ color: THEME.text }}
                        >
                          {lbl("سجل الرحلة والصور (Journey Log)", "Journey Log & Flight Photos")}
                        </h3>
                        <p
                          className="text-[11px]"
                          style={{ color: THEME.textMuted }}
                        >
                          {lbl(
                            "قائمة الرحلات لإدخال أو تحديث الجورني لوق مع عرض كل صور JL و TFL المربوطة بكل رحلة",
                            "Enter or update each flight's Journey Log and view all crew-captured JL & TFL photos linked to it"
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[
                        { id: "all", label: lbl(`الكل (${journeyLogStats.all})`, `All (${journeyLogStats.all})`) },
                        { id: "pending", label: lbl(`بانتظار الإدخال (${journeyLogStats.pending})`, `Pending (${journeyLogStats.pending})`) },
                        { id: "completed", label: lbl(`مكتملة (${journeyLogStats.completed})`, `Logged (${journeyLogStats.completed})`) },
                        { id: "with-photos", label: lbl(`بها صور (${journeyLogStats.withPhotos})`, `With Photos (${journeyLogStats.withPhotos})`) },
                      ].map((tabItem) => (
                        <button
                          key={tabItem.id}
                          type="button"
                          onClick={() => setJlFilterMode(tabItem.id)}
                          className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                            jlFilterMode === tabItem.id
                              ? "text-white border-transparent shadow-sm"
                              : ""
                          }`}
                          style={
                            jlFilterMode === tabItem.id
                              ? { background: THEME.gradient }
                              : {
                                  backgroundColor: THEME.surfaceSubtle,
                                  borderColor: THEME.borderLight,
                                  color: THEME.textMuted,
                                }
                          }
                        >
                          {tabItem.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="relative">
                    <Search
                      className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 opacity-60"
                      style={{ color: THEME.textMuted }}
                    />
                    <input
                      type="text"
                      value={jlSearch}
                      onChange={(e) => setJlSearch(e.target.value)}
                      placeholder={lbl(
                        "ابحث برقم الرحلة، التسجيل، المطار أو التاريخ...",
                        "Search flight number, reg, airport or date..."
                      )}
                      className="w-full min-h-[42px] ps-9 pe-3 py-2 text-xs rounded-xl border focus:outline-none"
                      style={{
                        backgroundColor: THEME.surfaceSubtle,
                        borderColor: THEME.borderLight,
                        color: THEME.text,
                      }}
                    />
                  </div>
                </div>

                {/* Flights List with Per-Flight Enter/Update JL & Linked JL/FTL Photos */}
                {journeyLogFlights.length === 0 ? (
                  <div
                    className="p-8 rounded-2xl border text-center text-xs"
                    style={{
                      backgroundColor: THEME.card,
                      borderColor: THEME.borderLight,
                      color: THEME.textMuted,
                    }}
                  >
                    {lbl(
                      "لا توجد رحلات مطابقة للبحث أو التصفية",
                      "No flights match your search or filter"
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {journeyLogFlights.slice(0, 100).map((f) => {
                      const done = isFlightCompleted(f);
                      const a = f.actual || {};
                      const fDate = (a.std || f.std || "").slice(0, 10) || "—";
                      const schedWindow = `${fmtHM(f.std)} → ${fmtHM(f.sta)}`;
                      const actualWindow = done
                        ? `${fmtHM(a.std)} → ${fmtHM(a.sta)}`
                        : null;
                      const flightJlPhotos = (jlPhotos || []).filter((p) =>
                        doesPhotoMatchFlight(p, f)
                      );
                      const flightFtlPhotos = (ftlPhotos || []).filter((p) =>
                        doesPhotoMatchFlight(p, f)
                      );
                      const totalFlightPhotos =
                        flightJlPhotos.length + flightFtlPhotos.length;

                      return (
                        <div
                          key={f.id}
                          className="p-3.5 rounded-2xl border flex flex-col justify-between gap-2.5 transition"
                          style={{
                            backgroundColor: THEME.card,
                            borderColor: done
                              ? "rgba(16, 185, 129, 0.4)"
                              : THEME.borderLight,
                          }}
                        >
                          {/* Flight Header + Enter / Update JL Button */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className="font-black font-mono text-sm"
                                  style={{ color: THEME.text }}
                                >
                                  {f.flightNo || "—"}
                                </span>
                                <span
                                  className="text-[11px] font-mono font-bold"
                                  style={{ color: THEME.accent }}
                                >
                                  {f.acft || "—"}
                                </span>
                                <span
                                  className={`text-[10.5px] font-bold px-1.5 py-0.5 rounded-md ${
                                    done
                                      ? "bg-emerald-500/15 text-emerald-500"
                                      : "bg-amber-500/15 text-amber-500"
                                  }`}
                                >
                                  {done
                                    ? lbl("تم الإدخال", "Logged")
                                    : lbl("بانتظار الإدخال", "Pending")}
                                </span>
                                {totalFlightPhotos > 0 && (
                                  <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-md bg-sky-500/15 text-sky-500 inline-flex items-center gap-1">
                                    <Camera className="w-3 h-3" />
                                    {totalFlightPhotos}
                                  </span>
                                )}
                              </div>

                              <div
                                className="flex items-center gap-1.5 text-xs font-mono font-bold tabular-nums"
                                style={{ color: THEME.text }}
                              >
                                <span>{f.dep || "—"}</span>
                                <Plane className="w-3.5 h-3.5 text-sky-500" />
                                <span>{f.arr || "—"}</span>
                                <span
                                  className="text-[11px] font-normal ms-1"
                                  style={{ color: THEME.textMuted }}
                                >
                                  · {fDate}
                                </span>
                              </div>

                              <div
                                className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono tabular-nums"
                                style={{ color: THEME.textMuted }}
                              >
                                <span>
                                  {lbl("المجدول:", "STD/STA:")} {schedWindow}Z
                                </span>
                                {actualWindow && (
                                  <span className="text-emerald-500 font-bold">
                                    {lbl("الفعلي:", "ACT:")} {actualWindow}Z
                                  </span>
                                )}
                                {a.flightLogRef && (
                                  <span className="text-sky-500 font-bold">
                                    TFL #{a.flightLogRef}
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => setEditingCompletedFlight(f)}
                              className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shrink-0 text-white shadow-sm cursor-pointer ${
                                done
                                  ? "bg-emerald-600 hover:bg-emerald-700"
                                  : "bg-sky-600 hover:bg-sky-700"
                              }`}
                            >
                              <ClipboardCheck className="w-3.5 h-3.5" />
                              <span>
                                {done
                                  ? lbl("تحديث الجورني لوق", "Update JL")
                                  : lbl("إدخال الجورني لوق", "Enter JL")}
                              </span>
                            </button>
                          </div>

                          {/* Linked Photos from My Schedule (View-Only, No Capture Here) */}
                          <div
                            className="p-2.5 rounded-xl space-y-2 border"
                            style={{
                              backgroundColor: THEME.surfaceSubtle,
                              borderColor: THEME.borderLight,
                            }}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div
                                className="text-[11px] font-bold flex items-center gap-2 flex-wrap"
                                style={{ color: THEME.textMuted }}
                              >
                                <span className="flex items-center gap-1 text-sky-500">
                                  <ImageIcon className="w-3.5 h-3.5" />
                                  {lbl(
                                    `صور JL: ${flightJlPhotos.length}`,
                                    `JL Photos: ${flightJlPhotos.length}`
                                  )}
                                </span>
                                <span className="opacity-40">·</span>
                                <span className="flex items-center gap-1 text-amber-500">
                                  <Clock className="w-3.5 h-3.5" />
                                  {lbl(
                                    `صور TFL: ${flightFtlPhotos.length}`,
                                    `TFL Photos: ${flightFtlPhotos.length}`
                                  )}
                                </span>
                              </div>
                              <span
                                className="text-[10px] font-semibold"
                                style={{ color: THEME.textMuted }}
                              >
                                {lbl("من جدولي (My Schedule)", "From My Schedule")}
                              </span>
                            </div>

                            {totalFlightPhotos === 0 ? (
                              <div
                                className="text-[11px] text-center py-1.5"
                                style={{ color: THEME.textMuted }}
                              >
                                {lbl(
                                  "لا توجد صور JL أو TFL مصوّرة من ماي سكجول لهذه الرحلة بعد",
                                  "No JL or TFL photos captured from My Schedule for this flight yet"
                                )}
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                {flightJlPhotos.map((p) => {
                                  const imgUrl = resolveJlPhotoPreviewUrl(p);
                                  const photoName =
                                    p.fileName || `JL_${f.flightNo || "FLT"}_${fDate}.jpg`;
                                  return (
                                    <div
                                      key={p.id}
                                      className="flex items-center justify-between gap-2 p-1.5 rounded-lg border"
                                      style={{
                                        backgroundColor: THEME.card,
                                        borderColor: "rgba(14, 165, 233, 0.25)",
                                      }}
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPreviewDoc({
                                            name: photoName,
                                            url: imgUrl,
                                            isImage: true,
                                          })
                                        }
                                        className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer"
                                      >
                                        <div className="w-12 h-10 rounded overflow-hidden bg-slate-900 shrink-0 relative">
                                          {imgUrl && (
                                            <img
                                              src={imgUrl}
                                              alt={photoName}
                                              className="w-full h-full object-cover"
                                            />
                                          )}
                                          <span className="absolute bottom-0 start-0 px-1 bg-sky-600/90 text-white text-[8px] font-bold">
                                            JL
                                          </span>
                                        </div>
                                        <div className="min-w-0">
                                          <div
                                            className="text-[11px] font-bold truncate"
                                            style={{ color: THEME.text }}
                                          >
                                            {p.tflNo
                                              ? `JL · TFL #${p.tflNo}`
                                              : lbl("صورة جورني لوق (JL)", "Journey Log Photo")}
                                          </div>
                                          <div
                                            className="text-[10px] truncate"
                                            style={{ color: THEME.textMuted }}
                                          >
                                            {lbl("بواسطة:", "By:")} {p.uploadedBy || lbl("طاقم", "Crew")} ·{" "}
                                            <span className="font-mono">
                                              {p.capturedAt ? String(p.capturedAt).slice(0, 10) : fDate}
                                            </span>
                                            {p.notes ? ` · ${p.notes}` : ""}
                                          </div>
                                        </div>
                                      </button>
                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPreviewDoc({
                                              name: photoName,
                                              url: imgUrl,
                                              isImage: true,
                                            })
                                          }
                                          className="min-h-[34px] px-2 rounded-lg bg-sky-500/15 text-sky-500 hover:bg-sky-500/25 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                                          title={lbl("عرض الصورة", "View")}
                                        >
                                          <Eye className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            downloadPhotoAsset(imgUrl, photoName).catch(() =>
                                              showToast(lbl("تعذر تحميل الصورة", "Download failed"), "error")
                                            )
                                          }
                                          className="min-h-[34px] px-2 rounded-lg bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                                          title={lbl("تحميل الصورة", "Download")}
                                        >
                                          <Download className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteJlPhoto(p.id)}
                                          className="min-h-[34px] px-2 rounded-lg bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                                          title={lbl("حذف الصورة", "Delete")}
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}

                                {flightFtlPhotos.map((fp) => {
                                  const imgUrl = resolveFtlPhotoPreviewUrl(fp);
                                  const photoName =
                                    fp.fileName || `TFL_${f.flightNo || "FLT"}_${fDate}.jpg`;
                                  return (
                                    <div
                                      key={fp.id}
                                      className="flex items-center justify-between gap-2 p-1.5 rounded-lg border"
                                      style={{
                                        backgroundColor: THEME.card,
                                        borderColor: "rgba(245, 158, 11, 0.25)",
                                      }}
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPreviewDoc({
                                            name: photoName,
                                            url: imgUrl,
                                            isImage: true,
                                          })
                                        }
                                        className="flex items-center gap-2 min-w-0 flex-1 text-start cursor-pointer"
                                      >
                                        <div className="w-12 h-10 rounded overflow-hidden bg-slate-900 shrink-0 relative">
                                          {imgUrl && (
                                            <img
                                              src={imgUrl}
                                              alt={photoName}
                                              className="w-full h-full object-cover"
                                            />
                                          )}
                                          <span className="absolute bottom-0 start-0 px-1 bg-amber-600/90 text-white text-[8px] font-bold">
                                            TFL
                                          </span>
                                        </div>
                                        <div className="min-w-0">
                                          <div
                                            className="text-[11px] font-bold truncate"
                                            style={{ color: THEME.text }}
                                          >
                                            {fp.ftlRef
                                              ? `TFL #${fp.ftlRef}`
                                              : lbl("صورة TFL", "TFL Photo")}
                                          </div>
                                          <div
                                            className="text-[10px] truncate"
                                            style={{ color: THEME.textMuted }}
                                          >
                                            {lbl("بواسطة:", "By:")} {fp.uploadedBy || lbl("طاقم", "Crew")} ·{" "}
                                            <span className="font-mono">
                                              {fp.capturedAt ? String(fp.capturedAt).slice(0, 10) : fDate}
                                            </span>
                                            {fp.notes ? ` · ${fp.notes}` : ""}
                                          </div>
                                        </div>
                                      </button>
                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPreviewDoc({
                                              name: photoName,
                                              url: imgUrl,
                                              isImage: true,
                                            })
                                          }
                                          className="min-h-[34px] px-2 rounded-lg bg-sky-500/15 text-sky-500 hover:bg-sky-500/25 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                                          title={lbl("عرض الصورة", "View")}
                                        >
                                          <Eye className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            downloadPhotoAsset(imgUrl, photoName).catch(() =>
                                              showToast(lbl("تعذر تحميل الصورة", "Download failed"), "error")
                                            )
                                          }
                                          className="min-h-[34px] px-2 rounded-lg bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                                          title={lbl("تحميل الصورة", "Download")}
                                        >
                                          <Download className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteFtlPhoto(fp.id)}
                                          className="min-h-[34px] px-2 rounded-lg bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                                          title={lbl("حذف الصورة", "Delete")}
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Unlinked photos (if any) + optional full collapsible gallery */}
                {(() => {
                  const unlinkedJl = (jlPhotos || []).filter(
                    (p) => !quickCompletableFlights.some((f) => doesPhotoMatchFlight(p, f))
                  );
                  const unlinkedFtl = (ftlPhotos || []).filter(
                    (p) => !quickCompletableFlights.some((f) => doesPhotoMatchFlight(p, f))
                  );
                  const totalAllPhotos = (jlPhotos || []).length + (ftlPhotos || []).length;
                  if (totalAllPhotos === 0 && unlinkedJl.length === 0 && unlinkedFtl.length === 0) {
                    return null;
                  }
                  const showList = jlShowAllArchive || unlinkedJl.length > 0 || unlinkedFtl.length > 0;
                  const itemsToShow = jlShowAllArchive
                    ? [
                        ...(jlPhotos || []).map((p) => ({ ...p, __kind: "jl" })),
                        ...(ftlPhotos || []).map((p) => ({ ...p, __kind: "ftl" })),
                      ]
                    : [
                        ...unlinkedJl.map((p) => ({ ...p, __kind: "jl" })),
                        ...unlinkedFtl.map((p) => ({ ...p, __kind: "ftl" })),
                      ];

                  return (
                    <div
                      className="p-3.5 rounded-2xl border space-y-2.5"
                      style={{
                        backgroundColor: THEME.card,
                        borderColor: THEME.borderLight,
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold" style={{ color: THEME.text }}>
                          <ImageIcon className="w-4 h-4 text-sky-500" />
                          <span>
                            {jlShowAllArchive
                              ? lbl(`أرشيف جميع صور JL و TFL (${totalAllPhotos})`, `All JL & TFL Photos Archive (${totalAllPhotos})`)
                              : unlinkedJl.length + unlinkedFtl.length > 0
                              ? lbl(
                                  `صور غير مربوطة برحلة ظاهرة (${unlinkedJl.length + unlinkedFtl.length})`,
                                  `Unlinked Photos (${unlinkedJl.length + unlinkedFtl.length})`
                                )
                              : lbl(`إجمالي صور البوابة (${totalAllPhotos})`, `Total Portal Photos (${totalAllPhotos})`)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setJlShowAllArchive((v) => !v)}
                          className="min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer"
                          style={{
                            backgroundColor: THEME.surfaceSubtle,
                            borderColor: THEME.borderLight,
                            color: THEME.text,
                          }}
                        >
                          {jlShowAllArchive
                            ? lbl("إخفاء الأرشيف", "Hide Archive")
                            : lbl("عرض كل الصور", "View All Photos")}
                        </button>
                      </div>

                      {showList && itemsToShow.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {itemsToShow.map((item) => {
                            const isFtl = item.__kind === "ftl";
                            const imgUrl = isFtl
                              ? resolveFtlPhotoPreviewUrl(item)
                              : resolveJlPhotoPreviewUrl(item);
                            const name =
                              item.fileName ||
                              `${isFtl ? "TFL" : "JL"}_${item.flightNo || "FLT"}.jpg`;
                            return (
                              <div
                                key={`${item.__kind}_${item.id}`}
                                className="rounded-xl border overflow-hidden flex flex-col justify-between"
                                style={{
                                  backgroundColor: THEME.surfaceSubtle,
                                  borderColor: THEME.borderLight,
                                }}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewDoc({ name, url: imgUrl, isImage: true })
                                  }
                                  className="relative h-32 w-full bg-slate-900 overflow-hidden text-start cursor-pointer"
                                >
                                  {imgUrl && (
                                    <img
                                      src={imgUrl}
                                      alt={name}
                                      className="w-full h-full object-cover"
                                    />
                                  )}
                                  <span
                                    className={`absolute top-2 start-2 px-1.5 py-0.5 rounded text-white text-[9.5px] font-bold ${
                                      isFtl ? "bg-amber-600/90" : "bg-sky-600/90"
                                    }`}
                                  >
                                    {isFtl ? "TFL" : "JL"} · {item.flightNo || "FLT"}
                                  </span>
                                  {(item.tflNo || item.ftlRef) && (
                                    <span className="absolute bottom-2 end-2 px-1.5 py-0.5 rounded bg-black/75 text-white text-[9.5px] font-mono font-bold">
                                      #{item.tflNo || item.ftlRef}
                                    </span>
                                  )}
                                </button>
                                <div className="p-2 flex items-center justify-between gap-2 text-[10.5px]">
                                  <div className="min-w-0">
                                    <div className="font-bold truncate" style={{ color: THEME.text }}>
                                      {item.dep && item.arr ? `${item.dep}→${item.arr}` : item.acft || "—"}
                                    </div>
                                    <div className="truncate" style={{ color: THEME.textMuted }}>
                                      {item.uploadedBy || lbl("طاقم", "Crew")} ·{" "}
                                      {item.flightDate || String(item.capturedAt || "").slice(0, 10)}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewDoc({ name, url: imgUrl, isImage: true })
                                      }
                                      className="p-1.5 rounded-lg bg-sky-500/15 text-sky-500 cursor-pointer"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        downloadPhotoAsset(imgUrl, name).catch(() =>
                                          showToast(lbl("تعذر تحميل الصورة", "Download failed"), "error")
                                        )
                                      }
                                      className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-500 cursor-pointer"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        isFtl
                                          ? handleDeleteFtlPhoto(item.id)
                                          : handleDeleteJlPhoto(item.id)
                                      }
                                      className="p-1.5 rounded-lg bg-rose-500/15 text-rose-500 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* ═══════════ QUALITY DASHBOARD (CREW PORTAL) ═══════════ */}
            {activeView === "quality" && canSeeQuality && (
              <PortalQualityView
                flights={flights}
                crew={crew}
                fleet={fleetLocal.length > 0 ? fleetLocal : safeArray(rawFleet || fleet)}
                camoList={safeArray(propCamoList)}
                melList={safeArray(propMelList)}
                users={users}
                roles={roles}
                leave={leave}
                roster={roster}
                standby={standby}
                training={safeArray(propTraining)}
                auditLogs={auditLogs}
                loginHistory={loginHistory}
                settings={settings}
                onRefresh={reloadFlights}
                THEME={THEME}
              />
            )}

            {/* ═══════════ TRAINING & TASKS DASHBOARD (CREW PORTAL) ═══════════ */}
            {activeView === "training" && canSeeTraining && (
              <PortalTrainingView
                crew={crew}
                training={safeArray(propTraining)}
                setTraining={setTraining}
                flights={flights}
                fleet={fleetLocal.length > 0 ? fleetLocal : safeArray(rawFleet || fleet)}
                camoList={safeArray(propCamoList)}
                melList={safeArray(propMelList)}
                users={users}
                roles={roles}
                leave={leave}
                roster={roster}
                standby={standby}
                auditLogs={auditLogs}
                loginHistory={loginHistory}
                settings={settings}
                onRefresh={reloadFlights}
                user={targetUser}
                THEME={THEME}
              />
            )}

            {/* ═══════════ INTERNAL MESSAGES CENTER (CREW PORTAL TILE) ═══════════ */}
            {activeView === "messages" && canSeeMessages && (
              <MessagesCenter
                mode="page"
                currentUser={targetUser}
                users={users}
                isMessagesAdmin={isMessagesAdmin}
                THEME={THEME}
              />
            )}

            {/* ═══════════ INCIDENT REPORTS CENTER (CREW PORTAL TILE) ═══════════ */}
            {activeView === "incident-reports" && canSeeReports && (
              <ReportsCenter
                mode="page"
                currentUser={targetUser}
                users={users}
                isReportsOfficer={isReportsOfficer}
                THEME={THEME}
              />
            )}

            {/* ═══════════ TOP MANAGEMENT & GENERAL MANAGER VIEW (PORTAL) ═══════════ */}
            {activeView === "top-management" && canSeeTopManagement && (() => {
              const allFlights = safeArray(flights);
              const todayStr = todayISO();
              const flightsToday = allFlights.filter((f) => String(f.std || "").slice(0, 10) === todayStr).length;
              const fleetSource = fleetLocal.length > 0 ? fleetLocal : safeArray(rawFleet || fleet);
              const airworthyCount = fleetSource.filter(
                (a) => String(a.status || "AIRWORTHY").toUpperCase() === "AIRWORTHY"
              ).length;
              const fleetPct = fleetSource.length > 0 ? Math.round((airworthyCount / fleetSource.length) * 100) : 100;
              const salesPipeline = safeArray(tmSalesData?.trips)
                .filter((tr) => tr.status !== "cancelled")
                .reduce((s, tr) => s + (Number(tr.price) || 0), 0);
              const pendingExecApprovals = safeArray(tmData?.approvals).filter((a) => a.status === "Pending");
              const pendingLeaves = safeArray(tmLeaveLocal).filter(
                (l) => String(l.status || "pending").toLowerCase() === "pending"
              );
              const activeDirectives = safeArray(tmData?.directives);

              const handlePortalExecDecision = async (item, status) => {
                if (!canManageGmApprovals) return;
                const nextApprovals = safeArray(tmData?.approvals).map((a) =>
                  a.id === item.id
                    ? {
                        ...a,
                        status,
                        decisionNotes:
                          tmNoteMap[item.id] ||
                          (status === "Approved" ? "Approved by GM (Crew Portal)" : "Declined by GM (Crew Portal)"),
                        decidedBy: targetUser?.fullName || targetUser?.username || "General Manager",
                        decidedAt: todayISO(),
                      }
                    : a
                );
                const next = { ...tmData, approvals: nextApprovals };
                setTmData(next);
                await topManagementAPI.saveData(next);
                showToast(
                  status === "Approved"
                    ? lbl("تم اعتماد القرار بنجاح", "Decision approved")
                    : lbl("تم رفض الطلب", "Request rejected"),
                  status === "Approved" ? "success" : "info"
                );
              };

              const handlePortalLeaveDecision = async (lv, status) => {
                if (!canManageGmApprovals && !checkPerm(targetUser, "leave.approve")) return;
                try {
                  const updatedObj = {
                    ...lv,
                    status,
                    approvedBy: targetUser?.fullName || targetUser?.username || "General Manager",
                    approvedAt: new Date().toISOString(),
                  };
                  await leaveAPI.update(lv.id, updatedObj);
                  setTmLeaveLocal((prev) =>
                    safeArray(prev).map((x) => (String(x.id) === String(lv.id) ? updatedObj : x))
                  );
                  if (typeof setLeave === "function") {
                    setLeave((prev) =>
                      safeArray(prev).map((x) => (String(x.id) === String(lv.id) ? updatedObj : x))
                    );
                  }
                  showToast(
                    status === "approved"
                      ? lbl(`تمت الموافقة على إجازة ${lv.crewName}`, `Approved leave for ${lv.crewName}`)
                      : lbl(`تم رفض إجازة ${lv.crewName}`, `Rejected leave for ${lv.crewName}`),
                    status === "approved" ? "success" : "info"
                  );
                } catch (err) {
                  showToast(lbl("خطأ في التحديث: ", "Update failed: ") + (err?.message || ""), "error");
                }
              };

              const handlePortalPublishDirective = async (e) => {
                e.preventDefault();
                if (!canManageGmDirectives) return;
                if (!tmNewDirective.titleAr.trim() && !tmNewDirective.title.trim()) {
                  showToast(lbl("أدخل عنوان التوجيه", "Enter directive title"), "warning");
                  return;
                }
                const dirItem = {
                  id: `DIR-${Date.now().toString().slice(-6)}`,
                  title: tmNewDirective.title.trim() || tmNewDirective.titleAr.trim(),
                  titleAr: tmNewDirective.titleAr.trim() || tmNewDirective.title.trim(),
                  department: tmNewDirective.department,
                  priority: tmNewDirective.priority,
                  issuedBy: targetUser?.fullName || "General Manager",
                  issuedAt: todayISO(),
                  deadline: todayISO(),
                  status: "Active",
                  body: tmNewDirective.body.trim(),
                  acknowledgedBy: [],
                };
                const next = { ...tmData, directives: [dirItem, ...safeArray(tmData?.directives)] };
                setTmData(next);
                await topManagementAPI.saveData(next);
                setTmNewDirective({ titleAr: "", title: "", department: "All Departments", priority: "urgent", body: "" });
                setTmShowDirectiveComposer(false);
                showToast(lbl("تم إصدار التوجيه الإداري", "Directive issued"), "success");
              };

              const handlePortalAckDirective = async (dir) => {
                const actor = targetUser?.fullName || targetUser?.username || "Executive";
                const ackList = safeArray(dir.acknowledgedBy);
                if (ackList.includes(actor)) return;
                const next = {
                  ...tmData,
                  directives: safeArray(tmData?.directives).map((d) =>
                    d.id === dir.id ? { ...d, acknowledgedBy: [...ackList, actor] } : d
                  ),
                };
                setTmData(next);
                await topManagementAPI.saveData(next);
                showToast(lbl("تم تأكيد الاطلاع", "Acknowledged"), "success");
              };

              return (
                <div className="space-y-3">
                  {/* Executive Banner */}
                  <div
                    className="p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3"
                    style={{
                      backgroundColor: THEME.card,
                      borderColor: "rgba(234, 179, 8, 0.35)",
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm"
                        style={{ background: "linear-gradient(135deg, #b45309, #eab308)" }}
                      >
                        <Crown className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-black truncate" style={{ color: THEME.text }}>
                          {lbl("مكتب الإدارة العليا والمدير العام", "Senior Management & GM Portal")}
                        </h3>
                        <p className="text-xs truncate" style={{ color: THEME.textMuted }}>
                          {lbl(
                            "العمليات، الأساطيل، المبيعات واعتمادات المدير العام",
                            "Live operations, fleet, approvals & directives"
                          )}
                        </p>
                      </div>
                    </div>

                    {typeof onOpenTab === "function" &&
                      !previewCrewPortal &&
                      checkPerm(targetUser, "top_management.view") && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveView(null);
                            onOpenTab("topManagement");
                          }}
                          className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 shadow-sm"
                          style={{ background: THEME.gradient }}
                        >
                          <Building2 className="w-3.5 h-3.5" />
                          <span>{lbl("فتح القسم الكامل", "Full Suite")}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                  </div>

                  {/* 4 Live KPI Summary Cards */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                    {[
                      {
                        label: lbl("رحلات اليوم / الإجمالي", "Flights Today / Total"),
                        value: `${flightsToday} / ${allFlights.length}`,
                        icon: Plane,
                        color: "#0284c7",
                      },
                      {
                        label: lbl("جاهزية الأسطول", "Fleet Airworthy"),
                        value: `${fleetPct}% (${airworthyCount}/${fleetSource.length})`,
                        icon: ShieldCheck,
                        color: "#10b981",
                      },
                      {
                        label: lbl("اعتمادات معلقة", "Pending GM Queue"),
                        value: `${pendingExecApprovals.length + pendingLeaves.length}`,
                        icon: Clock,
                        color: "#f59e0b",
                      },
                      {
                        label: lbl("محفظة المبيعات", "Charter Pipeline"),
                        value: `$${salesPipeline.toLocaleString()}`,
                        icon: Briefcase,
                        color: "#6366f1",
                      },
                    ].map((kpi, idx) => {
                      const KIcon = kpi.icon;
                      return (
                        <div
                          key={idx}
                          className="p-3 rounded-xl border"
                          style={{
                            backgroundColor: THEME.card,
                            borderColor: THEME.borderLight,
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold truncate" style={{ color: THEME.textMuted }}>
                              {kpi.label}
                            </span>
                            <KIcon className="w-4 h-4 shrink-0" style={{ color: kpi.color }} />
                          </div>
                          <div className="text-base sm:text-lg font-black font-mono tabular-nums mt-1" style={{ color: THEME.text }}>
                            {kpi.value}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Sub-Navigation */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {[
                      {
                        id: "approvals",
                        ar: `الاعتمادات المعلقة (${pendingExecApprovals.length + pendingLeaves.length})`,
                        en: `Approvals Inbox (${pendingExecApprovals.length + pendingLeaves.length})`,
                        icon: CheckCircle2,
                      },
                      {
                        id: "directives",
                        ar: `توجيهات المدير العام (${activeDirectives.length})`,
                        en: `GM Directives (${activeDirectives.length})`,
                        icon: Megaphone,
                      },
                      {
                        id: "snapshot",
                        ar: "مؤشرات الأقسام",
                        en: "Dept Snapshot",
                        icon: BarChart3,
                      },
                    ].map((pill) => {
                      const PIcon = pill.icon;
                      const isActive = tmSubTab === pill.id;
                      return (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => setTmSubTab(pill.id)}
                          className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition"
                          style={
                            isActive
                              ? { background: THEME.gradient, color: "#ffffff", borderColor: "transparent" }
                              : {
                                  backgroundColor: THEME.card,
                                  borderColor: THEME.borderLight,
                                  color: THEME.textMuted,
                                }
                          }
                        >
                          <PIcon className="w-3.5 h-3.5" />
                          <span>{lbl(pill.ar, pill.en)}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* VIEW A: APPROVALS INBOX */}
                  {tmSubTab === "approvals" && (
                    <div className="space-y-4">
                      {/* Executive Decisions */}
                      <div
                        className="p-4 rounded-2xl border space-y-3"
                        style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                      >
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-black flex items-center gap-2" style={{ color: THEME.text }}>
                            <Crown className="w-4 h-4 text-amber-500" />
                            <span>{lbl("قرارات الإدارة العليا بانتظار الاعتماد", "Pending Executive Decisions")}</span>
                          </h4>
                          <span className="text-xs font-mono font-bold text-amber-500">
                            {pendingExecApprovals.length}
                          </span>
                        </div>

                        {pendingExecApprovals.length === 0 ? (
                          <div className="py-6 text-center text-xs" style={{ color: THEME.textMuted }}>
                            {lbl("لا توجد قرارات تنفيذية معلقة حالياً", "No pending executive decisions")}
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {pendingExecApprovals.map((item) => (
                              <div
                                key={item.id}
                                className="p-3.5 rounded-xl border space-y-2"
                                style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                              >
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-500">
                                    {item.id}
                                  </span>
                                  <span className="text-[11px] font-bold" style={{ color: THEME.accent }}>
                                    {item.department}
                                  </span>
                                  <span className="text-[11px]" style={{ color: THEME.textMuted }}>
                                    · {item.requestedBy}
                                  </span>
                                </div>
                                <div className="text-sm font-bold" style={{ color: THEME.text }}>
                                  {lbl(item.titleAr || item.title, item.title || item.titleAr)}
                                </div>
                                <div className="text-xs" style={{ color: THEME.textMuted }}>
                                  {item.impact} · {item.createdAt}
                                </div>

                                {canManageGmApprovals && (
                                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t" style={{ borderColor: THEME.borderLight }}>
                                    <input
                                      type="text"
                                      value={tmNoteMap[item.id] || ""}
                                      onChange={(e) =>
                                        setTmNoteMap((prev) => ({ ...prev, [item.id]: e.target.value }))
                                      }
                                      placeholder={lbl("توجيه أو ملاحظة المدير العام...", "GM note (optional)...")}
                                      className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border text-xs"
                                      style={{
                                        backgroundColor: THEME.card,
                                        borderColor: THEME.borderLight,
                                        color: THEME.text,
                                      }}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handlePortalExecDecision(item, "Approved")}
                                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>{lbl("اعتماد", "Approve")}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handlePortalExecDecision(item, "Rejected")}
                                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 flex items-center gap-1"
                                    >
                                      <XCircle className="w-3.5 h-3.5" />
                                      <span>{lbl("رفض", "Reject")}</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Crew Leave Approvals */}
                      <div
                        className="p-4 rounded-2xl border space-y-3"
                        style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                      >
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-black flex items-center gap-2" style={{ color: THEME.text }}>
                            <Calendar className="w-4 h-4 text-sky-500" />
                            <span>{lbl("طلبات إجازات الطاقم بانتظار الموافقة", "Pending Crew Leave Approvals")}</span>
                          </h4>
                          <span className="text-xs font-mono font-bold text-sky-500">{pendingLeaves.length}</span>
                        </div>

                        {pendingLeaves.length === 0 ? (
                          <div className="py-6 text-center text-xs" style={{ color: THEME.textMuted }}>
                            {lbl("لا توجد طلبات إجازات معلقة", "No pending leave requests")}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            {pendingLeaves.map((lv) => (
                              <div
                                key={lv.id}
                                className="p-3 rounded-xl border space-y-2"
                                style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold" style={{ color: THEME.text }}>
                                    {lv.crewName || "Crew Member"}
                                  </span>
                                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-500/15 text-sky-500 font-bold">
                                    {lv.type || "ANNUAL"} · {lv.days || 1}d
                                  </span>
                                </div>
                                <div className="text-[11px] font-mono" style={{ color: THEME.textMuted }}>
                                  {lv.fromDate} → {lv.toDate}
                                </div>
                                {(canManageGmApprovals || checkPerm(targetUser, "leave.approve")) && (
                                  <div className="flex items-center gap-2 pt-1">
                                    <button
                                      type="button"
                                      onClick={() => handlePortalLeaveDecision(lv, "approved")}
                                      className="flex-1 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700"
                                    >
                                      {lbl("موافقة", "Approve")}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handlePortalLeaveDecision(lv, "rejected")}
                                      className="flex-1 py-1.5 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700"
                                    >
                                      {lbl("رفض", "Reject")}
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* VIEW B: GM DIRECTIVES */}
                  {tmSubTab === "directives" && (
                    <div
                      className="p-4 rounded-2xl border space-y-3"
                      style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-black flex items-center gap-2" style={{ color: THEME.text }}>
                          <Megaphone className="w-4 h-4 text-amber-500" />
                          <span>{lbl("توجيهات وتعليمات المدير العام", "General Manager Directives")}</span>
                        </h4>
                        {canManageGmDirectives && (
                          <button
                            type="button"
                            onClick={() => setTmShowDirectiveComposer((v) => !v)}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold text-white flex items-center gap-1"
                            style={{ background: THEME.gradient }}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{lbl("إصدار توجيه", "New Directive")}</span>
                          </button>
                        )}
                      </div>

                      {tmShowDirectiveComposer && canManageGmDirectives && (
                        <form
                          onSubmit={handlePortalPublishDirective}
                          className="p-3.5 rounded-xl border space-y-2.5"
                          style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={tmNewDirective.titleAr}
                              onChange={(e) => setTmNewDirective({ ...tmNewDirective, titleAr: e.target.value })}
                              placeholder={lbl("عنوان التوجيه بالعربية...", "Title (Arabic)...")}
                              className="px-3 py-2 rounded-lg border text-xs"
                              style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.text }}
                            />
                            <select
                              value={tmNewDirective.priority}
                              onChange={(e) => setTmNewDirective({ ...tmNewDirective, priority: e.target.value })}
                              className="px-3 py-2 rounded-lg border text-xs"
                              style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.text }}
                            >
                              <option value="urgent">{lbl("عاجل جداً", "Urgent")}</option>
                              <option value="high">{lbl("أولوية عالية", "High")}</option>
                              <option value="normal">{lbl("اعتيادي", "Normal")}</option>
                            </select>
                          </div>
                          <textarea
                            rows={2}
                            value={tmNewDirective.body}
                            onChange={(e) => setTmNewDirective({ ...tmNewDirective, body: e.target.value })}
                            placeholder={lbl("نص التوجيه الإداري...", "Directive message...")}
                            className="w-full px-3 py-2 rounded-lg border text-xs"
                            style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.text }}
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setTmShowDirectiveComposer(false)}
                              className="px-3 py-1.5 rounded-lg border text-xs"
                              style={{ borderColor: THEME.borderLight, color: THEME.textMuted }}
                            >
                              {lbl("إلغاء", "Cancel")}
                            </button>
                            <button
                              type="submit"
                              className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 flex items-center gap-1"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{lbl("نشر التوجيه", "Publish")}</span>
                            </button>
                          </div>
                        </form>
                      )}

                      <div className="space-y-2.5">
                        {activeDirectives.map((dir) => {
                          const actor = targetUser?.fullName || targetUser?.username || "Executive";
                          const acked = safeArray(dir.acknowledgedBy).includes(actor);
                          return (
                            <div
                              key={dir.id}
                              className="p-3.5 rounded-xl border space-y-1.5"
                              style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-500">
                                      {dir.priority?.toUpperCase()}
                                    </span>
                                    <span className="text-[11px] font-bold" style={{ color: THEME.accent }}>
                                      {dir.department}
                                    </span>
                                  </div>
                                  <h5 className="text-sm font-bold mt-1" style={{ color: THEME.text }}>
                                    {lbl(dir.titleAr || dir.title, dir.title || dir.titleAr)}
                                  </h5>
                                </div>
                                <button
                                  type="button"
                                  disabled={acked}
                                  onClick={() => handlePortalAckDirective(dir)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border shrink-0 ${
                                    acked ? "bg-emerald-500/15 text-emerald-500 border-emerald-500/30" : ""
                                  }`}
                                  style={acked ? undefined : { borderColor: THEME.borderLight, color: THEME.text }}
                                >
                                  {acked ? lbl("تم الاطلاع ✓", "Ack'd ✓") : lbl("تأكيد الاطلاع", "Acknowledge")}
                                </button>
                              </div>
                              {dir.body && (
                                <p className="text-xs leading-relaxed" style={{ color: THEME.textMuted }}>
                                  {dir.body}
                                </p>
                              )}
                              <div className="text-[10px] font-mono pt-1" style={{ color: THEME.textMuted }}>
                                {dir.issuedBy} · {dir.issuedAt}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* VIEW C: STRATEGIC KPI SNAPSHOT */}
                  {tmSubTab === "snapshot" && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {safeArray(tmData?.strategicTargets).map((tgt) => {
                        const actual =
                          tgt.metricKey === "fleetReady"
                            ? fleetPct
                            : tgt.metricKey === "revenue"
                            ? salesPipeline
                            : tgt.metricKey === "otp"
                            ? 97
                            : 95;
                        const pct =
                          tgt.targetValue > 0
                            ? Math.min(100, Math.round((actual / tgt.targetValue) * 100))
                            : 0;
                        return (
                          <div
                            key={tgt.id}
                            className="p-4 rounded-xl border space-y-2"
                            style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                          >
                            <div className="text-[11px] font-bold" style={{ color: THEME.accent }}>
                              {tgt.department}
                            </div>
                            <div className="text-sm font-black" style={{ color: THEME.text }}>
                              {lbl(tgt.labelAr, tgt.labelEn)}
                            </div>
                            <div className="flex items-center justify-between text-xs font-mono">
                              <span style={{ color: THEME.text }}>
                                {tgt.unit === "USD" ? `$${actual.toLocaleString()}` : `${actual}${tgt.unit}`}
                              </span>
                              <span style={{ color: THEME.textMuted }}>
                                / {tgt.unit === "USD" ? `$${Number(tgt.targetValue).toLocaleString()}` : `${tgt.targetValue}${tgt.unit}`}
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: THEME.surfaceSubtle }}>
                              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* ═══════════ MY ROSTER VIEW (PORTAL) ═══════════ */}
            {activeView === "my-roster" && canSeeMyRoster && (
              <MyRosterPortalView
                roster={roster}
                setRoster={setRoster}
                standby={standby}
                leave={leave}
                flights={flights}
                crew={crew}
                myCrewData={myCrewData}
                targetUser={targetUser}
                canViewAllRoster={canViewAllRoster}
                THEME={THEME}
              />
            )}

            {/* ═══════════ CREW DIRECTORY & DOCUMENTS (PORTAL) ═══════════ */}
            {activeView === "crew" && canSeeCrew && (() => {
              const allCrewList = safeArray(crew);
              const dynamicPosOptions = getPositionOptions(settings) || [];
              const posMetaMap = new Map();
              dynamicPosOptions.forEach((p) => {
                if (!p?.key) return;
                posMetaMap.set(String(p.key), {
                  key: String(p.key),
                  short: p.short || POS_SHORT_MAP[p.key] || "",
                  label: lbl(p.ar || p.en || p.key, p.en || p.ar || p.key),
                });
              });

              const getMemberPositions = (c) => {
                const primary = String(c?.role || c?.position || "").trim();
                let sec = [];
                if (Array.isArray(c?.secondaryRoles)) {
                  sec = c.secondaryRoles;
                } else if (typeof c?.secondaryRoles === "string" && c.secondaryRoles.trim()) {
                  try {
                    const parsed = JSON.parse(c.secondaryRoles);
                    if (Array.isArray(parsed)) sec = parsed;
                  } catch {
                    sec = c.secondaryRoles.split(",");
                  }
                }
                const all = [primary, ...sec.map((x) => String(x || "").trim())].filter(Boolean);
                return Array.from(new Set(all));
              };

              // Include any extra positions present on crew records so no member is unfilterable
              const positionCounts = new Map();
              allCrewList.forEach((c) => {
                const memberPositions = getMemberPositions(c);
                memberPositions.forEach((posKey) => {
                  positionCounts.set(posKey, (positionCounts.get(posKey) || 0) + 1);
                  if (!posMetaMap.has(posKey)) {
                    posMetaMap.set(posKey, {
                      key: posKey,
                      short: POS_SHORT_MAP[posKey] || "",
                      label: posKey,
                    });
                  }
                });
              });

              const positionFilterChoices = Array.from(posMetaMap.values()).filter(
                (p) => (positionCounts.get(p.key) || 0) > 0 || dynamicPosOptions.some((d) => d.key === p.key)
              );

              const q = crewPortalSearch.trim().toLowerCase();
              const filteredCrewList = allCrewList.filter((c) => {
                if (crewPortalPositionFilter) {
                  const memberPositions = getMemberPositions(c);
                  if (!memberPositions.includes(crewPortalPositionFilter)) return false;
                }
                if (!q) return true;
                const hay = `${c.fullName || ""} ${c.empNo || ""} ${c.role || ""} ${c.position || ""} ${
                  c.licenseNo || ""
                } ${c.passportNo || ""} ${getAssignedAircrafts(c).join(" ")}`.toLowerCase();
                return hay.includes(q);
              });

              const hasCrewPortalFilters = Boolean(q || crewPortalPositionFilter);

              return (
                <div className="space-y-3">
                  <div
                    className="p-2.5 sm:p-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center gap-2"
                    style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                  >
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 opacity-60" style={{ color: THEME.textMuted }} />
                      <input
                        type="text"
                        value={crewPortalSearch}
                        onChange={(e) => setCrewPortalSearch(e.target.value)}
                        placeholder={lbl("ابحث بالاسم، الرقم الوظيفي، الوظيفة أو الطائرة...", "Search name, ID, position or aircraft...")}
                        className="w-full min-h-[42px] ps-9 pe-3 py-1.5 rounded-xl text-xs border outline-none"
                        style={{ backgroundColor: THEME.bg, borderColor: THEME.borderLight, color: THEME.text }}
                      />
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={crewPortalPositionFilter}
                        onChange={(e) => setCrewPortalPositionFilter(e.target.value)}
                        aria-label={lbl("تصفية حسب البوزشن", "Filter by Position")}
                        className="flex-1 sm:flex-none sm:min-w-[165px] max-w-full min-h-[42px] px-3 py-1.5 rounded-xl text-xs font-semibold border outline-none cursor-pointer"
                        style={{ backgroundColor: THEME.bg, borderColor: crewPortalPositionFilter ? THEME.accent : THEME.borderLight, color: THEME.text }}
                      >
                        <option value="">{lbl("كل البوزشن (الكل)", "All Positions")}</option>
                        {positionFilterChoices.map((pos) => {
                          const cnt = positionCounts.get(pos.key) || 0;
                          const display = pos.short && pos.short !== pos.label ? `${pos.short} — ${pos.label}` : pos.label;
                          return (
                            <option key={pos.key} value={pos.key}>
                              {display} ({cnt})
                            </option>
                          );
                        })}
                      </select>
                      {hasCrewPortalFilters && (
                        <button
                          type="button"
                          onClick={() => {
                            setCrewPortalSearch("");
                            setCrewPortalPositionFilter("");
                          }}
                          className="min-h-[42px] px-2.5 rounded-xl text-[11px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/25 shrink-0 cursor-pointer"
                        >
                          {lbl("مسح", "Clear")}
                        </button>
                      )}
                      <div className="text-xs font-mono font-bold tabular-nums px-1.5 shrink-0" style={{ color: THEME.accent }}>
                        {filteredCrewList.length} / {allCrewList.length}
                      </div>
                    </div>
                  </div>

                  {filteredCrewList.length === 0 ? (
                    <div className="p-8 rounded-2xl border text-center text-xs" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.textMuted }}>
                      {lbl("لا توجد نتائج مطابقة", "No matching crew members")}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {filteredCrewList.map((member) => {
                        const docs = getDocs(member).map((d, i) => normalizeDoc(d, i)).filter(Boolean);
                        const isExpanded = String(expandedCrewPortalId) === String(member.id);
                        const ratings = getAssignedAircrafts(member);
                        const expDates = [
                          { label: lbl("الرخصة", "LIC"), d: member.licenseExpiry },
                          { label: lbl("الطبي", "MED"), d: member.medicalExpiry },
                          { label: lbl("الجواز", "PP"), d: member.passportExpiry },
                        ].filter((x) => x.d);

                        return (
                          <div
                            key={member.id}
                            className="p-3 rounded-2xl border space-y-2"
                            style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-sm truncate" style={{ color: THEME.text }}>
                                    {member.fullName}
                                  </span>
                                  {member.empNo && (
                                    <span className="text-[11px] font-mono font-bold text-sky-500">
                                      #{member.empNo}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] mt-0.5 font-mono" style={{ color: THEME.textMuted }}>
                                  {POS_SHORT_MAP[member.role] || member.role || "—"}
                                  {member.nationality ? ` · ${member.nationality}` : ""}
                                  {ratings.length > 0 ? ` · ${ratings.join(", ")}` : ""}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => setExpandedCrewPortalId(isExpanded ? null : member.id)}
                                className="min-h-[38px] px-2.5 py-1 rounded-xl text-[11px] font-bold border transition shrink-0"
                                style={{
                                  backgroundColor: isExpanded ? `${THEME.accent}18` : THEME.surfaceSubtle,
                                  borderColor: isExpanded ? THEME.accent : THEME.borderLight,
                                  color: isExpanded ? THEME.accent : THEME.text,
                                }}
                              >
                                {lbl(`الوثائق (${docs.length})`, `Docs (${docs.length})`)}
                              </button>
                            </div>

                            {(member.phone || member.email) && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono" style={{ color: THEME.textMuted }}>
                                {member.phone && (
                                  <a href={`tel:${member.phone}`} className="inline-flex items-center gap-1 hover:underline">
                                    <Phone className="w-3 h-3 text-sky-500" />
                                    {member.phone}
                                  </a>
                                )}
                                {member.email && (
                                  <span className="inline-flex items-center gap-1 truncate">
                                    <Mail className="w-3 h-3 text-emerald-500" />
                                    {member.email}
                                  </span>
                                )}
                              </div>
                            )}

                            {expDates.length > 0 && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10.5px] font-mono tabular-nums">
                                {expDates.map((ex) => {
                                  const st = docStatus(ex.d);
                                  const days = daysUntil(ex.d);
                                  return (
                                    <span
                                      key={ex.label}
                                      className={`font-semibold ${
                                        st === "expired"
                                          ? "text-rose-500"
                                          : st === "critical" || st === "expiring"
                                          ? "text-amber-500"
                                          : ""
                                      }`}
                                      style={st === "valid" ? { color: THEME.textMuted } : undefined}
                                    >
                                      {ex.label}: {String(ex.d).slice(0, 10)}
                                      {days !== null ? ` (${days}d)` : ""}
                                    </span>
                                  );
                                })}
                              </div>
                            )}

                            {isExpanded && (
                              <div className="pt-2 space-y-1.5">
                                {docs.length === 0 ? (
                                  <div className="text-[11px] text-center py-2" style={{ color: THEME.textMuted }}>
                                    {lbl("لا توجد مستندات مرفقة", "No attached documents")}
                                  </div>
                                ) : (
                                  docs.map((doc, idx) => (
                                    <div
                                      key={idx}
                                      className="p-2 rounded-xl flex items-center justify-between gap-2 text-xs"
                                      style={{ backgroundColor: THEME.surfaceSubtle }}
                                    >
                                      <div className="min-w-0 flex-1">
                                        <div className="font-semibold truncate" style={{ color: THEME.text }}>{doc.name}</div>
                                        {doc.expiry && (
                                          <div className="text-[10px] font-mono" style={{ color: THEME.textMuted }}>
                                            {String(doc.expiry).slice(0, 10)}
                                          </div>
                                        )}
                                      </div>
                                      {doc.url && (
                                        <div className="flex items-center gap-1 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => setPreviewDoc(doc)}
                                            className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg border hover:border-sky-500 flex items-center justify-center"
                                            style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.text }}
                                            title={lbl("معاينة", "Preview")}
                                          >
                                            <Eye className="w-3.5 h-3.5" />
                                          </button>
                                          {canDownloadCrewDocs && (
                                            <a
                                              href={toPreviewFileUrl(doc.url, doc.name)}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              download={doc.name}
                                              className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg border hover:border-emerald-500 flex items-center justify-center"
                                              style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.accent }}
                                              title={lbl("تحميل", "Download")}
                                            >
                                              <Download className="w-3.5 h-3.5" />
                                            </a>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  ))
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* ═══════════ FLEET & DOCUMENTS (PORTAL) ═══════════ */}
            {activeView === "fleet" && canSeeFleet && (() => {
              const sourceFleet = fleetLocal.length > 0 ? fleetLocal : safeArray(rawFleet || fleet);
              const sourceCamo = camoData.length > 0 ? camoData : safeArray(propCamoList);
              const sourceMel = melData.length > 0 || propMelList === undefined ? melData : safeArray(propMelList);
              const { unifiedFleet, unifiedCamo } = buildUnifiedFleetAndCamo(sourceFleet, sourceCamo);
              const camoMap = new Map(unifiedCamo.map((c) => [normalizeReg(c.reg), c]));
              const q = fleetPortalSearch.trim().toLowerCase();

              const fleetCards = unifiedFleet.filter((ac) => {
                if (!q) return true;
                return `${ac.reg || ""} ${ac.type || ""} ${ac.msn || ""} ${ac.status || ""}`.toLowerCase().includes(q);
              });

              return (
                <div className="space-y-3">
                  <div
                    className="p-2.5 sm:p-3 rounded-2xl border flex items-center justify-between gap-2"
                    style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                  >
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 opacity-60" style={{ color: THEME.textMuted }} />
                      <input
                        type="text"
                        value={fleetPortalSearch}
                        onChange={(e) => setFleetPortalSearch(e.target.value)}
                        placeholder={lbl("ابحث بتسجيل الطائرة، الطراز أو MSN...", "Search registration, type, MSN...")}
                        className="w-full min-h-[42px] ps-9 pe-3 py-1.5 rounded-xl text-xs border outline-none"
                        style={{ backgroundColor: THEME.bg, borderColor: THEME.borderLight, color: THEME.text }}
                      />
                    </div>
                    <div className="text-xs font-mono font-bold tabular-nums px-2 shrink-0" style={{ color: THEME.accent }}>
                      {fleetCards.length} / {unifiedFleet.length}
                    </div>
                  </div>

                  {fleetCards.length === 0 ? (
                    <div className="p-8 rounded-2xl border text-center text-xs" style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.textMuted }}>
                      {lbl("لا توجد طائرات مطابقة", "No matching aircraft")}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {fleetCards.map((ac) => {
                        const regKey = normalizeReg(ac.reg);
                        const camoItem = camoMap.get(regKey);
                        const openMels = sourceMel.filter((m) => normalizeReg(m.reg) === regKey && String(m.status || "OPEN").toUpperCase() !== "CLOSED");
                        const rawDocs = [...getDocs(ac), ...(camoItem ? getDocs(camoItem) : [])];
                        const seenDocUrls = new Set();
                        const docs = rawDocs
                          .map((d, i) => normalizeDoc(d, i))
                          .filter((d) => {
                            if (!d?.url || seenDocUrls.has(d.url)) return false;
                            seenDocUrls.add(d.url);
                            return true;
                          });
                        const isExpanded = expandedFleetPortalReg === regKey;
                        const certList = [
                          { label: "COA", d: ac.coaExpiry || camoItem?.coaExpiry },
                          { label: "INS", d: ac.insuranceExpiry || camoItem?.insuranceExpiry },
                          { label: "NOISE", d: ac.noiseCertExpiry || camoItem?.noiseCertExpiry },
                          { label: "ARC", d: camoItem?.nextCheckDate },
                        ].filter((x) => x.d);

                        const isAirworthy = String(ac.status || "AIRWORTHY").toUpperCase() === "AIRWORTHY";

                        return (
                          <div
                            key={regKey || ac.id}
                            className="p-3 rounded-2xl border space-y-2"
                            style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-black font-mono text-sm" style={{ color: THEME.accent }}>
                                    {ac.reg}
                                  </span>
                                  <span className="text-xs font-mono font-bold" style={{ color: THEME.text }}>
                                    {ac.type || "—"}
                                  </span>
                                  <span
                                    className={`text-[10.5px] font-bold ${
                                      isAirworthy ? "text-emerald-500" : "text-rose-500"
                                    }`}
                                  >
                                    · {ac.status || "AIRWORTHY"}
                                  </span>
                                </div>
                                <div className="text-[11px] font-mono mt-0.5" style={{ color: THEME.textMuted }}>
                                  {ac.msn ? `MSN: ${ac.msn}` : ""}
                                  {ac.seats ? ` · ${ac.seats} Seats` : ""}
                                  {openMels.length > 0 ? ` · MEL: ${openMels.length}` : ""}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => setExpandedFleetPortalReg(isExpanded ? null : regKey)}
                                className="min-h-[38px] px-2.5 py-1 rounded-xl text-[11px] font-bold border transition shrink-0"
                                style={{
                                  backgroundColor: isExpanded ? `${THEME.accent}18` : THEME.surfaceSubtle,
                                  borderColor: isExpanded ? THEME.accent : THEME.borderLight,
                                  color: isExpanded ? THEME.accent : THEME.text,
                                }}
                              >
                                {lbl(`المستندات (${docs.length})`, `Docs (${docs.length})`)}
                              </button>
                            </div>

                            {certList.length > 0 && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10.5px] font-mono tabular-nums">
                                {certList.map((cert) => {
                                  const st = docStatus(cert.d);
                                  return (
                                    <span
                                      key={cert.label}
                                      className={`font-semibold ${
                                        st === "expired"
                                          ? "text-rose-500"
                                          : st === "critical" || st === "expiring"
                                          ? "text-amber-500"
                                          : ""
                                      }`}
                                      style={st === "valid" ? { color: THEME.textMuted } : undefined}
                                    >
                                      {cert.label}: {String(cert.d).slice(0, 10)}
                                    </span>
                                  );
                                })}
                              </div>
                            )}

                            {isExpanded && (
                              <div className="pt-2 space-y-1.5">
                                {docs.length === 0 ? (
                                  <div className="text-[11px] text-center py-2" style={{ color: THEME.textMuted }}>
                                    {lbl("لا توجد مستندات مرفقة للطائرة", "No aircraft documents attached")}
                                  </div>
                                ) : (
                                  docs.map((doc, idx) => (
                                    <div
                                      key={idx}
                                      className="p-2 rounded-xl flex items-center justify-between gap-2 text-xs"
                                      style={{ backgroundColor: THEME.surfaceSubtle }}
                                    >
                                      <div className="min-w-0 flex-1">
                                        <div className="font-semibold truncate" style={{ color: THEME.text }}>{doc.name}</div>
                                        {doc.expiry && (
                                          <div className="text-[10px] font-mono" style={{ color: THEME.textMuted }}>
                                            {String(doc.expiry).slice(0, 10)}
                                          </div>
                                        )}
                                      </div>
                                      {doc.url && (
                                        <div className="flex items-center gap-1 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => setPreviewDoc(doc)}
                                            className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg border hover:border-sky-500 flex items-center justify-center"
                                            style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.text }}
                                            title={lbl("معاينة", "Preview")}
                                          >
                                            <Eye className="w-3.5 h-3.5" />
                                          </button>
                                          {canDownloadFleetDocs && (
                                            <a
                                              href={toPreviewFileUrl(doc.url, doc.name)}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              download={doc.name}
                                              className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg border hover:border-emerald-500 flex items-center justify-center"
                                              style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight, color: THEME.accent }}
                                              title={lbl("تحميل", "Download")}
                                            >
                                              <Download className="w-3.5 h-3.5" />
                                            </a>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  ))
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* ═══════════ LOADSHEET (W&B + CG ENVELOPE + E-SIGNATURE) ═══════════ */}
            {activeView === "loadsheet" && canSeeLoadsheet && (() => {
              const sourceFleet =
                fleetLocal.length > 0 ? fleetLocal : safeArray(rawFleet || fleet);
              const sourceCamo =
                camoData.length > 0 ? camoData : safeArray(propCamoList);
              const unifiedFleet = buildUnifiedFleetAndCamo(
                sourceFleet,
                sourceCamo
              ).unifiedFleet;
              return (
                <PortalLoadsheetView
                  fleet={unifiedFleet.length > 0 ? unifiedFleet : sourceFleet}
                  flights={flights}
                  assignedAircraftRegs={assignedAircraftRegs}
                  rawAssignedAircrafts={rawAssignedAircrafts}
                  myCrewData={myCrewData}
                  user={targetUser}
                  settings={settings}
                  THEME={THEME}
                  darkMode={darkMode}
                  langMode={langMode}
                  lbl={lbl}
                  canStamp={canExportCompletedStamp}
                  isOnline={isOnline}
                />
              );
            })()}

            {/* ═══════════ AIRCRAFT PERFORMANCE & RUNWAY ANALYSIS (RTOW) ═══════════ */}
            {activeView === "performance" && canSeePerformance && (() => {
              const sourceFleet =
                fleetLocal.length > 0 ? fleetLocal : safeArray(rawFleet || fleet);
              const sourceCamo =
                camoData.length > 0 ? camoData : safeArray(propCamoList);
              const unifiedFleet = buildUnifiedFleetAndCamo(
                sourceFleet,
                sourceCamo
              ).unifiedFleet;
              return (
                <PortalAircraftPerformanceView
                  fleet={unifiedFleet.length > 0 ? unifiedFleet : sourceFleet}
                  flights={flights}
                  myFlights={myFlights}
                  assignedAircraftRegs={assignedAircraftRegs}
                  rawAssignedAircrafts={rawAssignedAircrafts}
                  myCrewData={myCrewData}
                  user={targetUser}
                  settings={settings}
                  THEME={THEME}
                  darkMode={darkMode}
                  langMode={langMode}
                  lbl={lbl}
                  canStamp={canExportCompletedStamp}
                  canPrint={canExportCompletedPdf}
                />
              );
            })()}
          </div>
        </div>
      )}

      {/* ═══ Full-Screen 24H Complete Flight Modal ═══ */}
      {editingCompletedFlight && canEditCompleted && (
        <CompleteFlightModal
          flight={editingCompletedFlight}
          fleet={fleet}
          crew={crew}
          onClose={() => setEditingCompletedFlight(null)}
          onSave={saveCompletedFlightInPortal}
        />
      )}

      {/* ═══ Smart Camera Document Scanner Modal (JL & TFL/FTL) ═══ */}
      {scannerTarget && (
        <SmartDocScannerModal
          open={Boolean(scannerTarget)}
          docType={scannerTarget.docType}
          flight={scannerTarget.flight}
          initialFile={scannerTarget.initialFile || null}
          initialRef={
            scannerTarget.docType === "jl" ? jlPhotoTflInput : ftlPhotoRefInput
          }
          initialNotes={
            scannerTarget.docType === "jl" ? jlPhotoNotesInput : ftlPhotoNotesInput
          }
          onClose={() => setScannerTarget(null)}
          onSave={async (scannedFile, { ref = "", notes = "" } = {}) => {
            if (scannerTarget.docType === "jl") {
              await handleCaptureOrUploadJlPhoto(scannerTarget.flight, scannedFile, {
                tflNo: ref,
                notes,
              });
            } else {
              await handleCaptureOrUploadFtlPhoto(scannerTarget.flight, scannedFile, {
                ftlRef: ref,
                notes,
              });
            }
          }}
        />
      )}

      {/* ═══ File Preview Modal ═══ */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4"
          style={{
            backgroundColor: "rgba(0,0,0,0.85)",
            backdropFilter: "blur(4px)",
          }}
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="rounded-2xl shadow-2xl w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden"
            style={{
              backgroundColor: THEME.card,
              border: `1px solid ${THEME.borderLight}`,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="p-3 flex items-center justify-between gap-2"
              style={{ background: THEME.gradient, color: "white" }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-5 h-5 flex-shrink-0" />
                <span className="font-bold text-sm truncate">
                  {(previewDoc.name || "Document").replace(/\.[^/.]+$/, "")}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {(previewDoc.downloadUrl || previewDoc.url) && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadPhotoAsset(
                        toDisplayImageUrl(previewDoc.downloadUrl || previewDoc.url) ||
                          previewDoc.downloadUrl ||
                          previewDoc.url,
                        previewDoc.name || "document"
                      ).catch(() => {})
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{lbl("تحميل", "Download")}</span>
                  </button>
                )}
                <button
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 rounded-lg hover:bg-white/20 transition flex-shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 dark:bg-slate-900 relative overflow-hidden">
              {(previewDoc.isImage ||
                /^data:image\//i.test(previewDoc.url || "") ||
                /\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(previewDoc.name || "")) &&
              toDisplayImageUrl(previewDoc.url) ? (
                <img
                  src={toDisplayImageUrl(previewDoc.url)}
                  alt={previewDoc.name}
                  className="w-full h-full object-contain"
                />
              ) : previewDoc.url ? (
                <PdfCanvasViewer
                  pdfData={previewDoc.url}
                  title={previewDoc.name || "Document Preview"}
                  fileName={previewDoc.name || "document.pdf"}
                  maxHeight="100%"
                  className="w-full h-full border-0"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-6 text-sm text-slate-500">
                  {lbl("لا يتوفر رابط صالح لمعاينة هذا المستند", "No valid link available to preview this document")}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* ═══ Personal Password Change Modal (Current Member Only) ═══ */}
      {passwordModalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4"
          style={{
            backgroundColor: "rgba(0,0,0,0.7)",
            backdropFilter: "blur(6px)",
          }}
          onClick={() => {
            if (!pwdSaving) setPasswordModalOpen(false);
          }}
        >
          <div
            className="rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            style={{
              backgroundColor: THEME.card,
              border: `1px solid ${THEME.borderLight}`,
              color: THEME.text,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              className="px-5 py-4 flex items-start justify-between gap-3"
              style={{ borderBottom: `1px solid ${THEME.borderLight}` }}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Lock
                    className="w-4 h-4 shrink-0"
                    style={{ color: THEME.accent }}
                  />
                  <h3
                    className="font-bold text-base leading-tight truncate"
                    style={{ color: THEME.text }}
                  >
                    {lbl("تغيير كلمة المرور", "Change My Password")}
                  </h3>
                </div>
                <div
                  className="mt-1 flex items-center gap-1.5 text-xs truncate"
                  style={{ color: THEME.textMuted }}
                >
                  <span className="truncate font-medium">
                    {myOwnUserObj?.fullName ||
                      targetUser?.fullName ||
                      myOwnUserObj?.username ||
                      "User"}
                  </span>
                  {(myOwnUserObj?.username || targetUser?.username) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono truncate">
                        @{myOwnUserObj?.username || targetUser?.username}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!pwdSaving) setPasswordModalOpen(false);
                }}
                className="p-1.5 rounded-lg transition shrink-0"
                style={{
                  backgroundColor: THEME.surfaceSubtle,
                  color: THEME.textMuted,
                }}
                aria-label={lbl("إغلاق", "Close")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSavePassword} className="p-5 space-y-4">
              {hasExistingPassword && (
                <div>
                  <label
                    className="block text-xs font-semibold mb-1.5"
                    style={{ color: THEME.text }}
                  >
                    {lbl("كلمة المرور الحالية", "Current Password")}
                  </label>
                  <input
                    type={showPasswordText ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      if (pwdError) setPwdError("");
                    }}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    required
                    className="w-full text-sm font-mono px-3.5 py-2.5 rounded-xl border focus:outline-none transition"
                    style={{
                      backgroundColor: THEME.surfaceSubtle,
                      borderColor: THEME.borderLight,
                      color: THEME.text,
                    }}
                  />
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    className="text-xs font-semibold"
                    style={{ color: THEME.text }}
                  >
                    {lbl("كلمة المرور الجديدة", "New Password")}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPasswordText((v) => !v)}
                    className="text-xs font-medium flex items-center gap-1 transition whitespace-nowrap"
                    style={{ color: THEME.textMuted }}
                  >
                    {showPasswordText ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>{lbl("إخفاء", "Hide")}</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>{lbl("إظهار", "Show")}</span>
                      </>
                    )}
                  </button>
                </div>
                <input
                  type={showPasswordText ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (pwdError) setPwdError("");
                  }}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  required
                  className="w-full text-sm font-mono px-3.5 py-2.5 rounded-xl border focus:outline-none transition"
                  style={{
                    backgroundColor: THEME.surfaceSubtle,
                    borderColor: THEME.borderLight,
                    color: THEME.text,
                  }}
                />
              </div>

              <div>
                <label
                  className="block text-xs font-semibold mb-1.5"
                  style={{ color: THEME.text }}
                >
                  {lbl("تأكيد كلمة المرور الجديدة", "Confirm New Password")}
                </label>
                <input
                  type={showPasswordText ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (pwdError) setPwdError("");
                  }}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  required
                  className="w-full text-sm font-mono px-3.5 py-2.5 rounded-xl border focus:outline-none transition"
                  style={{
                    backgroundColor: THEME.surfaceSubtle,
                    borderColor: THEME.borderLight,
                    color: THEME.text,
                  }}
                />
              </div>

              {pwdError && (
                <div className="px-3 py-2.5 rounded-xl text-xs bg-rose-500/10 border border-rose-500/25 text-rose-500 font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{pwdError}</span>
                </div>
              )}

              <div className="pt-1 flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={pwdSaving}
                  onClick={() => setPasswordModalOpen(false)}
                  className="flex-1 py-2.5 px-4 rounded-xl border font-semibold text-xs transition whitespace-nowrap disabled:opacity-50"
                  style={{
                    backgroundColor: THEME.surfaceSubtle,
                    borderColor: THEME.borderLight,
                    color: THEME.textMuted,
                  }}
                >
                  {lbl("إلغاء", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={pwdSaving}
                  className="flex-1 py-2.5 px-4 rounded-xl text-white font-semibold text-xs transition flex items-center justify-center gap-1.5 shadow-sm whitespace-nowrap disabled:opacity-50"
                  style={{ background: THEME.gradient }}
                >
                  {pwdSaving ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>
                    {pwdSaving
                      ? lbl("جاري الحفظ...", "Saving...")
                      : lbl("حفظ كلمة المرور", "Save Password")}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══ Operational Phone Directory Modal ═══ */}
      <PhoneDirectoryModal
        isOpen={directoryOpen}
        onClose={() => setDirectoryOpen(false)}
        crew={crew}
        users={users}
        lang={langMode}
      />

      {/* ═══ Simple Airport Directory Modal ═══ */}
      <AirportDirectoryModal
        isOpen={airportDirectoryOpen}
        onClose={() => setAirportDirectoryOpen(false)}
        simpleMode
      />

      {/* ═══ Department-Scoped Voice AI Assistant Modal ═══ */}
      {canUseVoiceAi && (
        <PortalVoiceAiModal
          open={voiceAiOpen}
          onClose={() => setVoiceAiOpen(false)}
          flights={flights}
          setFlights={setFlights}
          reloadFlights={reloadFlights}
          fleet={fleet}
          camoList={camoData.length > 0 ? camoData : safeArray(propCamoList)}
          crew={crew}
          myCrewMember={myCrewData}
          settings={settings}
          user={targetUser}
          perms={{
            canUseVoiceAi,
            canVoiceCrew,
            canVoiceWeather,
            canVoiceDispatch,
            canVoiceHandling,
            canVoiceFtl,
            canVoiceForms,
            canVoiceFormsDownload,
            canVoiceFormsWhatsApp,
            canPrintWithStamp: canExportCompletedStamp,
            canPrintWithoutStamp: canExportCompletedNoStamp,
            canSeeFleet,
            canDownloadFleetDocs,
            canSeeCrew,
            canDownloadCrewDocs,
          }}
          THEME={THEME}
          darkMode={darkMode}
        />
      )}

      {/* ═══ Internal Messages Center Modal (Header Icon next to Notifications) ═══ */}
      {messagesOpen && (
        <MessagesCenter
          mode="modal"
          open={messagesOpen}
          onClose={() => setMessagesOpen(false)}
          currentUser={targetUser}
          users={users}
          isMessagesAdmin={isMessagesAdmin}
          THEME={THEME}
        />
      )}

      {/* ═══ Incident Reports Center Modal (Header Icon) ═══ */}
      {reportsCenterOpen && (
        <ReportsCenter
          mode="modal"
          open={reportsCenterOpen}
          onClose={() => setReportsCenterOpen(false)}
          currentUser={targetUser}
          users={users}
          isReportsOfficer={isReportsOfficer}
          THEME={THEME}
        />
      )}

      {/* ═══ Interactive Airport Card Modal ═══ */}
      <AirportCardModal
        code={airportCardTarget?.code}
        flightDate={airportCardTarget?.flightDate}
        onClose={() => setAirportCardTarget(null)}
      />

      {/* ═══ Mobile-to-Desktop QR Login Scanner Modal ═══ */}
      <QrLoginScannerModal
        isOpen={qrScannerOpen}
        onClose={() => setQrScannerOpen(false)}
        user={user}
      />
    </div>
  );
}

/* ═══════════ Simplified Assigned-Crew FTL Limitation View ═══════════ */
function PortalFtlLimitationView({ crew = [], myCrewData, flights = [], settings, THEME }) {
  const lbl = useBiText();
  const [selectedDate, setSelectedDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const activeFtlCfg = useMemo(() => getActiveFtlConfig(settings), [settings]);

  const assignedCrewIds = useMemo(() => {
    const ids = new Set();
    (flights || []).forEach((f) => {
      safeArray(f.crewSlots).forEach((s) => {
        if (s?.crewId) ids.add(String(s.crewId).trim());
      });
    });
    return ids;
  }, [flights]);

  const assignedCrewList = useMemo(
    () =>
      (crew || []).filter(
        (c) => c?.id && assignedCrewIds.has(String(c.id).trim())
      ),
    [crew, assignedCrewIds]
  );

  const [selectedCrewId, setSelectedCrewId] = useState(() => {
    if (myCrewData?.id && assignedCrewIds.has(String(myCrewData.id).trim())) {
      return String(myCrewData.id);
    }
    return assignedCrewList[0]?.id ? String(assignedCrewList[0].id) : "";
  });

  useEffect(() => {
    if (myCrewData?.id) {
      setSelectedCrewId(String(myCrewData.id));
    } else if (
      (!selectedCrewId || !assignedCrewIds.has(String(selectedCrewId))) &&
      assignedCrewList[0]?.id
    ) {
      setSelectedCrewId(String(assignedCrewList[0].id));
    }
  }, [myCrewData?.id, assignedCrewList, assignedCrewIds, selectedCrewId]);

  const activeCrewMember = useMemo(() => {
    if (myCrewData?.id) return myCrewData;
    return (
      assignedCrewList.find((c) => String(c.id) === String(selectedCrewId)) ||
      assignedCrewList[0] ||
      null
    );
  }, [myCrewData, assignedCrewList, selectedCrewId]);

  const isAssignedOnFlights = Boolean(
    activeCrewMember?.id && assignedCrewIds.has(String(activeCrewMember.id).trim())
  );

  const summary = useMemo(() => {
    if (!activeCrewMember?.id) return null;
    return getCrewCumulativeSummary(
      activeCrewMember.id,
      selectedDate,
      flights,
      { settings, crewMember: activeCrewMember, crewList: crew }
    );
  }, [activeCrewMember, selectedDate, flights, settings, crew]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const tomorrowStr = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  if (!activeCrewMember || (!myCrewData?.id && assignedCrewList.length === 0)) {
    return (
      <div
        className="max-w-3xl mx-auto p-6 rounded-2xl border text-center space-y-2"
        style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
      >
        <Clock className="w-8 h-8 text-sky-500 mx-auto opacity-85" />
        <div className="text-sm font-bold" style={{ color: THEME.text }}>
          {lbl(
            "لا يوجد طاقم معين على الرحلات حالياً",
            "No operating crew currently assigned to flights"
          )}
        </div>
        <div className="text-xs" style={{ color: THEME.textMuted }}>
          {lbl(
            "تظهر هنا حدود ساعات الطيران (FTL Limitations) لأفراد الطاقم المعينين فقط.",
            "FTL limitations are displayed exclusively for crew assigned as operating crew."
          )}
        </div>
      </div>
    );
  }

  const maxDailyDutyMin = Math.max(1, (summary?.maxDailyDutyHours || activeFtlCfg?.maxDailyDutyHours || 14) * 60);
  const fdpRatio = summary ? Math.min(100, Math.round((summary.fdpMin / Math.max(1, summary.maxFdpMin)) * 100)) : 0;
  const dutyRatio = summary ? Math.min(100, Math.round((summary.dutyMin / maxDailyDutyMin) * 100)) : 0;
  const fdpRemMin = summary ? summary.maxFdpMin - summary.fdpMin : 0;
  const dutyRemMin = summary ? maxDailyDutyMin - summary.dutyMin : 0;

  const limitItems = summary
    ? [
        {
          id: "d7",
          title: lbl("خدمة 7 أيام", "7-Day Duty"),
          usedStr: summary.cumulativeDuty.d7.usedStr,
          limitStr: summary.cumulativeDuty.d7.limitStr,
          remainingStr: summary.cumulativeDuty.d7.remainingStr,
          pct: summary.cumulativeDuty.d7.pct,
          exceeded: summary.cumulativeDuty.d7.exceeded,
        },
        {
          id: "d14",
          title: lbl("خدمة 14 يوم", "14-Day Duty"),
          usedStr: summary.cumulativeDuty.d14.usedStr,
          limitStr: summary.cumulativeDuty.d14.limitStr,
          remainingStr: summary.cumulativeDuty.d14.remainingStr,
          pct: summary.cumulativeDuty.d14.pct,
          exceeded: summary.cumulativeDuty.d14.exceeded,
        },
        {
          id: "d28",
          title: lbl("خدمة 28 يوم", "28-Day Duty"),
          usedStr: summary.cumulativeDuty.d28.usedStr,
          limitStr: summary.cumulativeDuty.d28.limitStr,
          remainingStr: summary.cumulativeDuty.d28.remainingStr,
          pct: summary.cumulativeDuty.d28.pct,
          exceeded: summary.cumulativeDuty.d28.exceeded,
        },
        {
          id: "b28",
          title: lbl("طيران 28 يوم", "28-Day Block"),
          usedStr: summary.cumulativeBlock.d28.usedStr,
          limitStr: summary.cumulativeBlock.d28.limitStr,
          remainingStr: summary.cumulativeBlock.d28.remainingStr,
          pct: summary.cumulativeBlock.d28.pct,
          exceeded: summary.cumulativeBlock.d28.exceeded,
        },
        {
          id: "year",
          title: lbl("طيران السنة", "Calendar Year Block"),
          usedStr: summary.cumulativeBlock.year.usedStr,
          limitStr: summary.cumulativeBlock.year.limitStr,
          remainingStr: summary.cumulativeBlock.year.remainingStr,
          pct: summary.cumulativeBlock.year.pct,
          exceeded: summary.cumulativeBlock.year.exceeded,
        },
        {
          id: "m12",
          title: lbl("طيران 12 شهر", "12-Month Block"),
          usedStr: summary.cumulativeBlock.m12.usedStr,
          limitStr: summary.cumulativeBlock.m12.limitStr,
          remainingStr: summary.cumulativeBlock.m12.remainingStr,
          pct: summary.cumulativeBlock.m12.pct,
          exceeded: summary.cumulativeBlock.m12.exceeded,
        },
      ]
    : [];

  return (
    <div className="max-w-4xl mx-auto space-y-3">
      {/* Header Card */}
      <div
        className="p-3.5 sm:p-4 rounded-2xl border space-y-3 shadow-sm"
        style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold shadow-sm shrink-0"
              style={{ background: THEME.gradient }}
            >
              <Clock className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold truncate" style={{ color: THEME.text }}>
                  {activeCrewMember.fullName || lbl("طاقم معين", "Assigned Crew")}
                </h3>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-500">
                  {POS_SHORT_MAP[activeCrewMember.position] || activeCrewMember.position || activeCrewMember.role || "CREW"}
                </span>
                {activeCrewMember.empNo && (
                  <span className="text-[11px] font-mono tabular-nums" style={{ color: THEME.textMuted }}>
                    #{activeCrewMember.empNo}
                  </span>
                )}
              </div>
              <p className="text-[11px] truncate" style={{ color: THEME.textMuted }}>
                {lbl(
                  "حدود الخدمة وساعات الطيران المعتمدة للطاقم المعين (FTL Limitations)",
                  "Operating Crew Flight & Duty Time Limitations"
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!myCrewData?.id && assignedCrewList.length > 0 && (
              <select
                value={activeCrewMember.id}
                onChange={(e) => setSelectedCrewId(e.target.value)}
                className="min-h-[38px] px-2.5 py-1 rounded-xl border text-xs font-bold focus:outline-none"
                style={{
                  backgroundColor: THEME.surfaceSubtle,
                  borderColor: THEME.borderLight,
                  color: THEME.text,
                }}
              >
                {assignedCrewList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} {c.empNo ? `(${c.empNo})` : ""}
                  </option>
                ))}
              </select>
            )}

            <div
              className="flex items-center gap-1 p-1 rounded-xl border text-xs font-bold"
              style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
            >
              <button
                type="button"
                onClick={() => setSelectedDate(todayStr)}
                className={`px-2.5 py-1 rounded-lg transition ${
                  selectedDate === todayStr ? "bg-sky-600 text-white shadow-sm" : "opacity-75 hover:opacity-100"
                }`}
              >
                {lbl("اليوم", "Today")}
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(tomorrowStr)}
                className={`px-2.5 py-1 rounded-lg transition ${
                  selectedDate === tomorrowStr ? "bg-sky-600 text-white shadow-sm" : "opacity-75 hover:opacity-100"
                }`}
              >
                {lbl("غداً", "Tomorrow")}
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="bg-transparent text-xs font-mono font-bold focus:outline-none cursor-pointer px-1"
                style={{ color: THEME.text }}
              />
            </div>
          </div>
        </div>

        {!isAssignedOnFlights && (
          <div
            className="p-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2"
            style={{
              backgroundColor: THEME.surfaceSubtle,
              borderColor: THEME.borderLight,
              color: THEME.textMuted,
            }}
          >
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              {lbl(
                "لا توجد رحلات معينة لهذا الطاقم حالياً — جميع حدود الساعات متاحة بالكامل.",
                "No flights currently assigned to this crew member — full FTL margins available."
              )}
            </span>
          </div>
        )}

        {/* Overall Compliance Strip */}
        {summary && (
          <div
            className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs font-bold ${
              summary.isExceeded
                ? "bg-rose-500/15 border-rose-500/40 text-rose-500"
                : fdpRatio >= 85 || dutyRatio >= 85
                ? "bg-amber-500/15 border-amber-500/40 text-amber-500"
                : "bg-emerald-500/15 border-emerald-500/40 text-emerald-500"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {summary.isExceeded || fdpRatio >= 85 ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <ShieldCheck className="w-4 h-4 shrink-0" />
              )}
              <span className="truncate">
                {summary.isExceeded
                  ? lbl("تنبيه: تجاوز في حدود الخدمة أو الطيران", "ALERT: FTL Limitation Exceeded")
                  : fdpRatio >= 85
                  ? lbl("تنبيه: قريب من الحد الأقصى اليومي (>85%)", "WARNING: Near Daily FDP Limit (>85%)")
                  : lbl("ضمن الحدود النظامية المعتمدة (FTL Compliant)", "Compliant — Within FTL Limitations")}
              </span>
            </div>
            <span className="font-mono text-xs px-2 py-0.5 rounded bg-black/15 shrink-0 tabular-nums">
              {summary.sectorsCount} {lbl("قطاعات", "Sectors")}
            </span>
          </div>
        )}

        {/* Daily Limits */}
        {summary && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl border space-y-1.5" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
              <div className="text-[11px] font-bold flex items-center justify-between" style={{ color: THEME.textMuted }}>
                <span>{lbl("FDP اليومي", "Daily FDP")}</span>
                <span className={`font-mono text-[10.5px] font-bold ${fdpRemMin < 0 ? "text-rose-500" : "text-emerald-500"}`}>
                  {fdpRemMin < 0 ? `-${fmtDutyHM(Math.abs(fdpRemMin))}` : `${lbl("متبقي", "Rem")} ${fmtDutyHM(fdpRemMin)}`}
                </span>
              </div>
              <div className="text-base font-mono font-black tabular-nums" style={{ color: THEME.text }}>
                {summary.fdpStr} <span className="text-xs font-normal" style={{ color: THEME.textMuted }}>/ {summary.maxFdpStr}</span>
              </div>
              <div className="w-full bg-black/15 rounded-full h-1.5 overflow-hidden">
                <div
                  className={`h-full transition-all ${!summary.fdpOk ? "bg-rose-500" : fdpRatio >= 85 ? "bg-amber-500" : "bg-emerald-500"}`}
                  style={{ width: `${fdpRatio}%` }}
                />
              </div>
            </div>

            <div className="p-3 rounded-xl border space-y-1.5" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
              <div className="text-[11px] font-bold flex items-center justify-between" style={{ color: THEME.textMuted }}>
                <span>{lbl("الخدمة اليومية", "Daily Duty")}</span>
                <span className={`font-mono text-[10.5px] font-bold ${dutyRemMin < 0 ? "text-rose-500" : "text-emerald-500"}`}>
                  {dutyRemMin < 0 ? `-${fmtDutyHM(Math.abs(dutyRemMin))}` : `${lbl("متبقي", "Rem")} ${fmtDutyHM(dutyRemMin)}`}
                </span>
              </div>
              <div className="text-base font-mono font-black tabular-nums" style={{ color: THEME.text }}>
                {summary.dutyStr} <span className="text-xs font-normal" style={{ color: THEME.textMuted }}>/ {summary.maxDailyDutyHours}:00</span>
              </div>
              <div className="w-full bg-black/15 rounded-full h-1.5 overflow-hidden">
                <div
                  className={`h-full transition-all ${!summary.dailyDutyOk ? "bg-rose-500" : dutyRatio >= 85 ? "bg-amber-500" : "bg-sky-500"}`}
                  style={{ width: `${dutyRatio}%` }}
                />
              </div>
            </div>

            <div className="p-3 rounded-xl border space-y-1" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
              <div className="text-[11px] font-bold flex items-center justify-between" style={{ color: THEME.textMuted }}>
                <span>{lbl("طيران اليوم والقطاعات", "Daily Block & Sectors")}</span>
                <Plane className="w-3.5 h-3.5 text-sky-500" />
              </div>
              <div className="text-base font-mono font-black tabular-nums" style={{ color: THEME.text }}>
                {summary.totalBlockStr}
              </div>
              <div className="text-[11px] font-semibold" style={{ color: THEME.textMuted }}>
                {summary.sectorsCount} {lbl("قطاع مسجل في هذا التاريخ", "sector(s) on this date")}
              </div>
            </div>

            <div className="p-3 rounded-xl border space-y-1" style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}>
              <div className="text-[11px] font-bold flex items-center justify-between" style={{ color: THEME.textMuted }}>
                <span>{lbl("الراحة قبل / بعد", "Rest Before / After")}</span>
                <ShieldCheck className={`w-3.5 h-3.5 ${summary.restBeforeOk && summary.restAfterOk ? "text-emerald-500" : "text-rose-500"}`} />
              </div>
              <div className="text-xs font-mono font-bold tabular-nums space-y-0.5" style={{ color: THEME.text }}>
                <div>
                  {lbl("قبل:", "Pre:")} <span className={summary.restBeforeOk ? "text-emerald-500" : "text-rose-500"}>{summary.restBeforeStr}</span>{" "}
                  <span style={{ color: THEME.textMuted }}>({lbl("حد أدنى", "min")} {summary.minRestBeforeHours}h)</span>
                </div>
                <div>
                  {lbl("بعد:", "Post:")} <span className={summary.restAfterOk ? "text-emerald-500" : "text-rose-500"}>{summary.restAfterStr}</span>{" "}
                  <span style={{ color: THEME.textMuted }}>({lbl("أقرب إقلاع", "EOBT")} {summary.nextEobtStr})</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Cumulative Limitations Grid */}
      {summary && (
        <div
          className="p-3.5 sm:p-4 rounded-2xl border space-y-3 shadow-sm"
          style={{ backgroundColor: THEME.card, borderColor: THEME.borderLight }}
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs sm:text-sm font-bold flex items-center gap-2" style={{ color: THEME.text }}>
              <Timer className="w-4 h-4 text-sky-500" />
              <span>{lbl("الحدود التراكمية (Cumulative FTL Limitations)", "Cumulative FTL Limitations")}</span>
            </h4>
            <span className="text-[11px] font-bold font-mono tabular-nums" style={{ color: THEME.textMuted }}>
              {lbl("أيام الراحة (7أ):", "Days Off (7d):")} {summary.cumulativeDaysOff?.d7?.daysOffCount ?? 0} / {summary.cumulativeDaysOff?.d7?.minRequired ?? 1}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {limitItems.map((lim) => {
              const near = !lim.exceeded && lim.pct >= 85;
              return (
                <div
                  key={lim.id}
                  className="p-3 rounded-xl border space-y-1.5"
                  style={{ backgroundColor: THEME.surfaceSubtle, borderColor: THEME.borderLight }}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span style={{ color: THEME.text }}>{lim.title}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        lim.exceeded ? "text-rose-500" : near ? "text-amber-500" : "text-emerald-500"
                      }`}
                    >
                      {lim.pct}%
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
                    <span className="text-sm font-black" style={{ color: THEME.text }}>
                      {lim.usedStr}{" "}
                      <span className="text-[11px] font-normal" style={{ color: THEME.textMuted }}>
                        / {lim.limitStr}
                      </span>
                    </span>
                    <span
                      className={`text-[11px] font-bold ${
                        lim.exceeded ? "text-rose-500" : "text-emerald-500"
                      }`}
                    >
                      {lbl("متبقي", "Rem")}: {lim.remainingStr}
                    </span>
                  </div>
                  <div className="w-full bg-black/15 rounded-full h-1.5 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        lim.exceeded ? "bg-rose-500" : near ? "bg-amber-500" : "bg-emerald-500"
                      }`}
                      style={{ width: `${Math.min(100, lim.pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* ═══ PortalCard (Theme-Adaptive Aviation Aesthetic) ═══ */
function PortalCard({
  icon: Icon,
  threeDIcon,
  label,
  subLabel,
  onClick,
  badge,
  badgeColor = "emerald",
  THEME,
  darkMode = false,
}) {
  const badgeCls =
    badgeColor === "emerald"
      ? "bg-emerald-500 text-white shadow-emerald-500/30"
      : badgeColor === "rose"
      ? "bg-rose-500 text-white shadow-rose-500/30"
      : "bg-sky-500 text-white shadow-sky-500/30";

  return (
    <button
      type="button"
      onClick={onClick}
      className="relative w-full h-full min-h-[124px] sm:min-h-[140px] flex flex-col items-center justify-center p-3 sm:p-4 text-center cursor-pointer select-none group transition-all duration-200 active:scale-[0.97]"
    >
      {/* Top corner badge if present */}
      {badge != null && badge !== "" && badge !== 0 ? (
        <span
          className={`absolute top-2.5 end-2.5 ${badgeCls} text-[10px] font-bold font-mono tabular-nums rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center shadow-sm z-10`}
        >
          {badge}
        </span>
      ) : null}

      <div className="w-full flex flex-col items-center justify-center gap-2 z-10">
        {/* Clean unboxed icon adhering directly to active theme accent */}
        <div className="w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center transition-transform duration-200 group-hover:scale-110">
          {Icon ? (
            <Icon
              className="w-8 h-8 sm:w-9 sm:h-9 transition-colors duration-200"
              style={{ color: THEME?.accent || (darkMode ? "#38bdf8" : "#0284c7") }}
              strokeWidth={1.75}
            />
          ) : threeDIcon ? (
            <ThreeDIcon
              name={threeDIcon}
              size={48}
              theme={THEME}
              darkMode={darkMode}
              interactive={false}
            />
          ) : null}
        </div>

        {/* Clean Stacked Title & Sublabel */}
        <div className="w-full space-y-0.5 px-1">
          <div
            className="text-xs sm:text-sm font-bold text-center leading-snug tracking-tight truncate"
            style={{ color: THEME?.text || (darkMode ? "#f8fafc" : "#0f172a") }}
          >
            {label}
          </div>
          {subLabel && (
            <div
              className="text-[10.5px] font-medium text-center line-clamp-1 opacity-75"
              style={{ color: THEME?.textMuted || (darkMode ? "#94a3b8" : "#64748b") }}
            >
              {subLabel}
            </div>
          )}
        </div>
      </div>
    </button>
  );
}
export default CrewPortal;
