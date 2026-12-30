/* ═══════════════════════════════════════════════════════════
 * AEROOPS — Main Application v13.1
 * LiveClock + UserProfile + CAMO/Permits/Catering + SideNav + PWA
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Plane,
  LogOut,
  Moon,
  Sun,
  Menu,
  X,
  ChevronDown,
  MoreHorizontal,
  BookOpen,
  PhoneCall,
  User,
  ShieldCheck,
  FileSignature,
  UtensilsCrossed,
  LayoutDashboard,
  Calendar,
  Clock,
  BarChart3,
  CalendarDays,
  Zap,
  GraduationCap,
  Navigation,
  Settings,
  Users,
  ClipboardList,
  Gauge,
  FolderLock,
  Layers,
  Folder,
  Briefcase,
  Boxes,
  Grid,
  Compass,
  Sliders,
  Globe,
  Package,
  Wrench,
  Bookmark,
  Star,
  Activity,
  FileText,
  List,
  Bell,
  Crown,
  Smartphone,
  Sparkles,
  Scale,
  Palette,
  Check,
  QrCode,
  ClipboardCheck,
  Mail,
  Flag,
} from "lucide-react";

export const MENU_ICONS: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  Layers,
  Folder,
  Briefcase,
  Boxes,
  Grid,
  Compass,
  Sliders,
  Globe,
  Package,
  Wrench,
  Bookmark,
  Star,
  Activity,
  FileText,
  List,
  Plane,
  Settings,
  Users,
  MoreHorizontal,
  ShieldCheck,
  BookOpen,
  Navigation,
  Clock,
  Calendar,
  BarChart3,
  Crown,
  Sparkles,
  Scale,
};

export function getMenuIcon(name?: string) {
  if (name && MENU_ICONS[name]) return MENU_ICONS[name];
  return Layers;
}


/* ═══════ API ═══════ */
import {
  usersAPI,
  crewAPI,
  fleetAPI,
  flightsAPI,
  settingsAPI,
  rolesAPI,
  auditAPI,
  rosterAPI,
  standbyAPI,
  leaveAPI,
  trainingAPI,
  loginHistoryAPI,
  camoAPI,
  melAPI,
  notificationsAPI,
  messagesAPI,
  getUnreadMessagesCount,
  canUserSeeMessage,
  getMessageUserKey,
  incidentReportsAPI,
  getNewIncidentReportsCount,
  namedDashboardsAPI,
  qualityAuditsAPI,
  salesAPI,
  topManagementAPI,
  permitTemplatesAPI,
  cateringTemplatesAPI,
  readSheetCache,
  writeSheetCache,
  hasPendingSheetMutations,
  invalidateClientSheetCache,
  toDisplayImageUrl,
} from "./api";

/* ═══════ Config ═══════ */
import {
  setGlobalRoles,
  setGlobalNamedDashboards,
  syncRolesList,
  can as checkPerm,
  getUserAccessMode,
  USER_ACCESS_MODES,
  ROLE_TEMPLATES,
} from "./config/permissions";
import { runAutoUpdateSync } from "./utils/autoUpdateSync";
import { GLOBAL_THEMES, getGlobalTheme, DEFAULT_GLOBAL_THEME } from "./config/constants";

/* ═══════ Contexts ═══════ */
import { LangProvider, useT } from "./contexts/LangContext";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { biText, normalizeLangMode } from "./utils/langMode";
import { db, auth, useFirebase } from "./contexts/FirebaseProvider";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import {
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
} from "./utils/firebaseUtils";

/* ═══════ Hooks ═══════ */
import { useLocalStorage } from "./hooks/useLocalStorage";

/* ═══════ Utils ═══════ */
import { logSafe, logLoginSafe } from "./utils/audit";
import { unlockAudio } from "./utils/sounds";
import { buildUnifiedFleetAndCamo, syncAllFleetAndCamo, normalizeReg, parseDocsList } from "./utils/fleetCamoSync";
import { showToast } from "./utils/dialog";
import {
  hydrateNotificationSettingsFromSheet,
  requestBrowserNotificationPermission,
  triggerLockscreenNotification,
  setActiveNotificationUser,
} from "./utils/notifications";
import { hydrateEmailAccountsFromSheet } from "./utils/emailAccounts";
import { getWhatsAppSettings } from "./utils/whatsapp";
import {
  getHeaderToolsConfig,
  applyHeaderToolsFromRemote,
  hydrateHeaderToolsFromSheet,
} from "./utils/headerToolsConfig";
import { hydrateFlightSettingsFromSheet } from "./utils/flightSettings";
import {
  hydrateLeaseTemplatesFromSheet,
  hydrateLeasedFlightsFromSheet,
} from "./utils/leasedFlightsService";
import {
  hydrateCustomAirportsFromSheet,
  hydrateAirportNotamsFromSheet,
} from "./utils/airportDatabase";
import { applyScheduleDesign } from "./utils/scheduleDesigns";
import {
  applyFlightContextMenuFromRemote,
  hydrateFlightContextMenuFromSheet,
} from "./utils/flightContextMenuConfig";
import {
  setJourneyLogFormEnabledInSettings,
  setPermitRqstFormEnabledInSettings,
  fetchOperationalForms,
  hydrateSpareAircraftFromSheet,
  setCachedPermitTemplatesSync,
} from "./utils/operationalFormsService";
import { hydrateLoadsheetFromSheet } from "./utils/loadsheetService";
import {
  hydrateFlightPlanDocsFromSheet,
  hydrateFlightPlanAircraftProfilesFromSheet,
  hydrateFlightPlanActualsFromSheet,
  hydrateFlightPlanRoutesFromSheet,
  hydrateCompanyRoutesFromSheet,
} from "./utils/flightPlanService";
import { fetchHandlingCompanies } from "./utils/handlingRegistry";
import {
  isNavigatorOnline,
  setupOfflineSyncListeners,
  warmOfflineAppShellCache,
  precacheFlightDocumentsOffline,
  triggerBackgroundSync,
  OFFLINE_SYNC_DONE_EVENT,
  flushOfflineOutbox,
} from "./utils/offlineSyncService";
import { syncDepartmentsCache } from "./utils/departments";
import { syncUnitsCache } from "./utils/units";

/* ═══════ UI Components ═══════ */
import { LiveClock } from "./components/ui/LiveClock";
import { DialogHost } from "./components/ui/DialogHost";
import { PWAInstallButton } from "./components/ui/PWAInstallButton";
import { OfflineIndicator } from "./components/ui/OfflineIndicator";
import { AlertsPanel } from "./components/AlertsPanel";
import { Login } from "./components/Login";
import { AppLoadingScreen } from "./components/AppLoadingScreen";
import { GenDecModal } from "./components/GenDecModal";
import { SoundNotifications } from "./components/SoundNotifications";
import { PhoneDirectoryModal } from "./components/PhoneDirectoryModal";
import { UserProfileModal } from "./components/UserProfileModal";
import { AirportDirectoryModal } from "./components/AirportDirectoryModal";
import { QrLoginScannerModal } from "./components/QrLoginScannerModal";
import { AiSystemArchitectTab } from "./components/AiSystemArchitectTab";
import { MessagesCenter as MessagesCenterRaw } from "./components/MessagesCenter";
const MessagesCenter = MessagesCenterRaw as React.ComponentType<any>;
import { ReportsCenter as ReportsCenterRaw } from "./components/ReportsCenter";
const ReportsCenter = ReportsCenterRaw as React.ComponentType<any>;

/* ═══════ Modules ═══════ */
import { Dashboard as DashboardRaw } from "./modules/Dashboard";
import { ScheduleBoard as ScheduleBoardRaw } from "./modules/ScheduleBoard";
import { FTLModule as FTLModuleRaw } from "./modules/FTLModule";
import { ReportsModule as ReportsModuleRaw } from "./modules/ReportsModule";
import { Crew as CrewRaw } from "./modules/Crew";
import { Fleet as FleetRaw } from "./modules/Fleet";
import { SettingsModule as SettingsModuleRaw } from "./modules/SettingsModule";
import { RosterModule as RosterModuleRaw } from "./modules/RosterModule";
import { StandbyModule as StandbyModuleRaw } from "./modules/StandbyModule";
import { LeaveModule as LeaveModuleRaw } from "./modules/LeaveModule";
import { TrainingModule as TrainingModuleRaw } from "./modules/TrainingModule";
import { FlightFollowingModule as FlightFollowingModuleRaw } from "./modules/FlightFollowingModule";
import { ChartsModule as ChartsModuleRaw } from "./modules/ChartsModule";
import { ManualsModule as ManualsModuleRaw } from "./modules/ManualsModule";
import { CAMOModule as CAMOModuleRaw } from "./modules/CAMOModule";
import { PermitsLibrary as PermitsLibraryRaw } from "./modules/PermitsModule";
import { CateringModule as CateringModuleRaw } from "./modules/CateringModule";
import { QualityDashboardModule as QualityDashboardModuleRaw } from "./modules/QualityDashboardModule";
import { CrewPortal as CrewPortalRaw } from "./modules/CrewPortal";
import { DocumentsModule as DocumentsModuleRaw } from "./modules/DocumentsModule";
import { SalesModule as SalesModuleRaw } from "./modules/SalesModule";
import { TopManagementModule as TopManagementModuleRaw } from "./modules/TopManagementModule";
import { LoadsheetModule as LoadsheetModuleRaw } from "./modules/LoadsheetModule";
import { JourneyLogModule as JourneyLogModuleRaw } from "./modules/JourneyLogModule";
import { GroundServicesPortalView as GroundServicesPortalViewRaw } from "./components/GroundServicesPortalView";
import { CrewTableIcon } from "./crewIcons";

const Dashboard = DashboardRaw as React.ComponentType<any>;
const ScheduleBoard = ScheduleBoardRaw as React.ComponentType<any>;
const FTLModule = FTLModuleRaw as React.ComponentType<any>;
const ReportsModule = ReportsModuleRaw as React.ComponentType<any>;
const Crew = CrewRaw as React.ComponentType<any>;
const Fleet = FleetRaw as React.ComponentType<any>;
const SettingsModule = SettingsModuleRaw as React.ComponentType<any>;
const RosterModule = RosterModuleRaw as React.ComponentType<any>;
const StandbyModule = StandbyModuleRaw as React.ComponentType<any>;
const LeaveModule = LeaveModuleRaw as React.ComponentType<any>;
const TrainingModule = TrainingModuleRaw as React.ComponentType<any>;
const FlightFollowingModule = FlightFollowingModuleRaw as React.ComponentType<any>;
const ChartsModule = ChartsModuleRaw as React.ComponentType<any>;
const ManualsModule = ManualsModuleRaw as React.ComponentType<any>;
const CAMOModule = CAMOModuleRaw as React.ComponentType<any>;
const PermitsLibrary = PermitsLibraryRaw as React.ComponentType<any>;
const CateringModule = CateringModuleRaw as React.ComponentType<any>;
const QualityDashboardModule = QualityDashboardModuleRaw as React.ComponentType<any>;
const CrewPortal = CrewPortalRaw as React.ComponentType<any>;
const DocumentsModule = DocumentsModuleRaw as React.ComponentType<any>;
const SalesModule = SalesModuleRaw as React.ComponentType<any>;
const TopManagementModule = TopManagementModuleRaw as React.ComponentType<any>;
const LoadsheetModule = LoadsheetModuleRaw as React.ComponentType<any>;
const JourneyLogModule = JourneyLogModuleRaw as React.ComponentType<any>;
const GroundServicesPortalView = GroundServicesPortalViewRaw as React.ComponentType<any>;

const REPORTS_SUBTABS = [
  {
    id: "crewHours",
    icon: BarChart3,
    label_en: "Crew Hours",
    label_ar: "ساعات الطاقم",
  },
  {
    id: "fullReport",
    icon: Users,
    label_en: "Full Report",
    label_ar: "تقرير شامل",
  },
  {
    id: "completedFlights",
    icon: Plane,
    label_en: "Completed Flights",
    label_ar: "الرحلات المنفذة",
  },
  {
    id: "dutyTime",
    icon: Clock,
    label_en: "Duty Time",
    label_ar: "ساعات الخدمة",
  },
  {
    id: "systemReports",
    icon: Layers,
    label_en: "System & Dept Reports",
    label_ar: "تقارير المنظومة والأقسام",
  },
];

const ALL_TABS_CONFIG = [
  {
    id: "dashboard",
    icon: LayoutDashboard,
    label_en: "Dashboard",
    label_ar: "الرئيسية",
    perm: ["dashboard.view", "schedule.view"],
    position: "primary",
  },
  {
    id: "schedule",
    icon: Calendar,
    label_en: "Schedule",
    label_ar: "الجدول",
    perm: "schedule.view",
    position: "primary",
  },
  {
    id: "journeyLog",
    icon: ClipboardCheck,
    label_en: "Journey Log",
    label_ar: "جورني لوق",
    perm: ["portal.journey_log", "schedule.jl_edit", "schedule.edit", "schedule.view"],
    position: "primary",
  },
  {
    id: "ftl",
    icon: Clock,
    label_en: "FTL",
    label_ar: "ساعات الطيران",
    perm: "ftl.view",
    position: "primary",
  },
  {
    id: "sales",
    icon: Briefcase,
    label_en: "Sales & Charter",
    label_ar: "المبيعات والرحلات العارضة",
    perm: "sales.view",
    position: "primary",
  },
  {
    id: "topManagement",
    icon: Crown,
    label_en: "Top Management",
    label_ar: "الإدارة العليا",
    perm: "top_management.view",
    position: "primary",
  },
  {
    id: "reports",
    icon: BarChart3,
    label_en: "Reports",
    label_ar: "التقارير",
    perm: ["reports.view", "charts.view"],
    position: "primary",
  },
  {
    id: "documents",
    icon: FolderLock,
    label_en: "Documents Hub",
    label_ar: "مركز المستندات والامتثال",
    perm: "documents.view",
    position: "primary",
  },
  {
    id: "quality",
    icon: ShieldCheck,
    label_en: "Quality & Compliance",
    label_ar: "الجودة والامتثال",
    perm: "quality.view",
    position: "more",
  },
  {
    id: "incidentReports",
    icon: Flag,
    label_en: "Reports",
    label_ar: "التبليغات",
    perm: "portal.reports",
    position: "primary",
  },
  {
    id: "roster",
    icon: CalendarDays,
    label_en: "Roster & Planning",
    label_ar: "الجداول والمناوبات والراحات",
    perm: "roster.view",
    position: "more",
  },
  {
    id: "training",
    icon: GraduationCap,
    label_en: "Training",
    label_ar: "التدريب",
    perm: "training.view",
    position: "more",
  },
  {
    id: "tracking",
    icon: Navigation,
    label_en: "Following",
    label_ar: "متابعة الرحلات",
    perm: "tracking.view",
    position: "more",
  },
  {
    id: "fleet",
    icon: Plane,
    label_en: "Fleet",
    label_ar: "الأسطول",
    perm: "fleet.view",
    position: "more",
  },
  {
    id: "crew",
    icon: CrewTableIcon,
    label_en: "Crew",
    label_ar: "الطاقم",
    perm: "crew.view",
    position: "more",
  },
  {
    id: "camo",
    icon: ShieldCheck,
    label_en: "CAMO",
    label_ar: "إدارة الصلاحية",
    perm: "camo.view",
    position: "more",
  },
  {
    id: "permits",
    icon: BookOpen,
    label_en: "Permit Library",
    label_ar: "مكتبة التصاريح",
    perm: ["permits.view"],
    position: "more",
  },
  {
    id: "catering",
    icon: UtensilsCrossed,
    label_en: "Catering",
    label_ar: "التموين",
    perm: "catering.view",
    position: "more",
  },
  {
    id: "groundServices",
    icon: Wrench,
    label_en: "Flight Services",
    label_ar: "خدمات الطيران",
    perm: [
      "portal.ground_services",
      "portal.ground_services_manage",
      "portal.ground_services_manager",
      "reports.view_all",
      "schedule.edit",
      "schedule.view",
    ],
    position: "more",
  },
  {
    id: "loadsheet",
    icon: Scale,
    label_en: "Flight Plan & Loadsheet",
    label_ar: "فلايت بلان واللودشيت",
    perm: "loadsheet.view",
    position: "primary",
  },
  {
    id: "manuals",
    icon: BookOpen,
    label_en: "Manuals",
    label_ar: "الأدلة والمراجع",
    perm: ["manuals.view", "schedule.view"],
    position: "more",
  },
  {
    id: "ai-architect",
    icon: Sparkles,
    label_en: "AI Assistant",
    label_ar: "الذكاء الاصطناعي",
    perm: "ai.view",
    position: "primary",
  },
  {
    id: "settings",
    icon: Settings,
    label_en: "Settings",
    label_ar: "الإعدادات",
    perm: "settings.view",
    position: "more",
  },
];

function logoToDisplayUrl(url?: string | null): string | null {
  return toDisplayImageUrl(url);
}

function AppInner({
  lang,
  setLang,
}: {
  lang: string;
  setLang: (val: string) => void;
}) {
  const t = useT() as any;
  const langMode = normalizeLangMode(lang);
  const effectiveLang = langMode === "en" ? "en" : "ar";
  const lbl = (ar: string, en: string) => biText(langMode, ar, en);
  const { user, setUser, logout: authLogout } = useAuth() as any;
  const { firebaseUser, authReady, signOutFirebase } = useFirebase() as any;

  const langModeRef = useRef(langMode);
  const lastManualLangChangeRef = useRef(0);
  useEffect(() => {
    langModeRef.current = langMode;
  }, [langMode]);

  useEffect(() => {
    setActiveNotificationUser(user);
  }, [user]);

  const [tab, setTab] = useLocalStorage("aeroops.tab", "dashboard");
  const [darkMode, setDarkMode] = useLocalStorage("aeroops.darkMode", false);

  const [users, setUsers] = useState<any[]>(() => readSheetCache("Users", []));
  const [crew, setCrew] = useState<any[]>(() => readSheetCache("Crew", []));
  const [fleet, setFleet] = useState<any[]>(() => readSheetCache("Fleet", []));
  const [camoList, setCamoList] = useState<any[]>(() =>
    readSheetCache("CAMO", [])
  );
  const [melList, setMelList] = useState<any[]>(() =>
    readSheetCache("MEL", [])
  );
  const [flights, setFlights] = useState<any[]>(() =>
    readSheetCache("Flights", [])
  );
  const [roles, setRoles] = useState<any[]>(() => {
    const cachedRoles = readSheetCache("Roles", []);
    if (Array.isArray(cachedRoles) && cachedRoles.length > 0) {
      setGlobalRoles(cachedRoles);
    }
    const cachedNamedDash = readSheetCache("NamedDashboards", []);
    if (Array.isArray(cachedNamedDash) && cachedNamedDash.length > 0) {
      setGlobalNamedDashboards(cachedNamedDash);
    }
    return cachedRoles;
  });
  const [roster, setRoster] = useState<any[]>(() =>
    readSheetCache("Roster", [])
  );
  const [standby, setStandby] = useState<any[]>(() =>
    readSheetCache("Standby", [])
  );
  const [leave, setLeave] = useState<any[]>(() => readSheetCache("Leave", []));
  const [training, setTraining] = useState<any[]>(() =>
    readSheetCache("Training", [])
  );
  const [auditLogs, setAuditLogs] = useState<any[]>(() =>
    readSheetCache("AuditLog", [])
  );
  const [loginHistory, setLoginHistory] = useState<any[]>(() =>
    readSheetCache("LoginHistory", [])
  );

  const { unifiedFleet, unifiedCamo } = useMemo(
    () => buildUnifiedFleetAndCamo(fleet, camoList),
    [fleet, camoList]
  );

  const [settings, setSettings] = useState<any>(() => {
    let cached: any = readSheetCache("Settings", null);
    if (!cached && typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem("aeroops.settingsCache");
        if (raw) cached = JSON.parse(raw);
      } catch {}
    }
    const initialTf = cached?.timeFormat === "12" ? "12" : "24";
    if (typeof window !== "undefined") {
      (window as any).__AEROOPS_TIME_FORMAT = initialTf;
      try {
        window.localStorage.setItem("aeroops.timeFormat", initialTf);
      } catch {}
    }
    return {
      id: cached?.id || null,
      companyName: cached?.companyName || "Flight Operations",
      companyNameAr: cached?.companyNameAr || "إدارة العمليات الجوية",
      operatorCode: (cached?.operatorCode || "EACS").toUpperCase(),
      country: cached?.country || "",
      timeFormat: initialTf,
      navLayout: cached?.navLayout || "top",
      tabPreferences: cached?.tabPreferences || null,
      customMenus:
        cached?.customMenus ||
        cached?.tabPreferences?.__customMenus ||
        (() => {
          try {
            const raw = localStorage.getItem("aeroops.customMenus");
            return raw ? JSON.parse(raw) : [];
          } catch {
            return [];
          }
        })(),
      logo: cached?.logo || null,
      stamp: cached?.stamp || null,
      timeMode: cached?.timeMode || "utc",
      globalTheme: cached?.globalTheme || DEFAULT_GLOBAL_THEME,
      portalTheme: cached?.portalTheme || DEFAULT_GLOBAL_THEME,
      ...(cached || {}),
    };
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>("");
  const [syncStatus, setSyncStatus] = useState("idle");
  const [genDec, setGenDec] = useState<any>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const moreOpen = openMenuId === "more";
  const moreRef = useRef<HTMLDivElement>(null);
  const toggleMenu = (menuId: string) => {
    setOpenMenuId((prev) => (prev === menuId ? null : menuId));
  };
  const [reportsOpen, setReportsOpen] = useState(false);
  const reportsRef = useRef<HTMLDivElement>(null);
  const [viewingProfile, setViewingProfile] = useState<any>(null);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [airportDirectoryOpen, setAirportDirectoryOpen] = useState(false);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [headerToolsMenuOpen, setHeaderToolsMenuOpen] = useState(false);
  const [alertsMenuOpen, setAlertsMenuOpen] = useState(false);
  const [messagesModalOpen, setMessagesModalOpen] = useState(false);
  const [reportsModalOpen, setReportsModalOpen] = useState(false);
  const [sysMessages, setSysMessages] = useState<any[]>(() => messagesAPI.getCached());
  const [sysIncidentReports, setSysIncidentReports] = useState<any[]>(() => incidentReportsAPI.getCached());
  const [themePopoverOpen, setThemePopoverOpen] = useState(false);
  const headerToolsRef = useRef<HTMLDivElement>(null);
  const themePopoverRef = useRef<HTMLDivElement>(null);

  const [headerToolsLayout, setHeaderToolsLayout] = useState<string>(() => {
    if (typeof window === "undefined") return "direct";
    return localStorage.getItem("aeroops.headerToolsLayout") || "direct";
  });

  const [headerToolsItems, setHeaderToolsItems] = useState(() => getHeaderToolsConfig());

  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const msgHydratedRef = useRef(false);

  useEffect(() => {
    const uKey = getMessageUserKey(user);
    const uEmail = String(user?.email || "").trim().toLowerCase();
    const isMsgAdmin =
      Boolean(user) && (checkPerm(user, "portal.messages_admin") || checkPerm(user, "*"));

    const syncMessages = async (force = false) => {
      try {
        const list = await messagesAPI.list({ force });
        if (!Array.isArray(list)) return;
        setSysMessages(list);
        if (!uKey || settings?.messagesEnabled === false) return;

        const toDeliver: string[] = [];
        const unreadIncoming: any[] = [];

        const uKeys = new Set(
          [uKey, user?.id, user?.email, user?.username, (user as any)?.crewId]
            .map((x) => String(x || "").trim().toLowerCase())
            .filter(Boolean)
        );
        for (const m of list) {
          if (!m || !m.id) continue;
          const senderKeys = [m.senderId, m.senderEmail, m.senderUsername]
            .map((x) => String(x || "").trim().toLowerCase())
            .filter(Boolean);
          const isMine = senderKeys.some((k) => uKeys.has(k));
          if (isMine) continue;
          if (!canUserSeeMessage(m, user, isMsgAdmin)) continue;
          const deletedBy: string[] = Array.isArray(m.deletedBy)
            ? m.deletedBy.map((x: any) => String(x || "").trim().toLowerCase())
            : [];
          if (deletedBy.some((d: string) => uKeys.has(d))) continue;

          const deliveredBy = Array.isArray(m.deliveredBy) ? m.deliveredBy : [];
          if (!deliveredBy.includes(uKey)) toDeliver.push(String(m.id));

          const readBy = Array.isArray(m.readBy) ? m.readBy : [];
          if (!readBy.includes(uKey)) {
            unreadIncoming.push(m);
          }
        }

        if (toDeliver.length > 0) {
          messagesAPI.markDeliveredBulk(toDeliver, uKey);
        }

        if (!msgHydratedRef.current) {
          msgHydratedRef.current = true;
          unreadIncoming.forEach((m) => seenMsgIdsRef.current.add(String(m.id)));
          return;
        }

        const fresh = unreadIncoming.filter((m) => !seenMsgIdsRef.current.has(String(m.id)));
        fresh.forEach((m) => seenMsgIdsRef.current.add(String(m.id)));

        if (fresh.length > 0) {
          const newest = fresh[0];
          const titleText = lbl("رسالة جديدة", "New Message");
          const bodyText = `${newest.senderName || ""}: ${newest.subject || newest.body || ""}`.slice(0, 120);
          showToast(`✉️ ${titleText} — ${bodyText}`, "info");
          if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
            triggerLockscreenNotification({
              title: titleText,
              body: bodyText,
              category: "message",
            }).catch(() => {});
          }
        }
      } catch {}
    };

    syncMessages(false);
    const interval = setInterval(() => syncMessages(true), 25000);
    const onFocus = () => syncMessages(true);
    const onMsgUpdated = () => setSysMessages(messagesAPI.getCached());
    window.addEventListener("focus", onFocus);
    window.addEventListener("aeroops:messagesUpdated", onMsgUpdated);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("aeroops:messagesUpdated", onMsgUpdated);
    };
  }, [user, settings?.messagesEnabled]);

  useEffect(() => {
    const isOfficer =
      Boolean(user) && (checkPerm(user, "portal.reports_admin") || checkPerm(user, "*"));
    if (!isOfficer) return;
    incidentReportsAPI.list().then((list) => {
      if (Array.isArray(list)) setSysIncidentReports(list);
    }).catch(() => {});
    const onRptUpdated = () => setSysIncidentReports(incidentReportsAPI.getCached());
    window.addEventListener("aeroops:incidentReportsUpdated", onRptUpdated);
    return () => window.removeEventListener("aeroops:incidentReportsUpdated", onRptUpdated);
  }, [user]);

  useEffect(() => {
    const handler = () => {
      const savedLayout = localStorage.getItem("aeroops.headerToolsLayout");
      if (savedLayout) setHeaderToolsLayout(savedLayout);
      setHeaderToolsItems(getHeaderToolsConfig());
    };
    window.addEventListener("aeroops:headerToolsLayoutChanged", handler);
    window.addEventListener("aeroops:headerToolsConfigChanged", handler);
    return () => {
      window.removeEventListener("aeroops:headerToolsLayoutChanged", handler);
      window.removeEventListener("aeroops:headerToolsConfigChanged", handler);
    };
  }, []);

  useEffect(() => {
    if (settings?.headerToolsLayout) {
      setHeaderToolsLayout(settings.headerToolsLayout);
    }
  }, [settings?.headerToolsLayout]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (headerToolsRef.current && !headerToolsRef.current.contains(e.target as Node)) {
        setHeaderToolsMenuOpen(false);
      }
      if (themePopoverRef.current && !themePopoverRef.current.contains(e.target as Node)) {
        setThemePopoverOpen(false);
      }
    };
    if (headerToolsMenuOpen || themePopoverOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [headerToolsMenuOpen, themePopoverOpen]);

  const [navLayout, setNavLayout] = useState(() => {
    if (typeof window === "undefined") return "top";
    return localStorage.getItem("aeroops.navLayout") || "top";
  });

  const [isMobileDevice, setIsMobileDevice] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const w = window.innerWidth || document.documentElement?.clientWidth || 1024;
    const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
    const isMobileUA = /Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    return w <= 767 || (isMobileUA && w < 1024);
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const updateMobile = () => {
      const w = window.innerWidth || document.documentElement?.clientWidth || 1024;
      const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
      const isMobileUA = /Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
      setIsMobileDevice(w <= 767 || (isMobileUA && w < 1024));
    };
    window.addEventListener("resize", updateMobile);
    window.addEventListener("orientationchange", updateMobile);
    return () => {
      window.removeEventListener("resize", updateMobile);
      window.removeEventListener("orientationchange", updateMobile);
    };
  }, []);

  const [portalViewOverride, setPortalViewOverride] = useState<"portal" | "standard" | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const saved = window.sessionStorage.getItem("aeroops.portalViewOverride");
      return saved === "portal" || saved === "standard" ? saved : null;
    } catch {
      return null;
    }
  });

  const switchInterfaceMode = (mode: "portal" | "standard" | null) => {
    setPortalViewOverride(mode);
    if (typeof window !== "undefined") {
      try {
        if (mode) window.sessionStorage.setItem("aeroops.portalViewOverride", mode);
        else window.sessionStorage.removeItem("aeroops.portalViewOverride");
      } catch {}
    }
    setDrawerOpen(false);
    setOpenMenuId(null);
  };

  const [notifPerm, setNotifPerm] = useState<string>(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      return Notification.permission;
    }
    return "default";
  });

  const handleToggleOrTestPush = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      showToast(
        lbl("المتصفح الحالي لا يدعم إشعارات النظام", "Browser does not support system push notifications"),
        "warning"
      );
      return;
    }
    if (Notification.permission !== "granted") {
      const res = await requestBrowserNotificationPermission();
      setNotifPerm(res || "default");
      if (res === "granted") {
        showToast(
          lbl("تم تفعيل إشعارات شاشة القفل بنجاح", "Lock screen push notifications enabled successfully"),
          "success"
        );
      } else {
        showToast(
          lbl("يرجى السماح بالإشعارات من إعدادات المتصفح", "Notification permission was denied or dismissed"),
          "warning"
        );
      }
    } else {
      await triggerLockscreenNotification({
        title: lbl("تنبيه عمليات AeroOps", "AeroOps Operational Alert"),
        body: lbl(
          "تنبيه تشغيلي فوري — الإشعارات نشطة وتعمل على شاشة الهاتف حتى أثناء قفل الشاشة",
          "Live operational alert — lock screen notifications verified"
        ),
        category: "flight",
      });
      showToast(
        lbl("تم إرسال إشعار تجريبي لشاشة القفل", "Test notification sent to lock screen"),
        "info"
      );
    }
  };

  const handleChangeSystemLangMode = async (nextModeRaw: string) => {
    const nextMode = normalizeLangMode(nextModeRaw);
    lastManualLangChangeRef.current = Date.now();
    langModeRef.current = nextMode;
    setLang(nextMode);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("aeroops.lang", JSON.stringify(nextMode));
        window.localStorage.setItem("aeroops.groundServices.lang", nextMode);
        window.localStorage.setItem("aeroops_gs_lang", nextMode);
      } catch {}
      document.documentElement.dir = nextMode === "en" ? "ltr" : "rtl";
      document.documentElement.lang = nextMode === "en" ? "en" : "ar";
      document.documentElement.dataset.langMode = nextMode;
      (window as any).__AEROOPS_LANG_MODE = nextMode;
      window.dispatchEvent(
        new CustomEvent("aeroops:langModeChanged", { detail: nextMode })
      );
    }
    setSettings((prev: any) => {
      const updated = { ...(prev || {}), languageMode: nextMode };
      try {
        window.localStorage.setItem("aeroops.settingsCache", JSON.stringify(updated));
      } catch {}
      return updated;
    });
    try {
      await settingsAPI.save({ languageMode: nextMode });
      lastManualLangChangeRef.current = Date.now();
    } catch {}
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const nextTf = settings?.timeFormat === "12" ? "12" : "24";
      (window as any).__AEROOPS_TIME_FORMAT = nextTf;
    }
  }, [settings?.timeFormat]);

  useEffect(() => {
    const onTimeFormatChanged = (e: Event) => {
      const detailTf = (e as CustomEvent)?.detail;
      const nextTf =
        detailTf === "12" ||
        (typeof window !== "undefined" &&
          window.localStorage.getItem("aeroops.timeFormat") === "12")
          ? "12"
          : "24";
      (window as any).__AEROOPS_TIME_FORMAT = nextTf;
      setSettings((prev: any) =>
        prev?.timeFormat === nextTf ? prev : { ...prev, timeFormat: nextTf }
      );
    };
    const onTimeModeChanged = (e: Event) => {
      const detailTm = (e as CustomEvent)?.detail;
      const nextTm =
        detailTm === "LOCAL" ||
        (typeof window !== "undefined" &&
          window.localStorage.getItem("aeroops.timeMode") === "LOCAL")
          ? "LOCAL"
          : "UTC";
      (window as any).__AEROOPS_TIME_MODE = nextTm;
      setSettings((prev: any) =>
        prev?.timeMode === nextTm ? prev : { ...prev, timeMode: nextTm }
      );
    };
    window.addEventListener("aeroops:timeFormatChanged", onTimeFormatChanged);
    window.addEventListener("aeroops:timeModeChanged", onTimeModeChanged);
    return () => {
      window.removeEventListener(
        "aeroops:timeFormatChanged",
        onTimeFormatChanged
      );
      window.removeEventListener("aeroops:timeModeChanged", onTimeModeChanged);
    };
  }, []);

  useEffect(() => {
    const handler = () => {
      const saved = localStorage.getItem("aeroops.navLayout") || "top";
      setNavLayout(saved);
      try {
        const rawTp = localStorage.getItem("aeroops.tabPreferences");
        const rawCm = localStorage.getItem("aeroops.customMenus");
        const rawTo = localStorage.getItem("aeroops.tabOrder");
        const rawMm = localStorage.getItem("aeroops.moreMenu");
        const rawNo = localStorage.getItem("aeroops.navItemsOrder");
        const rawDo = localStorage.getItem("aeroops.defaultOccTab");
        const rawCc = localStorage.getItem("aeroops.crewContactCard");
        const rawAc = localStorage.getItem("aeroops.airportCard");
        const nextTp = rawTp ? JSON.parse(rawTp) : null;
        const nextCm = rawCm ? JSON.parse(rawCm) : null;
        const nextTo = rawTo ? JSON.parse(rawTo) : null;
        const nextMm = rawMm ? JSON.parse(rawMm) : null;
        const nextNo = rawNo ? JSON.parse(rawNo) : null;
        const nextCc = rawCc ? JSON.parse(rawCc) : null;
        const nextAc = rawAc ? JSON.parse(rawAc) : null;
        setSettings((prev: any) => ({
          ...prev,
          tabPreferences: nextTp ?? prev?.tabPreferences,
          customMenus: nextCm ?? prev?.customMenus,
          tabOrder: nextTo ?? prev?.tabOrder,
          moreMenuConfig: nextMm ?? prev?.moreMenuConfig,
          navItemsOrder: nextNo ?? prev?.navItemsOrder,
          defaultOccTab: rawDo || prev?.defaultOccTab,
          crewContactCard: nextCc ?? prev?.crewContactCard,
          airportCard: nextAc ?? prev?.airportCard,
        }));
      } catch {}
    };
    window.addEventListener("aeroops:prefsChanged", handler);
    return () => window.removeEventListener("aeroops:prefsChanged", handler);
  }, []);

  useEffect(() => {
    if (settings?.navLayout && settings.navLayout !== navLayout) {
      setNavLayout(settings.navLayout);
      localStorage.setItem("aeroops.navLayout", settings.navLayout);
    }
  }, [settings?.navLayout]);

  const isSideNav = navLayout === "side";

  useEffect(() => {
    document.documentElement.dir = langMode === "en" ? "ltr" : "rtl";
    document.documentElement.lang = langMode === "en" ? "en" : "ar";
    document.documentElement.dataset.langMode = langMode;
    if (typeof window !== "undefined") {
      (window as any).__AEROOPS_LANG_MODE = langMode;
      window.dispatchEvent(new CustomEvent("aeroops:langModeChanged", { detail: langMode }));
    }
  }, [langMode]);

  useEffect(() => {
    if (darkMode) document.documentElement.classList.add("dark");
    else document.documentElement.classList.remove("dark");
  }, [darkMode]);

  useEffect(() => {
    const onDarkChanged = (e: Event) => {
      const next = Boolean((e as CustomEvent)?.detail);
      setDarkMode(next);
    };
    window.addEventListener("aeroops:darkModeChanged", onDarkChanged);
    return () => window.removeEventListener("aeroops:darkModeChanged", onDarkChanged);
  }, [setDarkMode]);

  const activeGlobalThemeId =
    settings?.globalTheme || settings?.portalTheme || DEFAULT_GLOBAL_THEME;
  const activeGlobalTheme = getGlobalTheme(activeGlobalThemeId);

  const uniqueGlobalThemes = useMemo(() => {
    const seen = new Set<string>();
    const list: any[] = [];
    Object.values(GLOBAL_THEMES).forEach((thm: any) => {
      if (thm?.id && !seen.has(thm.id)) {
        seen.add(thm.id);
        list.push(thm);
      }
    });
    return list;
  }, []);

  useEffect(() => {
    const themeId =
      settings?.globalTheme || settings?.portalTheme || DEFAULT_GLOBAL_THEME;
    const theme = getGlobalTheme(themeId);
    const isDark = darkMode;
    const vars =
      isDark && Object.keys(theme.darkVars || {}).length > 0
        ? { ...theme.vars, ...theme.darkVars }
        : theme.vars;
    Object.entries(vars).forEach(([key, value]) => {
      document.documentElement.style.setProperty(key, value as string);
    });
    document.documentElement.setAttribute("data-theme", themeId);
  }, [settings?.globalTheme, settings?.portalTheme, darkMode]);

  const handleSelectGlobalTheme = (themeId: string) => {
    const thm = getGlobalTheme(themeId);
    const resolvedId = thm?.id || themeId;
    const vars =
      darkMode && Object.keys(thm.darkVars || {}).length > 0
        ? { ...thm.vars, ...thm.darkVars }
        : thm.vars;
    if (typeof document !== "undefined") {
      Object.entries(vars).forEach(([key, value]) => {
        document.documentElement.style.setProperty(key, value as string);
      });
      document.documentElement.setAttribute("data-theme", resolvedId);
    }
    setSettings((prev: any) => {
      const next = { ...(prev || {}), globalTheme: resolvedId, portalTheme: resolvedId };
      try {
        writeSheetCache("Settings", next);
      } catch {}
      return next;
    });
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("aeroops.activeTheme", resolvedId);
        const cache = JSON.parse(localStorage.getItem("aeroops.settingsCache") || "{}");
        cache.globalTheme = resolvedId;
        cache.portalTheme = resolvedId;
        localStorage.setItem("aeroops.settingsCache", JSON.stringify(cache));
      } catch {}
      window.dispatchEvent(new CustomEvent("aeroops:themeChanged", { detail: resolvedId }));
      window.dispatchEvent(new Event("aeroops:prefsChanged"));
    }
    settingsAPI.save({ globalTheme: resolvedId, portalTheme: resolvedId }).catch(() => {});
  };

  /* Dynamic PWA icons, title, and manifest refresh from Settings */
  useEffect(() => {
    const companyTitle = String(
      settings?.companyName || settings?.companyNameAr || ""
    ).trim();
    const operatorCode = String(settings?.operatorCode || "").trim().toUpperCase();
    const appTitle = operatorCode
      ? `${companyTitle ? `${companyTitle} (${operatorCode})` : operatorCode} — Flight Operations`
      : `${companyTitle || "Flight Operations"} — Flight Operations`;

    if (companyTitle || operatorCode) {
      document.title = appTitle;
      const appleTitle = document.querySelector(
        "meta[name='apple-mobile-web-app-title']"
      ) as HTMLMetaElement | null;
      if (appleTitle)
        appleTitle.content = operatorCode || companyTitle || "Flight Ops";
    }

    if (settings?.logo) {
      const url = logoToDisplayUrl(settings.logo);
      if (url) {
        let iconLink = document.querySelector(
          "link[rel='icon']"
        ) as HTMLLinkElement | null;
        if (!iconLink) {
          iconLink = document.createElement("link");
          iconLink.rel = "icon";
          document.head.appendChild(iconLink);
        }
        iconLink.href = url;

        let appleIcon = document.querySelector(
          "link[rel='apple-touch-icon']"
        ) as HTMLLinkElement | null;
        if (!appleIcon) {
          appleIcon = document.createElement("link");
          appleIcon.rel = "apple-touch-icon";
          document.head.appendChild(appleIcon);
        }
        appleIcon.href = url;
      }
    }

    const manifestLink = document.querySelector(
      "link[rel='manifest']"
    ) as HTMLLinkElement | null;
    if (
      manifestLink &&
      (settings?.companyName ||
        settings?.companyNameAr ||
        settings?.operatorCode ||
        settings?.logo)
    ) {
      manifestLink.href = `/api/manifest.json?v=${encodeURIComponent(
        `${settings.companyName || ""}_${settings.companyNameAr || ""}_${settings.operatorCode || ""}_${settings.logo ? "1" : "0"}`
      )}`;
    }
  }, [
    settings?.logo,
    settings?.companyName,
    settings?.companyNameAr,
    settings?.operatorCode,
  ]);

  /* Dynamic Custom CSS from AI System Architect & Settings */
  useEffect(() => {
    let styleEl = document.getElementById("aeroops-custom-css") as HTMLStyleElement | null;
    if (settings?.customCss) {
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = "aeroops-custom-css";
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = settings.customCss;
    } else if (styleEl) {
      styleEl.textContent = "";
    }
  }, [settings?.customCss]);

  useEffect(() => {
    setGlobalRoles(roles);
  }, [roles]);

  /* Automatically refresh System Guide metadata & safely sync role/user permissions on every app update */
  useEffect(() => {
    const syncRes = runAutoUpdateSync({
      roles,
      users,
      currentUser: user,
    });
    if (syncRes.rolesChanged && syncRes.syncedRoles.length > 0) {
      setRoles(syncRes.syncedRoles);
    }
    if (syncRes.usersChanged && Array.isArray(syncRes.syncedUsers)) {
      setUsers(syncRes.syncedUsers);
    }
    if (syncRes.userChanged && syncRes.syncedUser) {
      setUser(syncRes.syncedUser);
    }
  }, [roles, users, user, setUser]);

  /* Keep logged-in session user in sync with fresh backend Users records */
  useEffect(() => {
    if (!user || !Array.isArray(users) || users.length === 0) return;
    const freshUser = users.find(
      (u) =>
        (user.id != null && String(u.id) === String(user.id)) ||
        (user.username &&
          u.username &&
          String(u.username).toLowerCase() ===
            String(user.username).toLowerCase())
    );
    if (!freshUser) return;
    const prevPermsJson = JSON.stringify(user.perms || []);
    const nextPermsJson = JSON.stringify(freshUser.perms || []);
    if (
      user.role !== freshUser.role ||
      prevPermsJson !== nextPermsJson ||
      String(user.crewId || "") !== String(freshUser.crewId || "") ||
      user.fullName !== freshUser.fullName
    ) {
      setUser({ ...user, ...freshUser });
    }
  }, [users, user, setUser]);

  /* Sync Cloud Firestore ACL roles when authenticated */
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) return;
    let cancelled = false;
    const isBootstrappedAdmin =
      String(firebaseUser.email || "").toLowerCase() === "123adam133@gmail.com";
    const q = isBootstrappedAdmin
      ? query(collection(db, "roles"), limit(100))
      : query(collection(db, "roles"), where("active", "==", true), limit(100));

    getDocs(q)
      .then((snap) => {
        if (cancelled || snap.empty) return;
        setRoles((prev) => {
          const map = new Map<string, any>();
          prev.forEach((r) => {
            if (r?.name) map.set(String(r.name).toLowerCase(), r);
          });
          snap.docs.forEach((d) => {
            const data = d.data();
            if (!data?.name) return;
            const key = String(data.name).toLowerCase();
            const existing = map.get(key) || {};
            map.set(key, {
              ...existing,
              id: existing.id || d.id,
              name: data.name,
              nameAr: data.nameAr || existing.nameAr || data.name,
              description: data.description || existing.description || "",
              perms: Array.isArray(data.perms) ? data.perms : existing.perms || [],
              active: data.active !== false,
            });
          });
          const { roles: syncedMerged } = syncRolesList(Array.from(map.values()));
          setGlobalRoles(syncedMerged);
          return syncedMerged;
        });
      })
      .catch((err) => {
        if (!isFirestoreOfflineError(err)) {
          try {
            handleFirestoreError(err, OperationType.LIST, "roles");
          } catch {
            // Logged via handleFirestoreError; keep Google Sheets / local roles active
          }
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser?.uid, firebaseUser?.emailVerified]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (openMenuId && !target?.closest("[data-nav-dropdown]")) {
        setOpenMenuId(null);
      }
      if (reportsRef.current && !reportsRef.current.contains(e.target as Node)) {
        setReportsOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [openMenuId]);

  useEffect(() => {
    const handler = () => {
      unlockAudio();
      window.removeEventListener("click", handler);
      window.removeEventListener("touchstart", handler);
      window.removeEventListener("keydown", handler);
    };
    window.addEventListener("click", handler);
    window.addEventListener("touchstart", handler);
    window.addEventListener("keydown", handler);
    return () => {
      window.removeEventListener("click", handler);
      window.removeEventListener("touchstart", handler);
      window.removeEventListener("keydown", handler);
    };
  }, []);

  const DEFAULT_FALLBACK_ROLES = useMemo(() => {
    return Object.entries(ROLE_TEMPLATES || {}).map(([key, tpl]: [string, any]) => ({
      id: key,
      name: key,
      nameAr: tpl.label_ar || tpl.label || key,
      description: tpl.description_ar || tpl.description_en || "",
      perms: tpl.perms || ["*"],
      active: true,
    }));
  }, []);

  const DEFAULT_FALLBACK_USERS = useMemo(() => [
    {
      id: "admin-root",
      username: "admin",
      fullName: "System Administrator",
      email: "admin@aeroops.internal",
      role: "superAdmin",
      perms: ["*"],
      active: true,
    },
    {
      id: "admin-bootstrapped",
      username: "adam",
      fullName: "System Admin",
      email: "123adam133@gmail.com",
      role: "superAdmin",
      perms: ["*"],
      active: true,
    },
  ], []);

  const DEFAULT_FALLBACK_SETTINGS = useMemo(() => ({
    id: "default-settings",
    companyName: "Excutive Authority For Sepcial Flights",
    companyNameAr: "الجهاز التنفيذي للطيران الخاص",
    operatorCode: "EACS",
    languageMode: "ar",
    timeFormat: "24",
    navLayout: "top",
  }), []);

  const loadData = async (opts?: { silent?: boolean; forceSplash?: boolean }) => {
    const isSilent = opts?.silent === true;
    const showSplash =
      !isSilent && (opts?.forceSplash === true || loading || Boolean(loadError));

    if (showSplash) {
      setLoadError("");
      setLoading(true);
      if (opts?.forceSplash) {
        invalidateClientSheetCache();
      }
    }
    setSyncStatus("syncing");

    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const cachedUsers = readSheetCache("Users", []);
    const cachedRoles = readSheetCache("Roles", []);
    const cachedCrew = readSheetCache("Crew", []);
    const cachedFlights = readSheetCache("Flights", []);
    const cachedFleet = readSheetCache("Fleet", []);

    const hydrateStatesFromCache = () => {
      const uToSet =
        Array.isArray(cachedUsers) && cachedUsers.length > 0
          ? cachedUsers
          : users.length > 0
          ? users
          : DEFAULT_FALLBACK_USERS;
      setUsers(uToSet);

      const rToSet =
        Array.isArray(cachedRoles) && cachedRoles.length > 0
          ? cachedRoles
          : roles.length > 0
          ? roles
          : DEFAULT_FALLBACK_ROLES;
      setRoles(rToSet);
      setGlobalRoles(rToSet);

      if (Array.isArray(cachedCrew) && cachedCrew.length > 0) setCrew(cachedCrew);
      if (Array.isArray(cachedFlights) && cachedFlights.length > 0) setFlights(cachedFlights);
      if (Array.isArray(cachedFleet) && cachedFleet.length > 0) setFleet(cachedFleet);
      const cCamo = readSheetCache("CAMO", []);
      if (Array.isArray(cCamo) && cCamo.length > 0) setCamoList(cCamo);
      const cMel = readSheetCache("MEL", []);
      if (Array.isArray(cMel) && cMel.length > 0) setMelList(cMel);
      const cRoster = readSheetCache("Roster", []);
      if (Array.isArray(cRoster) && cRoster.length > 0) setRoster(cRoster);
      const cStandby = readSheetCache("Standby", []);
      if (Array.isArray(cStandby) && cStandby.length > 0) setStandby(cStandby);
      const cLeave = readSheetCache("Leave", []);
      if (Array.isArray(cLeave) && cLeave.length > 0) setLeave(cLeave);
      const cTrain = readSheetCache("Training", []);
      if (Array.isArray(cTrain) && cTrain.length > 0) setTraining(cTrain);

      const sCached = readSheetCache("Settings", null);
      if (sCached) {
        setSettings(sCached);
      } else if (!settings || Object.keys(settings).length === 0) {
        setSettings(DEFAULT_FALLBACK_SETTINGS);
      }
    };

    try {
      // Paint immediately from local cache for instant zero-spinner startup
      hydrateStatesFromCache();
      if (!isNavigatorOnline()) {
        setLoadError("");
        setSyncStatus("offline");
        if (showSplash) setLoading(false);
        // Hydrate any fresher snapshots synced by Service Worker while app was closed
        Promise.allSettled([
          flightsAPI.list().then((fl) => Array.isArray(fl) && setFlights(fl)).catch(() => {}),
          crewAPI.list().then((c) => Array.isArray(c) && setCrew(c)).catch(() => {}),
          fleetAPI.list().then((f) => Array.isArray(f) && setFleet(f)).catch(() => {}),
          settingsAPI.get().then((s) => s && setSettings(s)).catch(() => {}),
          rolesAPI.list().then((r) => {
            if (Array.isArray(r)) {
              setRoles(r);
              setGlobalRoles(r);
            }
          }).catch(() => {}),
          usersAPI.list().then((u) => Array.isArray(u) && u.length > 0 && setUsers(u)).catch(() => {}),
          camoAPI.list().then((cm) => Array.isArray(cm) && setCamoList(cm)).catch(() => {}),
          melAPI.list().then((ml) => Array.isArray(ml) && setMelList(ml)).catch(() => {}),
          rosterAPI.list().then((ro) => Array.isArray(ro) && setRoster(ro)).catch(() => {}),
          fetchHandlingCompanies().catch(() => {}),
        ]).catch(() => {});
        return;
      }

      const track = <T,>(p: Promise<T>, fallbackData: T, timeoutMs = 8500) => {
        let t: any;
        const timeoutP = new Promise<{ ok: boolean; data: T }>((resolve) => {
          t = setTimeout(() => {
            resolve({ ok: false, data: fallbackData });
          }, timeoutMs);
        });
        const workP = p
          .then((data) => {
            clearTimeout(t);
            return {
              ok: true as const,
              data: data !== undefined && data !== null ? data : fallbackData,
            };
          })
          .catch((err) => {
            clearTimeout(t);
            console.warn("Tier 1 resource fetch warning:", err);
            return { ok: false as const, data: fallbackData };
          });
        return Promise.race([workP, timeoutP]);
      };

      const fetchTier1WithSession = async () => {
        // Bounded Firebase auth session readiness check (never stalls if no session exists)
        if (typeof (auth as any)?.authStateReady === "function") {
          await Promise.race([
            (auth as any).authStateReady().catch(() => {}),
            new Promise((resolve) => setTimeout(resolve, 500)),
          ]);
        }

        const safeFallbackUsers =
          Array.isArray(cachedUsers) && cachedUsers.length > 0
            ? cachedUsers
            : users.length > 0
            ? users
            : DEFAULT_FALLBACK_USERS;
        const safeFallbackRoles =
          Array.isArray(cachedRoles) && cachedRoles.length > 0
            ? cachedRoles
            : roles.length > 0
            ? roles
            : DEFAULT_FALLBACK_ROLES;

        return Promise.all([
          track(usersAPI.list(), safeFallbackUsers, 8500),
          track(settingsAPI.get(), settings || DEFAULT_FALLBACK_SETTINGS, 8500),
          track(rolesAPI.list(), safeFallbackRoles, 8500),
          track(crewAPI.list(), cachedCrew, 8500),
          track(flightsAPI.list(), cachedFlights, 8500),
          track(fleetAPI.list(), cachedFleet, 8500),
        ]);
      };

      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          const err: any = new Error("FETCH_TIMEOUT");
          err.code = "TIMEOUT";
          reject(err);
        }, 18000);
      });

      // Tier 1: Session Verification + Critical Login, Roles, Crew, Fleet, & Flights (18s outer timeout)
      const [uRes, sRes, rRes, cRes, flRes, fRes] = await Promise.race([
        fetchTier1WithSession(),
        timeoutPromise,
      ]);

      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = undefined;
      }

      const tier1Results = [uRes, sRes, rRes, cRes, flRes, fRes];
      const successCount = tier1Results.filter((res) => res.ok).length;
      if (successCount === 0) {
        console.warn("Tier 1 live fetch yielded 0 fresh results; engaging offline/fallback dataset");
        setSyncStatus("offline");
      } else {
        setSyncStatus("synced");
      }

      const u = (uRes.ok && uRes.data) || (cachedUsers.length ? cachedUsers : DEFAULT_FALLBACK_USERS);
      const s = (sRes.ok && sRes.data) || settings || DEFAULT_FALLBACK_SETTINGS;
      const r = (rRes.ok && rRes.data) || (cachedRoles.length ? cachedRoles : DEFAULT_FALLBACK_ROLES);
      const c = (cRes.ok && cRes.data) || cachedCrew;
      const fl = (flRes.ok && flRes.data) || cachedFlights;
      const f = (fRes.ok && fRes.data) || cachedFleet;

      setLoadError("");
      if (Array.isArray(u) && u.length > 0) setUsers(u);
      if (s) {
        const recentlyChangedLang =
          Date.now() - lastManualLangChangeRef.current < 15000;
        const resolvedS = recentlyChangedLang
          ? { ...s, languageMode: langModeRef.current }
          : s;
        setSettings(resolvedS);
        if (
          !recentlyChangedLang &&
          typeof s.languageMode === "string" &&
          s.languageMode.trim()
        ) {
          const remoteMode = normalizeLangMode(s.languageMode);
          if (remoteMode !== langModeRef.current) {
            setLang(remoteMode);
          }
        }
        try {
          window.localStorage.setItem("aeroops.settingsCache", JSON.stringify(s));
          if (Array.isArray(s.departments) && s.departments.length > 0) {
            syncDepartmentsCache(s.departments);
          }
          if (Array.isArray(s.units) && s.units.length > 0) {
            syncUnitsCache(s.units);
          }
          const tp = s.tabPreferences;
          if (tp && typeof tp === "object") {
            window.localStorage.setItem("aeroops.tabPreferences", JSON.stringify(tp));
            if (Array.isArray(tp.__tabOrder)) {
              window.localStorage.setItem("aeroops.tabOrder", JSON.stringify(tp.__tabOrder));
            }
            if (tp.__moreMenuConfig && typeof tp.__moreMenuConfig === "object") {
              window.localStorage.setItem("aeroops.moreMenu", JSON.stringify(tp.__moreMenuConfig));
            }
            if (Array.isArray(tp.__navItemsOrder)) {
              window.localStorage.setItem("aeroops.navItemsOrder", JSON.stringify(tp.__navItemsOrder));
            }
            if (Array.isArray(tp.__customMenus)) {
              window.localStorage.setItem("aeroops.customMenus", JSON.stringify(tp.__customMenus));
            }
            if (typeof (tp.__defaultOccTab || s.defaultOccTab) === "string" && (tp.__defaultOccTab || s.defaultOccTab)) {
              window.localStorage.setItem("aeroops.defaultOccTab", tp.__defaultOccTab || s.defaultOccTab);
            }
            if (tp.__crewContactCard && typeof tp.__crewContactCard === "object") {
              window.localStorage.setItem("aeroops.crewContactCard", JSON.stringify(tp.__crewContactCard));
              window.dispatchEvent(new Event("aeroops:crewContactCardChanged"));
            }
            if (tp.__airportCard && typeof tp.__airportCard === "object") {
              window.localStorage.setItem("aeroops.airportCard", JSON.stringify(tp.__airportCard));
              window.dispatchEvent(new Event("aeroops:airportCardChanged"));
            }
            if (Array.isArray(tp.__headerToolsList) && tp.__headerToolsList.length > 0) {
              applyHeaderToolsFromRemote(tp.__headerToolsList);
            }
            if (typeof tp.__headerToolsLayout === "string" && tp.__headerToolsLayout) {
              window.localStorage.setItem("aeroops.headerToolsLayout", tp.__headerToolsLayout);
              setHeaderToolsLayout(tp.__headerToolsLayout);
              window.dispatchEvent(new Event("aeroops:headerToolsLayoutChanged"));
            }
            if (typeof (tp.__scheduleDesign || s.scheduleDesign) === "string" && (tp.__scheduleDesign || s.scheduleDesign)) {
              applyScheduleDesign(tp.__scheduleDesign || s.scheduleDesign);
            }
            if (Array.isArray(tp.__flightContextMenuConfig) && tp.__flightContextMenuConfig.length > 0) {
              applyFlightContextMenuFromRemote(tp.__flightContextMenuConfig);
            } else if (Array.isArray(s.flightContextMenuConfig) && s.flightContextMenuConfig.length > 0) {
              applyFlightContextMenuFromRemote(s.flightContextMenuConfig);
            }
            const remoteJlPhoto =
              typeof tp.__enableScheduleJlPhoto === "boolean"
                ? tp.__enableScheduleJlPhoto
                : typeof s.enableScheduleJlPhoto === "boolean"
                ? s.enableScheduleJlPhoto
                : undefined;
            if (typeof remoteJlPhoto === "boolean") {
              window.localStorage.setItem("aeroops.enableScheduleJlPhoto", String(remoteJlPhoto));
            }
            const remoteJlForm =
              typeof tp.__enableJourneyLogForm === "boolean"
                ? tp.__enableJourneyLogForm
                : typeof s.enableJourneyLogForm === "boolean"
                ? s.enableJourneyLogForm
                : undefined;
            if (typeof remoteJlForm === "boolean") {
              const prevJl = window.localStorage.getItem("aeroops.enableJourneyLogForm");
              if (prevJl !== String(remoteJlForm)) {
                window.localStorage.setItem("aeroops.enableJourneyLogForm", String(remoteJlForm));
                setJourneyLogFormEnabledInSettings(remoteJlForm).catch(() => {});
              }
            }
            const remoteRqstForm =
              typeof tp.__enablePermitRqstForm === "boolean"
                ? tp.__enablePermitRqstForm
                : typeof s.enablePermitRqstForm === "boolean"
                ? s.enablePermitRqstForm
                : undefined;
            if (typeof remoteRqstForm === "boolean") {
              const prevRqst = window.localStorage.getItem("aeroops.enablePermitRqstForm");
              if (prevRqst !== String(remoteRqstForm)) {
                window.localStorage.setItem("aeroops.enablePermitRqstForm", String(remoteRqstForm));
                setPermitRqstFormEnabledInSettings(remoteRqstForm).catch(() => {});
              }
            }
            window.dispatchEvent(new Event("aeroops:prefsChanged"));
          } else {
            if (Array.isArray(s.headerToolsList) && s.headerToolsList.length > 0) {
              applyHeaderToolsFromRemote(s.headerToolsList);
            }
            if (typeof s.headerToolsLayout === "string" && s.headerToolsLayout) {
              window.localStorage.setItem("aeroops.headerToolsLayout", s.headerToolsLayout);
              setHeaderToolsLayout(s.headerToolsLayout);
              window.dispatchEvent(new Event("aeroops:headerToolsLayoutChanged"));
            }
            if (typeof s.scheduleDesign === "string" && s.scheduleDesign) {
              applyScheduleDesign(s.scheduleDesign);
            }
            if (Array.isArray(s.flightContextMenuConfig) && s.flightContextMenuConfig.length > 0) {
              applyFlightContextMenuFromRemote(s.flightContextMenuConfig);
            }
            if (typeof s.enableScheduleJlPhoto === "boolean") {
              window.localStorage.setItem("aeroops.enableScheduleJlPhoto", String(s.enableScheduleJlPhoto));
            }
            if (typeof s.enableJourneyLogForm === "boolean") {
              const prevJl = window.localStorage.getItem("aeroops.enableJourneyLogForm");
              if (prevJl !== String(s.enableJourneyLogForm)) {
                window.localStorage.setItem("aeroops.enableJourneyLogForm", String(s.enableJourneyLogForm));
                setJourneyLogFormEnabledInSettings(s.enableJourneyLogForm).catch(() => {});
              }
            }
            if (typeof s.enablePermitRqstForm === "boolean") {
              const prevRqst = window.localStorage.getItem("aeroops.enablePermitRqstForm");
              if (prevRqst !== String(s.enablePermitRqstForm)) {
                window.localStorage.setItem("aeroops.enablePermitRqstForm", String(s.enablePermitRqstForm));
                setPermitRqstFormEnabledInSettings(s.enablePermitRqstForm).catch(() => {});
              }
            }
            window.dispatchEvent(new Event("aeroops:prefsChanged"));
          }
        } catch {}
      }
      if (Array.isArray(r)) {
        setRoles(r);
        setGlobalRoles(r);
      }
      if (Array.isArray(c)) setCrew(c);
      if (Array.isArray(fl)) {
        setFlights(fl);
        precacheFlightDocumentsOffline(fl).catch(() => {});
      }
      if (Array.isArray(f)) setFleet(f);

      // Unblock UI immediately after Tier 1 completes (even if tables or session are empty)
      if (showSplash) {
        setLoading(false);
      }

      // Tier 2: Secondary operational sheets, stored forms/templates & AppConfig hydration in background
      const [cm, ml, ro, st, lv, tr, al, lh, nd] = await Promise.all([
        camoAPI.list().catch(() => readSheetCache("CAMO", [])),
        melAPI.list().catch(() => readSheetCache("MEL", [])),
        rosterAPI.list().catch(() => readSheetCache("Roster", [])),
        standbyAPI.list().catch(() => readSheetCache("Standby", [])),
        leaveAPI.list().catch(() => readSheetCache("Leave", [])),
        trainingAPI.list().catch(() => readSheetCache("Training", [])),
        auditAPI.list().catch(() => readSheetCache("AuditLog", [])),
        loginHistoryAPI.list().catch(() => readSheetCache("LoginHistory", [])),
        namedDashboardsAPI.list().catch(() => readSheetCache("NamedDashboards", [])),
        qualityAuditsAPI.list().catch(() => readSheetCache("QualityAudits", [])),
        salesAPI.getSalesData().catch(() => null),
        topManagementAPI.getData().catch(() => null),
        fetchOperationalForms().catch(() => null),
        permitTemplatesAPI
          .list()
          .then((pts) => (Array.isArray(pts) ? setCachedPermitTemplatesSync(pts) : null))
          .catch(() => null),
        cateringTemplatesAPI.list().catch(() => null),
        hydrateSpareAircraftFromSheet().catch(() => null),
        hydrateNotificationSettingsFromSheet().catch(() => null),
        hydrateEmailAccountsFromSheet().catch(() => null),
        getWhatsAppSettings().catch(() => null),
        hydrateFlightSettingsFromSheet().catch(() => null),
        hydrateLeaseTemplatesFromSheet().catch(() => null),
        hydrateLeasedFlightsFromSheet().catch(() => null),
        hydrateCustomAirportsFromSheet().catch(() => null),
        hydrateAirportNotamsFromSheet().catch(() => null),
        hydrateHeaderToolsFromSheet().catch(() => null),
        hydrateFlightContextMenuFromSheet().catch(() => null),
        hydrateLoadsheetFromSheet().catch(() => null),
        hydrateFlightPlanDocsFromSheet().catch(() => null),
        hydrateFlightPlanAircraftProfilesFromSheet().catch(() => null),
        hydrateFlightPlanActualsFromSheet().catch(() => null),
        hydrateFlightPlanRoutesFromSheet().catch(() => null),
        hydrateCompanyRoutesFromSheet().catch(() => null),
        fetchHandlingCompanies().catch(() => null),
      ]);

      if (Array.isArray(cm)) setCamoList(cm);
      if (Array.isArray(ml)) setMelList(ml);
      if (Array.isArray(ro)) setRoster(ro);
      if (Array.isArray(st)) setStandby(st);
      if (Array.isArray(lv)) setLeave(lv);
      if (Array.isArray(tr)) setTraining(tr);
      if (Array.isArray(al)) setAuditLogs(al);
      if (Array.isArray(lh)) setLoginHistory(lh);
      if (Array.isArray(nd) && nd.length > 0) setGlobalNamedDashboards(nd);
      setSyncStatus("synced");
      warmOfflineAppShellCache().catch(() => {});
      flushOfflineOutbox().catch(() => {});
      triggerBackgroundSync().catch(() => {});
    } catch (e) {
      console.warn("Initial load fallback engaged:", e);
      hydrateStatesFromCache();
      setLoadError("");
      setSyncStatus("offline");
      if (showSplash) {
        setLoading(false);
      }
      setTimeout(() => {
        loadData({ silent: true }).catch(() => {});
      }, 5000);
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = undefined;
      }
      if (showSplash) {
        setLoading(false);
      }
    }
  };

  const reloadFlights = async () => {
    const fl = await flightsAPI.list();
    setFlights(fl);
    return fl;
  };

  useEffect(() => {
    loadData({ silent: false, forceSplash: false });
    const detachOfflineSync = setupOfflineSyncListeners();
    const onOfflineSynced = (ev: any) => {
      const count = ev?.detail?.syncedCount || 0;
      if (count > 0) {
        showToast(
          lbl(
            `✅ تمت مزامنة ${count} عملية محفوظة أوفلاين بنجاح`,
            `✅ Synced ${count} queued offline action(s)`
          ),
          "success"
        );
        loadData({ silent: true });
      }
    };
    const onSwBgMessage = (ev: MessageEvent) => {
      if (ev?.data?.type === "AEROOPS_BG_DATA_UPDATED" && !hasPendingSheetMutations()) {
        loadData({ silent: true }).catch(() => {});
      }
    };
    window.addEventListener(OFFLINE_SYNC_DONE_EVENT, onOfflineSynced);
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", onSwBgMessage);
    }
    return () => {
      detachOfflineSync();
      window.removeEventListener(OFFLINE_SYNC_DONE_EVENT, onOfflineSynced);
      if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", onSwBgMessage);
      }
    };
  }, []);

  const syncTickRef = React.useRef(0);
  const autoReconciledFleetRef = React.useRef(false);

  // Automatic silent system-wide background sync across all operational modules
  useEffect(() => {
    let syncingNow = false;
    let lastQuickSyncAt = Date.now();

    const quickSync = async (isWakeEvent = false) => {
      if (syncingNow) return;
      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      ) {
        return;
      }
      const now = Date.now();
      if (isWakeEvent && now - lastQuickSyncAt < 15000) return;
      if (hasPendingSheetMutations()) return;
      syncingNow = true;
      lastQuickSyncAt = now;
      const tick = syncTickRef.current++;

      try {
        const [fl, c, f, u, r, s] = await Promise.all([
          flightsAPI.list().catch(() => null),
          crewAPI.list().catch(() => null),
          fleetAPI.list().catch(() => null),
          usersAPI.list().catch(() => null),
          rolesAPI.list().catch(() => null),
          settingsAPI.get().catch(() => null),
        ]);
        if (hasPendingSheetMutations()) return;

        if (Array.isArray(fl)) {
          setFlights(fl);
          precacheFlightDocumentsOffline(fl).catch(() => {});
        }
        if (Array.isArray(c)) setCrew(c);
        if (Array.isArray(f)) setFleet(f);
        if (Array.isArray(u)) setUsers(u);
        if (Array.isArray(r)) {
          setRoles(r);
          setGlobalRoles(r);
        }
        if (s && typeof s === "object") {
          const recentlyChangedLang =
            Date.now() - lastManualLangChangeRef.current < 15000;
          const resolvedS = recentlyChangedLang
            ? { ...s, languageMode: langModeRef.current }
            : s;
          setSettings(resolvedS);
          try {
            window.localStorage.setItem("aeroops.settingsCache", JSON.stringify(resolvedS));
          } catch {}
          if (
            !recentlyChangedLang &&
            typeof s.languageMode === "string" &&
            s.languageMode.trim()
          ) {
            const remoteMode = normalizeLangMode(s.languageMode);
            if (remoteMode !== langModeRef.current) {
              setLang(remoteMode);
            }
          }
        }

        // Secondary operational modules synced every ~2 mins (tick % 4 === 0)
        if (tick % 4 === 0) {
          const [cm, ml, ro, st, lv, tr, nd] = await Promise.all([
            camoAPI.list().catch(() => null),
            melAPI.list().catch(() => null),
            rosterAPI.list().catch(() => null),
            standbyAPI.list().catch(() => null),
            leaveAPI.list().catch(() => null),
            trainingAPI.list().catch(() => null),
            namedDashboardsAPI.list().catch(() => null),
            qualityAuditsAPI.list().catch(() => null),
          ]);
          if (hasPendingSheetMutations()) return;
          if (Array.isArray(cm)) setCamoList(cm);
          if (Array.isArray(ml)) setMelList(ml);
          if (Array.isArray(ro)) setRoster(ro);
          if (Array.isArray(st)) setStandby(st);
          if (Array.isArray(lv)) setLeave(lv);
          if (Array.isArray(tr)) setTraining(tr);
          if (Array.isArray(nd) && nd.length > 0) setGlobalNamedDashboards(nd);
        }

        // Heavy templates & AppConfig catalogs synced every ~3 mins (tick % 6 === 0)
        if (tick % 6 === 0) {
          await Promise.all([
            fetchOperationalForms().catch(() => null),
            permitTemplatesAPI
              .list()
              .then((pts) => (Array.isArray(pts) ? setCachedPermitTemplatesSync(pts) : null))
              .catch(() => null),
            hydrateSpareAircraftFromSheet().catch(() => null),
            hydrateNotificationSettingsFromSheet().catch(() => null),
            hydrateFlightSettingsFromSheet().catch(() => null),
            hydrateLeaseTemplatesFromSheet().catch(() => null),
            hydrateLeasedFlightsFromSheet().catch(() => null),
            hydrateCustomAirportsFromSheet().catch(() => null),
            hydrateAirportNotamsFromSheet().catch(() => null),
            hydrateHeaderToolsFromSheet().catch(() => null),
            hydrateFlightContextMenuFromSheet().catch(() => null),
            hydrateLoadsheetFromSheet().catch(() => null),
            hydrateFlightPlanDocsFromSheet().catch(() => null),
            hydrateFlightPlanAircraftProfilesFromSheet().catch(() => null),
            hydrateFlightPlanActualsFromSheet().catch(() => null),
            hydrateFlightPlanRoutesFromSheet().catch(() => null),
            hydrateCompanyRoutesFromSheet().catch(() => null),
            fetchHandlingCompanies().catch(() => null),
          ]);
        }
        setSyncStatus("synced");
      } catch {} finally {
        syncingNow = false;
      }
    };

    const handleWakeSync = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        quickSync(true);
      }
    };

    const interval = setInterval(() => quickSync(false), 30000);
    window.addEventListener("focus", handleWakeSync);
    window.addEventListener("online", handleWakeSync);
    document.addEventListener("visibilitychange", handleWakeSync);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleWakeSync);
      window.removeEventListener("online", handleWakeSync);
      document.removeEventListener("visibilitychange", handleWakeSync);
    };
  }, [langMode]);

  // Silent automatic two-way Fleet <-> CAMO reconciliation after initial load
  useEffect(() => {
    if (loading || autoReconciledFleetRef.current) return;
    if (!user || !(checkPerm(user, "fleet.edit") || checkPerm(user, "camo.edit"))) return;
    if (fleet.length === 0 && camoList.length === 0) return;

    const fleetRegs = new Set(fleet.map((f) => normalizeReg(f.reg)).filter(Boolean));
    const camoRegs = new Set(camoList.map((c) => normalizeReg(c.reg)).filter(Boolean));
    let needsReconcile = false;

    for (const r of fleetRegs) {
      if (!camoRegs.has(r)) { needsReconcile = true; break; }
    }
    if (!needsReconcile) {
      for (const r of camoRegs) {
        if (!fleetRegs.has(r)) { needsReconcile = true; break; }
      }
    }
    if (!needsReconcile) {
      for (const c of camoList) {
        const f = fleet.find((x) => normalizeReg(x.reg) === normalizeReg(c.reg));
        if (f && parseDocsList(f.attachments).length !== parseDocsList(c.attachments).length) {
          needsReconcile = true;
          break;
        }
      }
    }

    autoReconciledFleetRef.current = true;
    if (needsReconcile && !hasPendingSheetMutations()) {
      syncAllFleetAndCamo({
        fleet,
        setFleet,
        camoList,
        setCamoList,
        userName: user?.fullName || "",
      }).catch(() => {});
    }
  }, [loading, user, fleet, camoList]);

  const handleLogin = (u: any) => {
    switchInterfaceMode(null);
    setUser(u);
  };

  const handleLogout = () => {
    if (user) {
      logLoginSafe(user, "LOGOUT", true);
      logSafe(user, "LOGOUT", "Auth", user.id, user.fullName, {});
    }
    switchInterfaceMode(null);
    if (typeof signOutFirebase === "function") signOutFirebase();
    if (typeof authLogout === "function") authLogout();
    else setUser(null);
  };

  const prefs = (() => {
    if (
      settings.tabPreferences &&
      typeof settings.tabPreferences === "object" &&
      Object.keys(settings.tabPreferences).length > 0
    ) {
      return settings.tabPreferences;
    }
    try {
      const local = JSON.parse(
        localStorage.getItem("aeroops.tabPreferences") || "{}"
      );
      if (Object.keys(local).length > 0) return local;
    } catch {}
    return ALL_TABS_CONFIG.reduce((acc: any, item) => {
      acc[item.id] = item.position;
      return acc;
    }, {});
  })();

  const hasTabPerm = (perm: string | string[]) =>
    Array.isArray(perm)
      ? perm.some((p) => checkPerm(user, p))
      : checkPerm(user, perm);

  const tabOrder: string[] = useMemo(() => {
    if (Array.isArray(settings?.tabOrder)) return settings.tabOrder;
    const tp = settings?.tabPreferences;
    if (Array.isArray(tp?.__tabOrder)) return tp.__tabOrder;
    try {
      const raw = localStorage.getItem("aeroops.tabOrder");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  }, [settings?.tabOrder, settings?.tabPreferences]);

  const moreMenuConfig = useMemo(() => {
    if (settings?.moreMenuConfig && typeof settings.moreMenuConfig === "object") {
      return settings.moreMenuConfig;
    }
    const tp = settings?.tabPreferences;
    if (tp?.__moreMenuConfig && typeof tp.__moreMenuConfig === "object") {
      return tp.__moreMenuConfig;
    }
    try {
      const raw = localStorage.getItem("aeroops.moreMenu");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch {}
    return { enabled: false, label_ar: "المزيد", label_en: "More", icon: "MoreHorizontal" };
  }, [settings?.moreMenuConfig, settings?.tabPreferences]);

  const isMoreEnabled = moreMenuConfig?.enabled === true;

  const getTabsByPosition = (position: string) => {
    const rptEnabled = settings?.reportsEnabled !== false;
    const rptPlacement = settings?.reportsPlacement || "both";
    const rptDisplayMode = settings?.reportsDisplayMode || "header_icon";
    const showRptTab =
      Boolean(user) &&
      rptEnabled &&
      rptDisplayMode === "tab" &&
      rptPlacement !== "crew_portal" &&
      rptPlacement !== "hidden";

    const list = ALL_TABS_CONFIG.filter((item) => {
      if (item.id === "incidentReports") return showRptTab;
      return hasTabPerm(item.perm);
    }).filter(
      (item) => {
        if (item.id === "incidentReports") return position === "primary";
        const tabPos =
          prefs[item.id] ||
          (item.id === "quality" ? prefs["quality_dashboard"] : undefined) ||
          item.position ||
          "more";
        if (position === "primary") {
          if (tabPos === "primary") return true;
          if (tabPos === "more" && !isMoreEnabled) return true;
          return false;
        }
        if (position === "more") {
          if (!isMoreEnabled) return false;
          return tabPos === "more";
        }
        return tabPos === position;
      }
    );
    if (tabOrder.length > 0) {
      return [...list].sort((a, b) => {
        const idxA = tabOrder.indexOf(a.id);
        const idxB = tabOrder.indexOf(b.id);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return 0;
      });
    }
    return list;
  };

  const primaryTabs = getTabsByPosition("primary");
  const moreTabs = getTabsByPosition("more");

  const customMenus: Array<{ id: string; label_en: string; label_ar: string; icon?: string; defaultTab?: string }> = useMemo(() => {
    if (Array.isArray(settings?.customMenus)) return settings.customMenus;
    const tp = settings?.tabPreferences;
    if (Array.isArray(tp?.__customMenus)) return tp.__customMenus;
    if (Array.isArray(tp?.customMenus)) return tp.customMenus;
    try {
      const raw = localStorage.getItem("aeroops.customMenus");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  }, [settings?.customMenus, settings?.tabPreferences]);

  const defaultOccTab = useMemo(() => {
    const raw =
      settings?.defaultOccTab ||
      settings?.tabPreferences?.__defaultOccTab ||
      (() => {
        try {
          return localStorage.getItem("aeroops.defaultOccTab") || "";
        } catch {
          return "";
        }
      })() ||
      "schedule";
    const candidate = ALL_TABS_CONFIG.find((t) => t.id === raw);
    if (candidate && hasTabPerm(candidate.perm)) return candidate.id;
    if (hasTabPerm("schedule.view")) return "schedule";
    return "dashboard";
  }, [settings?.defaultOccTab, settings?.tabPreferences, user]);

  const navItemsOrder: string[] = useMemo(() => {
    if (Array.isArray(settings?.navItemsOrder)) return settings.navItemsOrder;
    const tp = settings?.tabPreferences;
    if (Array.isArray(tp?.__navItemsOrder)) return tp.__navItemsOrder;
    try {
      const raw = localStorage.getItem("aeroops.navItemsOrder");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  }, [settings?.navItemsOrder, settings?.tabPreferences]);

  const customMenuTabsMap = useMemo(() => {
    const map: Record<string, typeof ALL_TABS_CONFIG> = {};
    for (const m of customMenus) {
      map[m.id] = getTabsByPosition(m.id);
    }
    return map;
  }, [customMenus, prefs, user, tabOrder, isMoreEnabled]);

  const unifiedTopNavItems = useMemo(() => {
    const items: Array<{
      kind: "tab" | "menu" | "more";
      id: string;
      tab?: typeof ALL_TABS_CONFIG[0];
      menu?: { id: string; label_en: string; label_ar: string; icon?: string; defaultTab?: string };
      tabs?: typeof ALL_TABS_CONFIG;
    }> = [];

    // Add primary tabs
    primaryTabs.forEach((tab) => {
      items.push({ kind: "tab", id: tab.id, tab });
    });

    // Add custom menus that have assigned tabs
    customMenus.forEach((menu) => {
      const mTabs = customMenuTabsMap[menu.id] || [];
      if (mTabs.length > 0) {
        items.push({ kind: "menu", id: menu.id, menu, tabs: mTabs });
      }
    });

    // Add More menu if enabled and has tabs
    if (isMoreEnabled && moreTabs.length > 0) {
      items.push({ kind: "more", id: "more", tabs: moreTabs });
    }

    if (navItemsOrder.length > 0) {
      items.sort((a, b) => {
        const idxA = navItemsOrder.indexOf(a.id);
        const idxB = navItemsOrder.indexOf(b.id);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return 0;
      });
    }

    return items;
  }, [
    primaryTabs,
    customMenus,
    customMenuTabsMap,
    isMoreEnabled,
    moreTabs,
    navItemsOrder,
  ]);

  const userAccessMode = getUserAccessMode(user);
  const isCrewMember = user?.role === "crewMember";
  const hasLinkedCrewRecord =
    !!user?.crewId ||
    crew.some((c: any) => {
      const uEmail = String(user?.email || "").trim().toLowerCase();
      const uName = String(user?.username || "").trim().toLowerCase();
      if (uEmail && String(c.email || "").trim().toLowerCase() === uEmail)
        return true;
      if (uName && String(c.empNo || "").trim().toLowerCase() === uName)
        return true;
      return false;
    });

  const canSwitchBetweenSystems = userAccessMode === USER_ACCESS_MODES.BOTH;

  const shouldShowCrewPortal = (() => {
    if (!user) return false;
    if (userAccessMode === USER_ACCESS_MODES.STANDARD_ONLY) return false;
    if (userAccessMode === USER_ACCESS_MODES.PORTAL_ONLY) return true;
    if (userAccessMode === USER_ACCESS_MODES.MOBILE_PORTAL) {
      return isMobileDevice;
    }
    if (userAccessMode === USER_ACCESS_MODES.BOTH) {
      if (portalViewOverride === "portal") return true;
      if (portalViewOverride === "standard") return false;
      return isMobileDevice;
    }
    return (
      (hasLinkedCrewRecord && (isCrewMember || checkPerm(user, "crew.portal"))) ||
      (isCrewMember && !checkPerm(user, "dashboard.view"))
    );
  })();

  const VALID_BASE_TABS = new Set([
    "dashboard",
    "quality",
    "quality_dashboard",
    "schedule",
    "journeyLog",
    "ftl",
    "sales",
    "topManagement",
    "reports",
    "roster",
    "standby",
    "leave",
    "training",
    "tracking",
    "charts",
    "fleet",
    "crew",
    "camo",
    "permits",
    "forms",
    "catering",
    "groundServices",
    "groundServicesDashboard",
    "loadsheet",
    "documents",
    "manuals",
    "ai-architect",
    "settings",
  ]);
  const rawTab = typeof tab === "string" && tab.trim() ? tab.trim() : "dashboard";
  const effectiveTab = shouldShowCrewPortal ? "dashboard" : rawTab;
  const candidateBaseTab = effectiveTab.includes(".")
    ? effectiveTab.split(".")[0]
    : effectiveTab;
  const baseTabId = VALID_BASE_TABS.has(candidateBaseTab)
    ? candidateBaseTab
    : "dashboard";

  const isReportsActive =
    baseTabId === "reports" || baseTabId === "charts";

  const isNavTabActive = (id: string) => {
    if (id === "reports") return baseTabId === "reports" || baseTabId === "charts";
    if (id === "permits") return baseTabId === "permits";
    if (id === "roster")
      return (
        baseTabId === "roster" ||
        baseTabId === "standby" ||
        baseTabId === "leave"
      );
    if (id === "quality")
      return baseTabId === "quality" || baseTabId === "quality_dashboard";
    if (id === "groundServices")
      return (
        baseTabId === "groundServices" ||
        baseTabId === "groundServicesDashboard"
      );
    return baseTabId === id;
  };

  const goTab = (id: string) => {
    setTab(id);
    setOpenMenuId(null);
    setReportsOpen(false);
    setDrawerOpen(false);
  };

  if (loading || loadError) {
    return (
      <>
        <DialogHost />
        <OfflineIndicator />
        <AppLoadingScreen
          loading={loading}
          error={loadError}
          settings={settings}
          langMode={langMode}
          hasCachedData={
            users.length > 0 || crew.length > 0 || flights.length > 0
          }
          onRetry={() => loadData({ silent: false, forceSplash: true })}
          onContinueOffline={() => {
            setLoadError("");
            setLoading(false);
          }}
        />
      </>
    );
  }

  if (!user) {
    return (
      <>
        <DialogHost />
        <OfflineIndicator />
        <Login
          users={users}
          onLogin={handleLogin}
          settings={settings}
          loading={loading}
        />
      </>
    );
  }

  const displayName = user.fullName || user.username || "User";
  const operatorCode = (settings.operatorCode || "EACS").toUpperCase();
  const logoDisplayUrl = logoToDisplayUrl(settings.logo);

  const showChrome = !(shouldShowCrewPortal && effectiveTab === "dashboard");

  const renderMain = () => (
    <div
      className={
        shouldShowCrewPortal || baseTabId === "settings" || baseTabId === "loadsheet"
          ? "p-0 flex-1 min-h-0 flex flex-col h-full"
          : "p-1 flex-1 min-h-0 flex flex-col h-full"
      }
    >
      <>
        {shouldShowCrewPortal && (
          <CrewPortal
            crew={crew}
            flights={flights}
            setFlights={setFlights}
            reloadFlights={reloadFlights}
            fleet={unifiedFleet}
            rawFleet={fleet}
            camoList={unifiedCamo}
            melList={melList}
            roles={roles}
            settings={settings}
            setSettings={setSettings}
            onChangeGlobalTheme={handleSelectGlobalTheme}
            currentUser={user}
            users={users}
            setUsers={setUsers}
            setSyncStatus={setSyncStatus}
            darkMode={darkMode}
            setDarkMode={setDarkMode}
            lang={effectiveLang}
            langMode={langMode}
            onChangeLangMode={handleChangeSystemLangMode}
            leave={leave}
            setLeave={setLeave}
            roster={roster}
            setRoster={setRoster}
            standby={standby}
            training={training}
            setTraining={setTraining}
            auditLogs={auditLogs}
            loginHistory={loginHistory}
            onOpenTab={(targetTab: string) => {
              if (canSwitchBetweenSystems) switchInterfaceMode("standard");
              goTab(targetTab);
            }}
            canSwitchToStandard={canSwitchBetweenSystems}
            onSwitchToStandard={() => switchInterfaceMode("standard")}
          />
        )}

        {!shouldShowCrewPortal &&
          baseTabId === "dashboard" && (
            <Dashboard
              flights={flights}
              crew={crew}
              fleet={unifiedFleet}
              camoList={unifiedCamo}
              melList={melList}
              users={users}
              roles={roles}
              leave={leave}
              roster={roster}
              standby={standby}
              training={training}
              auditLogs={auditLogs}
              loginHistory={loginHistory}
                settings={settings}
                syncStatus={syncStatus}
                onRefresh={loadData}
                setTab={goTab}
                loading={loading}
                lang={effectiveLang}
                langMode={langMode}
              />
          )}

          {(baseTabId === "quality" ||
            baseTabId === "quality_dashboard") && (
            <QualityDashboardModule
              flights={flights}
              crew={crew}
              fleet={unifiedFleet}
              camoList={unifiedCamo}
              melList={melList}
              users={users}
              roles={roles}
              leave={leave}
              roster={roster}
              standby={standby}
              training={training}
              auditLogs={auditLogs}
              loginHistory={loginHistory}
              settings={settings}
              syncStatus={syncStatus}
              onRefresh={loadData}
              setTab={goTab}
              setSyncStatus={setSyncStatus}
              lang={effectiveLang}
              langMode={langMode}
            />
          )}

          {baseTabId === "schedule" && (
            <ScheduleBoard
              flights={flights}
              setFlights={setFlights}
              reloadFlights={reloadFlights}
              crew={crew}
              fleet={unifiedFleet}
              camoList={unifiedCamo}
              melList={melList}
              settings={settings}
              setSettings={setSettings}
              onGenDec={setGenDec}
              setSyncStatus={setSyncStatus}
              lang={effectiveLang}
              langMode={langMode}
            />
          )}
          {baseTabId === "ftl" && (
            <FTLModule
              crew={crew}
              flights={flights}
              settings={settings}
              setCrew={setCrew}
              setSyncStatus={setSyncStatus}
              user={user}
              lang={effectiveLang}
              langMode={langMode}
            />
          )}
          {baseTabId === "sales" && (
            <SalesModule
              flights={flights}
              setFlights={setFlights}
              fleet={unifiedFleet}
              crew={crew}
              camoList={unifiedCamo}
              melList={melList}
              users={users}
              roles={roles}
              leave={leave}
              roster={roster}
              standby={standby}
              training={training}
              auditLogs={auditLogs}
              loginHistory={loginHistory}
              settings={settings}
              syncStatus={syncStatus}
              onRefresh={loadData}
              setTab={goTab}
              setSyncStatus={setSyncStatus}
              initialSubTab={
                effectiveTab.includes(".") ? effectiveTab.split(".")[1] : "charter"
              }
              lang={effectiveLang}
              langMode={langMode}
            />
          )}
          {baseTabId === "topManagement" && (
            <TopManagementModule
              flights={flights}
              fleet={unifiedFleet}
              crew={crew}
              camoList={unifiedCamo}
              melList={melList}
              users={users}
              roles={roles}
              leave={leave}
              setLeave={setLeave}
              roster={roster}
              standby={standby}
              training={training}
              auditLogs={auditLogs}
              loginHistory={loginHistory}
              settings={settings}
              syncStatus={syncStatus}
              onRefresh={loadData}
              setTab={goTab}
              setSyncStatus={setSyncStatus}
              initialSubTab={
                effectiveTab.includes(".") ? effectiveTab.split(".")[1] : "executive"
              }
              lang={effectiveLang}
              langMode={langMode}
            />
          )}
          {(baseTabId === "reports" || baseTabId === "charts") && (
            <ReportsModule
              flights={flights}
              setFlights={setFlights}
              reloadFlights={reloadFlights}
              setSyncStatus={setSyncStatus}
              crew={crew}
              fleet={unifiedFleet}
              camoList={unifiedCamo}
              melList={melList}
              roster={roster}
              standby={standby}
              training={training}
              users={users}
              roles={roles}
              leave={leave}
              settings={settings}
              user={user}
              lang={effectiveLang}
              langMode={langMode}
              initialSubTab={
                baseTabId === "charts"
                  ? "charts"
                  : effectiveTab.includes(".")
                  ? effectiveTab.split(".")[1]
                  : "crewHours"
              }
            />
          )}
          {(baseTabId === "roster" ||
            baseTabId === "standby" ||
            baseTabId === "leave") && (
            <RosterModule
              crew={crew}
              roster={roster}
              setRoster={setRoster}
              standby={standby}
              setStandby={setStandby}
              leave={leave}
              setLeave={setLeave}
              flights={flights}
              training={training}
              currentUser={user}
              user={user}
              users={users}
              roles={roles}
              settings={settings}
              setSyncStatus={setSyncStatus}
              initialSubTab={
                baseTabId === "standby"
                  ? "standby"
                  : baseTabId === "leave"
                  ? "leave"
                  : tab.includes(".")
                  ? tab.split(".")[1]
                  : "roster"
              }
              lang={effectiveLang}
              langMode={langMode}
            />
          )}
          {baseTabId === "incidentReports" && (
            <div className="p-2 sm:p-3">
              <ReportsCenter
                mode="page"
                currentUser={user}
                users={users}
                isReportsOfficer={
                  checkPerm(user, "portal.reports_admin") || checkPerm(user, "*")
                }
              />
            </div>
          )}
          {baseTabId === "training" && (
            <TrainingModule
              crew={crew}
              training={training}
              setTraining={setTraining}
              flights={flights}
              fleet={unifiedFleet}
              camoList={unifiedCamo}
              melList={melList}
              users={users}
              roles={roles}
              leave={leave}
              roster={roster}
              standby={standby}
              auditLogs={auditLogs}
              loginHistory={loginHistory}
              settings={settings}
              syncStatus={syncStatus}
              onRefresh={loadData}
              setTab={goTab}
              user={user}
              lang={effectiveLang}
              langMode={langMode}
              setSyncStatus={setSyncStatus}
            />
          )}
          {baseTabId === "tracking" && (
            <FlightFollowingModule
              flights={flights}
              fleet={unifiedFleet}
              lang={effectiveLang}
              langMode={langMode}
              onOpenFlightPlan={() => goTab("loadsheet")}
            />
          )}
          {baseTabId === "fleet" && (
            <Fleet
              fleet={unifiedFleet}
              rawFleet={fleet}
              setFleet={setFleet}
              camoList={camoList}
              setCamoList={setCamoList}
              melList={melList}
              lang={effectiveLang}
              langMode={langMode}
              setSyncStatus={setSyncStatus}
              onOpenSettings={(sub?: string) => goTab(sub ? `settings.${sub}` : "settings")}
            />
          )}
          {baseTabId === "crew" && (
            <Crew
              crew={crew}
              setCrew={setCrew}
              users={users}
              setUsers={setUsers}
              fleet={unifiedFleet}
              companyName={settings.companyName}
              setSyncStatus={setSyncStatus}
              settings={settings}
              lang={effectiveLang}
              langMode={langMode}
              onOpenSettings={(sub?: string) => goTab(sub ? `settings.${sub}` : "settings")}
            />
          )}
          {baseTabId === "camo" && (
            <CAMOModule
              fleet={unifiedFleet}
              rawFleet={fleet}
              setFleet={setFleet}
              camoList={camoList}
              setCamoList={setCamoList}
              unifiedCamo={unifiedCamo}
              melList={melList}
              setMelList={setMelList}
              flights={flights}
              crew={crew}
              users={users}
              roles={roles}
              leave={leave}
              roster={roster}
              standby={standby}
              training={training}
              auditLogs={auditLogs}
              loginHistory={loginHistory}
              settings={settings}
              user={user}
              syncStatus={syncStatus}
              onRefresh={loadData}
              setTab={goTab}
              lang={effectiveLang}
              langMode={langMode}
              setSyncStatus={setSyncStatus}
            />
          )}
          {baseTabId === "permits" && (
            <PermitsLibrary
              user={user}
              setSyncStatus={setSyncStatus}
            />
          )}
          {baseTabId === "forms" && (
            <SettingsModule
              settings={settings}
              setSettings={setSettings}
              lang={langMode}
              users={users}
              setUsers={setUsers}
              roles={roles}
              setRoles={setRoles}
              loginHistory={loginHistory}
              setLoginHistory={setLoginHistory}
              auditLogs={auditLogs}
              setAuditLogs={setAuditLogs}
              crew={crew}
              setCrew={setCrew}
              flights={flights}
              fleet={unifiedFleet}
              rawFleet={fleet}
              setFleet={setFleet}
              camoList={unifiedCamo}
              setCamoList={setCamoList}
              melList={melList}
              leave={leave}
              roster={roster}
              standby={standby}
              training={training}
              setTab={goTab}
              initialSubTab="special-docs"
              setSyncStatus={setSyncStatus}
            />
          )}
          {baseTabId === "catering" && (
            <CateringModule
              flights={flights}
              settings={settings}
              user={user}
              setSyncStatus={setSyncStatus}
              lang={effectiveLang}
              langMode={langMode}
            />
          )}
          {(baseTabId === "groundServices" || baseTabId === "groundServicesDashboard") && (
            <GroundServicesPortalView
              flights={flights}
              setFlights={setFlights}
              reloadFlights={reloadFlights}
              fleet={unifiedFleet}
              settings={settings}
              setSettings={setSettings}
              users={users}
              crew={crew}
              targetUser={user}
              canManage={Boolean(
                checkPerm(user, "portal.ground_services_manage") ||
                checkPerm(user, "portal.operations_manage") ||
                checkPerm(user, "schedule.edit")
              )}
              canViewDashboard={Boolean(
                checkPerm(user, "portal.ground_services_manager") ||
                checkPerm(user, "portal.ground_services_manage") ||
                checkPerm(user, "reports.view_all") ||
                checkPerm(user, "schedule.edit")
              )}
              canReceiveNotify={Boolean(
                checkPerm(user, "portal.ground_services_notify") ||
                checkPerm(user, "portal.ground_services_manager") ||
                checkPerm(user, "portal.ground_services_manage")
              )}
              initialSection={
                baseTabId === "groundServicesDashboard" ||
                checkPerm(user, "portal.ground_services_manager") ||
                checkPerm(user, "portal.ground_services_manage") ||
                checkPerm(user, "reports.view_all") ||
                checkPerm(user, "schedule.edit")
                  ? "dashboard"
                  : "handling"
              }
              THEME={{
                card: "var(--bg-card)",
                surfaceSubtle: "var(--bg-app)",
                borderLight: "var(--border-default)",
                text: "var(--text-primary)",
                textMuted: "var(--text-muted)",
                gradient: "linear-gradient(135deg, #16325c 0%, #0284c7 100%)",
              }}
            />
          )}
          {baseTabId === "journeyLog" && (
            <JourneyLogModule
              flights={flights}
              setFlights={setFlights}
              fleet={unifiedFleet}
              crew={crew}
              settings={settings}
              user={user}
              lang={effectiveLang}
              langMode={langMode}
              setSyncStatus={setSyncStatus}
            />
          )}
          {baseTabId === "loadsheet" && (
            <LoadsheetModule
              fleet={unifiedFleet}
              flights={flights}
              crew={crew}
              settings={settings}
              setSyncStatus={setSyncStatus}
            />
          )}
          {baseTabId === "documents" && (
            <DocumentsModule
              crew={crew}
              users={users}
              fleet={unifiedFleet}
              settings={settings}
              user={user}
              lang={effectiveLang}
              langMode={langMode}
              setSyncStatus={setSyncStatus}
            />
          )}
          {baseTabId === "manuals" && (
            <ManualsModule
              settings={settings}
              companyName={settings.companyName}
              lang={effectiveLang}
              langMode={langMode}
            />
          )}
          {baseTabId === "ai-architect" && (
            <div className="h-[calc(100vh-5.2rem)] min-h-[460px]">
              <AiSystemArchitectTab
                settings={settings}
                setSettings={setSettings}
                user={user}
                setSyncStatus={setSyncStatus}
                setTab={goTab}
                flights={flights}
                crew={crew}
                fleet={unifiedFleet}
                camoList={unifiedCamo}
                melList={melList}
                roster={roster}
                leave={leave}
                training={training}
                users={users}
                roles={roles}
              />
            </div>
          )}
          {baseTabId === "settings" && (
            <SettingsModule
              settings={settings}
              setSettings={setSettings}
              lang={langMode}
              setLang={setLang}
              onChangeLangMode={handleChangeSystemLangMode}
              users={users}
              setUsers={setUsers}
              roles={roles}
              setRoles={setRoles}
              loginHistory={loginHistory}
              setLoginHistory={setLoginHistory}
              auditLogs={auditLogs}
              setAuditLogs={setAuditLogs}
              crew={crew}
              setCrew={setCrew}
              flights={flights}
              fleet={unifiedFleet}
              rawFleet={fleet}
              setFleet={setFleet}
              camoList={unifiedCamo}
              setCamoList={setCamoList}
              melList={melList}
              leave={leave}
              roster={roster}
              standby={standby}
              training={training}
              setTab={goTab}
              initialSubTab={
                effectiveTab.startsWith("settings.")
                  ? effectiveTab.split(".")[1]
                  : undefined
              }
              setSyncStatus={setSyncStatus}
            />
          )}
        </>
    </div>
  );

  const renderSideNav = () => {
    const allTabs = [...primaryTabs, ...moreTabs];
    return (
      <>
        {/* Mobile Header when SideNav is active */}
        <header
          className="md:hidden sticky top-0 z-40 px-3 py-2 flex items-center justify-between border-b shadow-sm"
          style={{
            backgroundColor: "var(--bg-sidebar)",
            borderColor: "var(--border-default)",
          }}
        >
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDrawerOpen(true)}
              className="p-2 rounded-lg"
              style={{
                backgroundColor: "var(--bg-app)",
                color: "var(--text-primary)",
              }}
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span
              className="font-black text-base tracking-wider font-mono"
              style={{ color: "var(--text-primary)" }}
            >
              {operatorCode}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {canSwitchBetweenSystems && (
              <button
                type="button"
                onClick={() => switchInterfaceMode("portal")}
                className="p-2 rounded-lg bg-sky-600 text-white hover:bg-sky-700 transition"
                title={lbl("كرو بورتال", "Crew Portal")}
                aria-label={lbl("كرو بورتال", "Crew Portal")}
              >
                <Smartphone className="w-4 h-4" />
              </button>
            )}
            <PWAInstallButton settings={settings} />
            <AlertsPanel
              crew={crew}
              users={users}
              fleet={unifiedFleet}
              lang={effectiveLang}
              notifPerm={notifPerm}
              onTogglePush={handleToggleOrTestPush}
            />
            {checkPerm(user, "ai.view") && (
              <button
                onClick={() => goTab("ai-architect")}
                className={`p-2 rounded-lg transition ${
                  effectiveTab === "ai-architect"
                    ? "ring-2 ring-sky-500 shadow-sm"
                    : ""
                }`}
                style={{
                  backgroundColor:
                    effectiveTab === "ai-architect"
                      ? "var(--bg-card)"
                      : "var(--bg-app)",
                  color:
                    effectiveTab === "ai-architect"
                      ? "var(--brand-primary)"
                      : "var(--text-muted)",
                }}
                title={lbl("الذكاء الاصطناعي", "AI Assistant")}
                aria-label={lbl("الذكاء الاصطناعي", "AI Assistant")}
              >
                <Sparkles className="w-4 h-4" />
              </button>
            )}
            {checkPerm(user, "settings.view") && (
              <button
                onClick={() => goTab("settings")}
                className={`p-2 rounded-lg transition ${
                  effectiveTab === "settings"
                    ? "ring-2 ring-blue-500 shadow-sm"
                    : ""
                }`}
                style={{
                  backgroundColor:
                    effectiveTab === "settings"
                      ? "var(--bg-card)"
                      : "var(--bg-app)",
                  color:
                    effectiveTab === "settings"
                      ? "var(--brand-primary)"
                      : "var(--text-muted)",
                }}
                title={lbl("الإعدادات", "Settings")}
                aria-label={lbl("الإعدادات", "Settings")}
              >
                <Settings className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => setThemePopoverOpen((v) => !v)}
              className="p-2 rounded-lg transition flex items-center gap-1"
              style={{
                backgroundColor: "var(--bg-app)",
                color: "var(--brand-primary)",
              }}
              title={lbl("تغيير الثيم والمظهر", "Switch Theme & Mode")}
            >
              <Palette className="w-4 h-4" />
            </button>
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-lg transition"
              style={{
                backgroundColor: "var(--bg-app)",
                color: "var(--text-muted)",
              }}
            >
              {darkMode ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        <aside
          className="hidden md:flex fixed inset-y-0 start-0 z-40 w-52 flex-col shadow-xl border-e"
          style={{
            backgroundColor: "var(--bg-sidebar)",
            borderColor: "var(--border-default)",
          }}
        >
          <button
            type="button"
            onClick={() => goTab(defaultOccTab)}
            className="w-full p-2.5 flex items-center gap-2 border-b flex-shrink-0 text-start hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
            style={{ borderColor: "var(--border-default)" }}
            title={lbl("الانتقال للقسم الافتراضي", "Go to Default Section")}
          >
            {logoDisplayUrl ? (
              <img
                src={logoDisplayUrl}
                alt="logo"
                className="w-7 h-7 rounded-md object-contain bg-white p-0.5"
              />
            ) : (
              <div
                className="w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0"
                style={{ background: "var(--brand-gradient)" }}
              >
                <Plane className="w-3.5 h-3.5 text-white" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div
                className="font-black text-sm font-mono tracking-widest truncate"
                style={{ color: "var(--text-primary)" }}
              >
                {operatorCode}
              </div>
              <div
                className="text-[10px] truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {lbl(settings.companyNameAr, settings.companyName)}
              </div>
            </div>
          </button>

          <nav className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
            {primaryTabs.map(({ id, icon: Icon, label_en, label_ar }) => {
              const isActive = isNavTabActive(id);
              return (
                <button
                  key={id}
                  onClick={() => goTab(id)}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-bold transition text-start"
                  style={
                    isActive
                      ? { background: "var(--brand-gradient)", color: "white" }
                      : { color: "var(--text-muted)" }
                  }
                >
                  <div
                    className="w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0"
                    style={{
                      backgroundColor: isActive
                        ? "rgba(255,255,255,0.2)"
                        : "var(--bg-app)",
                    }}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <span className="truncate">
                    {lbl(label_ar, label_en)}
                  </span>
                </button>
              );
            })}

            {customMenus.map((cMenu) => {
              const menuTabs = customMenuTabsMap[cMenu.id] || [];
              if (menuTabs.length === 0) return null;
              const MenuIcon = getMenuIcon(cMenu.icon);
              return (
                <div key={cMenu.id} className="pt-1.5">
                  <div
                    className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <MenuIcon className="w-3 h-3" />
                    <span className="truncate">
                      {lbl(cMenu.label_ar, cMenu.label_en)}
                    </span>
                  </div>
                  <div className="space-y-0.5 mt-0.5">
                    {menuTabs.map(({ id, icon: Icon, label_en, label_ar }) => {
                      const isActive = isNavTabActive(id);
                      return (
                        <button
                          key={id}
                          onClick={() => goTab(id)}
                          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-bold transition text-start"
                          style={
                            isActive
                              ? {
                                  background: "var(--brand-gradient)",
                                  color: "white",
                                }
                              : { color: "var(--text-muted)" }
                          }
                        >
                          <div
                            className="w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0"
                            style={{
                              backgroundColor: isActive
                                ? "rgba(255,255,255,0.2)"
                                : "var(--bg-app)",
                            }}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <span className="truncate">
                            {lbl(label_ar, label_en)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {moreTabs.length > 0 && (() => {
              const MoreIcon = getMenuIcon(moreMenuConfig?.icon || "MoreHorizontal");
              const moreTitle = lbl(
                moreMenuConfig?.label_ar || "المزيد",
                moreMenuConfig?.label_en || "More"
              );
              return (
              <div className="pt-1.5">
                <div
                  className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  <MoreIcon className="w-3 h-3" />
                  <span>{moreTitle}</span>
                </div>
                <div className="space-y-0.5 mt-0.5">
                  {moreTabs.map(({ id, icon: Icon, label_en, label_ar }) => {
                    const isActive = isNavTabActive(id);
                    return (
                      <button
                        key={id}
                        onClick={() => goTab(id)}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-bold transition text-start"
                        style={
                          isActive
                            ? {
                                background: "var(--brand-gradient)",
                                color: "white",
                              }
                            : { color: "var(--text-muted)" }
                        }
                      >
                        <div
                          className="w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0"
                          style={{
                            backgroundColor: isActive
                              ? "rgba(255,255,255,0.2)"
                              : "var(--bg-app)",
                          }}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <span className="truncate">
                          {lbl(label_ar, label_en)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              );
            })()}
          </nav>

          <div
            className="p-2 border-t flex-shrink-0 space-y-1.5"
            style={{ borderColor: "var(--border-default)" }}
          >
            <div className="flex justify-center">
              <LiveClock />
            </div>

            <div className="flex items-center gap-1 w-full">
              <button
                onClick={() => setViewingProfile(user)}
                className="flex-1 min-w-0 flex items-center gap-1.5 px-1.5 py-1 rounded-md transition hover:bg-slate-100 dark:hover:bg-slate-700/60"
                title={lbl("عرض الملف الشخصي", "View profile")}
              >
                <User
                  className="w-3.5 h-3.5 flex-shrink-0"
                  style={{ color: "var(--brand-primary)" }}
                />
                <span
                  className="flex-1 text-[11px] font-bold text-start truncate"
                  style={{ color: "var(--text-primary)" }}
                >
                  {displayName}
                </span>
                <span
                  className="px-1 py-0.5 rounded text-[9px] font-mono border shrink-0"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    color: "var(--brand-primary)",
                    borderColor: "var(--border-default)",
                  }}
                >
                  {operatorCode}
                </span>
              </button>

              {checkPerm(user, "ai.view") && (
                <button
                  onClick={() => goTab("ai-architect")}
                  className={`p-1.5 rounded-md transition shrink-0 ${
                    effectiveTab === "ai-architect"
                      ? "ring-2 ring-sky-500 shadow-sm"
                      : "hover:bg-slate-100 dark:hover:bg-slate-700/60"
                  }`}
                  style={{
                    backgroundColor:
                      effectiveTab === "ai-architect"
                        ? "var(--bg-app)"
                        : "transparent",
                    color:
                      effectiveTab === "ai-architect"
                        ? "var(--brand-primary)"
                        : "var(--text-muted)",
                  }}
                  title={lbl("الذكاء الاصطناعي", "AI Assistant")}
                  aria-label={lbl("الذكاء الاصطناعي", "AI Assistant")}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                </button>
              )}

              {checkPerm(user, "settings.view") && (
                <button
                  onClick={() => goTab("settings")}
                  className={`p-1.5 rounded-md transition shrink-0 ${
                    effectiveTab === "settings"
                      ? "ring-2 ring-blue-500 shadow-sm"
                      : "hover:bg-slate-100 dark:hover:bg-slate-700/60"
                  }`}
                  style={{
                    backgroundColor:
                      effectiveTab === "settings"
                        ? "var(--bg-app)"
                        : "transparent",
                    color:
                      effectiveTab === "settings"
                        ? "var(--brand-primary)"
                        : "var(--text-muted)",
                  }}
                  title={lbl("الإعدادات", "Settings")}
                  aria-label={lbl("الإعدادات", "Settings")}
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                onClick={() => setAirportDirectoryOpen(true)}
                className="p-1.5 rounded-md transition shrink-0 hover:bg-slate-100 dark:hover:bg-slate-700/60"
                style={{
                  backgroundColor: "transparent",
                  color: "var(--brand-primary)",
                }}
                title={lbl("دليل المطارات", "Airport Directory")}
                aria-label={lbl("دليل المطارات", "Airport Directory")}
              >
                <Compass className="w-3.5 h-3.5" />
              </button>
            </div>

            {canSwitchBetweenSystems && (
              <button
                type="button"
                onClick={() => switchInterfaceMode("portal")}
                className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold transition whitespace-nowrap"
              >
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                <span>{lbl("فتح نظام كرو بورتال", "Open Crew Portal")}</span>
              </button>
            )}

            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1">
                <PWAInstallButton settings={settings} />
                <AlertsPanel
                  crew={crew}
                  users={users}
                  fleet={unifiedFleet}
                  lang={effectiveLang}
                  notifPerm={notifPerm}
                  onTogglePush={handleToggleOrTestPush}
                />
                <button
                  onClick={() => setThemePopoverOpen((v) => !v)}
                  className="p-1.5 rounded-lg transition"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    color: "var(--brand-primary)",
                  }}
                  title={lbl("تغيير الثيم والمظهر", "Switch Theme & Mode")}
                >
                  <Palette className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setDarkMode(!darkMode)}
                  className="p-1.5 rounded-lg transition"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    color: "var(--text-muted)",
                  }}
                >
                  {darkMode ? (
                    <Sun className="w-4 h-4" />
                  ) : (
                    <Moon className="w-4 h-4" />
                  )}
                </button>
              </div>
              <button
                onClick={handleLogout}
                className="p-1.5 rounded-lg bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 transition"
                title="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </aside>
      </>
    );
  };

  const renderThemePopoverPanel = (extraClass = "end-0 mt-1.5") => (
    <div
      className={`absolute top-full ${extraClass} w-80 sm:w-96 rounded-xl shadow-2xl border overflow-hidden z-[60] font-sans`}
      style={{
        backgroundColor: "var(--bg-card)",
        borderColor: "var(--border-default)",
        color: "var(--text-primary)",
      }}
    >
      {/* Header + Light/Dark Segmented Mode */}
      <div
        className="px-3 py-2 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: "var(--bg-app)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Palette className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--brand-primary)" }} />
          <span className="text-xs font-extrabold truncate">
            {lbl("مظهر المنظومة", "System Theme")}
          </span>
        </div>

        <div
          className="inline-flex items-center rounded-lg p-0.5 border shrink-0"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-default)",
          }}
        >
          <button
            type="button"
            onClick={() => setDarkMode(false)}
            className={`px-2 py-0.5 rounded-md text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
              !darkMode ? "text-white shadow-2xs" : "opacity-70 hover:opacity-100"
            }`}
            style={!darkMode ? { backgroundColor: "var(--brand-primary)" } : undefined}
          >
            <Sun className="w-3 h-3" />
            <span>{lbl("نهاري", "Light")}</span>
          </button>
          <button
            type="button"
            onClick={() => setDarkMode(true)}
            className={`px-2 py-0.5 rounded-md text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
              darkMode ? "text-white shadow-2xs" : "opacity-70 hover:opacity-100"
            }`}
            style={darkMode ? { backgroundColor: "var(--brand-primary)" } : undefined}
          >
            <Moon className="w-3 h-3" />
            <span>{lbl("ليلي", "Dark")}</span>
          </button>
        </div>
      </div>

      {/* Compact 2-Col Theme Swatch Grid */}
      <div className="p-2 max-h-80 overflow-y-auto grid grid-cols-2 gap-1.5">
        {uniqueGlobalThemes.map((thm) => {
          const isSel = activeGlobalTheme?.id === thm.id;
          const swatchBar = thm.vars?.["--bg-topbar"] || thm.preview;
          return (
            <button
              key={thm.id}
              type="button"
              onClick={() => {
                handleSelectGlobalTheme(thm.id);
              }}
              className="flex items-center gap-2 p-1.5 rounded-lg border text-start transition cursor-pointer hover:opacity-95"
              style={{
                backgroundColor: isSel ? "var(--bg-app)" : "transparent",
                borderColor: isSel ? "var(--brand-primary)" : "var(--border-default)",
                boxShadow: isSel ? "0 0 0 1px var(--brand-primary)" : undefined,
              }}
            >
              <div
                className="w-6 h-6 rounded-md shrink-0 border flex items-center justify-center overflow-hidden relative"
                style={{
                  backgroundColor: swatchBar,
                  borderColor: "rgba(255,255,255,0.2)",
                }}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/80"
                  style={{ backgroundColor: thm.preview }}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold truncate leading-tight">
                  {lbl(thm.nameAr, thm.name)}
                </div>
                <div className="text-[9.5px] truncate opacity-65">
                  {thm.badge || thm.name}
                </div>
              </div>
              {isSel && (
                <Check className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--brand-primary)" }} />
              )}
            </button>
          );
        })}
      </div>

      {/* Footer Link to Appearance Settings */}
      {checkPerm(user, "settings.view") && (
        <div
          className="px-2.5 py-1.5 border-t flex items-center justify-between text-[11px]"
          style={{
            backgroundColor: "var(--bg-app)",
            borderColor: "var(--border-default)",
          }}
        >
          <span className="truncate opacity-75">
            {lbl(activeGlobalTheme?.nameAr, activeGlobalTheme?.name)}
          </span>
          <button
            type="button"
            onClick={() => {
              setThemePopoverOpen(false);
              goTab("settings.appearance");
            }}
            className="font-bold hover:underline shrink-0 cursor-pointer"
            style={{ color: "var(--brand-primary)" }}
          >
            {lbl("تخصيص المظهر ←", "Appearance Settings")}
          </button>
        </div>
      )}
    </div>
  );

  const renderTopHeader = () => (
    <header
      className="sticky top-0 z-40 text-white shadow-md select-none border-b transition-colors duration-200"
      style={{
        backgroundColor: "var(--bg-topbar, #1b365d)",
        borderColor: "var(--border-topbar, #142947)",
      }}
    >
      <div className="px-3 py-0 flex items-center justify-between gap-2 h-9">
        {/* Left Side: Mobile Menu + Logo + Nav Tabs */}
        <div className="flex items-center gap-2 h-full min-w-0">
          <button
            onClick={() => setDrawerOpen(true)}
            className="md:hidden p-1 rounded hover:bg-white/10 text-white"
            aria-label="Open menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          {/* Logo / Operator Button */}
          <button
            type="button"
            onClick={() => goTab(defaultOccTab)}
            className="flex items-center gap-1.5 shrink-0 px-1 py-0.5 rounded hover:bg-white/10 transition cursor-pointer"
            title={lbl("الانتقال للقسم الافتراضي", "Open Default Section")}
          >
            {logoDisplayUrl ? (
              <img src={logoDisplayUrl} alt="logo" className="w-5 h-5 rounded object-contain bg-white" />
            ) : (
              <div className="w-5 h-5 rounded bg-sky-500/20 text-sky-300 flex items-center justify-center font-bold text-xs">
                <Plane className="w-3.5 h-3.5 text-sky-300" />
              </div>
            )}
          </button>

          {/* Nav Tabs (SALES, OPS, CREW, MX, REPORTS...) */}
          <nav className="hidden md:flex items-center h-full">
            {unifiedTopNavItems.map((item) => {
              if (item.kind === "tab" && item.tab) {
                const { id, icon: Icon, label_en, label_ar } = item.tab;
                const isActive = isNavTabActive(id);
                const customLabel = settings?.customTabLabels?.[id];
                const label = lbl(
                  customLabel?.ar || label_ar,
                  customLabel?.en || label_en
                ).toUpperCase();

                return (
                  <button
                    key={`nav_tab_${id}`}
                    onClick={() => goTab(id)}
                    className={`h-full px-3 text-[11px] font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 border-t-2 whitespace-nowrap ${
                      isActive
                        ? "text-white shadow-xs"
                        : "border-transparent text-slate-300 hover:text-white hover:bg-white/5"
                    }`}
                    style={
                      isActive
                        ? {
                            borderTopColor: "var(--brand-accent, #84cc16)",
                            backgroundColor: "var(--bg-topbar-active, #162d4e)",
                          }
                        : undefined
                    }
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              }

              if (item.kind === "menu" && item.menu && item.tabs) {
                const cMenu = item.menu;
                const tabsInMenu = item.tabs;
                const isMenuOpen = openMenuId === cMenu.id;
                const hasActiveChild = tabsInMenu.some((t) => isNavTabActive(t.id));
                const MenuIcon = getMenuIcon(cMenu.icon);
                const menuLabel = lbl(cMenu.label_ar, cMenu.label_en).toUpperCase();
                const isOccMenu = /\bocc\b|اوس\s*سي|أو\s*سي\s*سي/i.test(
                  `${cMenu.label_en || ""} ${cMenu.label_ar || ""}`
                );
                const rawMenuDefault = cMenu.defaultTab;
                const explicitTabObj =
                  rawMenuDefault && rawMenuDefault !== "none"
                    ? ALL_TABS_CONFIG.find((t) => t.id === rawMenuDefault && hasTabPerm(t.perm))
                    : null;
                const resolvedMenuDefaultTab =
                  rawMenuDefault === "none"
                    ? ""
                    : explicitTabObj
                    ? explicitTabObj.id
                    : isOccMenu
                    ? defaultOccTab
                    : "";

                return (
                  <div key={`nav_menu_${cMenu.id}`} className="relative h-full" data-nav-dropdown>
                    <button
                      onClick={() => {
                        if (resolvedMenuDefaultTab) {
                          if (!isNavTabActive(resolvedMenuDefaultTab)) {
                            goTab(resolvedMenuDefaultTab);
                          } else {
                            toggleMenu(cMenu.id);
                          }
                        } else {
                          toggleMenu(cMenu.id);
                        }
                      }}
                      className={`h-full px-3 text-[11px] font-bold uppercase tracking-wider transition border-t-2 flex items-center gap-1.5 whitespace-nowrap ${
                        hasActiveChild || (resolvedMenuDefaultTab && isNavTabActive(resolvedMenuDefaultTab))
                          ? "text-white"
                          : "border-transparent text-slate-300 hover:text-white hover:bg-white/5"
                      }`}
                      style={
                        hasActiveChild || (resolvedMenuDefaultTab && isNavTabActive(resolvedMenuDefaultTab))
                          ? {
                              borderTopColor: "var(--brand-accent, #84cc16)",
                              backgroundColor: "var(--bg-topbar-active, #162d4e)",
                            }
                          : undefined
                      }
                    >
                      <MenuIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{menuLabel}</span>
                      <span
                        role="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleMenu(cMenu.id);
                        }}
                        className="p-0.5 rounded hover:bg-white/20 transition"
                        title={lbl("عرض القائمة", "Toggle menu")}
                      >
                        <ChevronDown className={`w-3 h-3 transition-transform ${isMenuOpen ? "rotate-180" : ""}`} />
                      </span>
                    </button>
                    {isMenuOpen && (
                      <div
                        className="absolute top-full start-0 mt-0.5 w-60 rounded-md shadow-xl border overflow-hidden z-50 py-1"
                        style={{
                          backgroundColor: "var(--bg-topbar, #1b365d)",
                          borderColor: "var(--border-topbar, #334155)",
                        }}
                      >
                        {tabsInMenu.map(({ id, icon: Icon, label_en, label_ar }) => {
                          const isItemActive = isNavTabActive(id);
                          return (
                            <button
                              key={id}
                              onClick={() => goTab(id)}
                              className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-start transition ${
                                isItemActive ? "text-white font-bold" : "text-slate-200 hover:bg-white/10"
                              }`}
                              style={
                                isItemActive
                                  ? { backgroundColor: "var(--brand-primary)" }
                                  : undefined
                              }
                            >
                              <Icon className="w-3.5 h-3.5 shrink-0" />
                              <span>{lbl(label_ar, label_en)}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              if (item.kind === "more" && item.tabs && item.tabs.length > 0) {
                const tabsInMore = item.tabs;
                const isMoreOpen = openMenuId === "more";
                const hasActiveMoreChild = tabsInMore.some((t) => isNavTabActive(t.id));
                const MoreIcon = getMenuIcon(moreMenuConfig?.icon || "MoreHorizontal");
                const moreLabel = lbl(
                  moreMenuConfig?.label_ar || "المزيد",
                  moreMenuConfig?.label_en || "More"
                ).toUpperCase();

                return (
                  <div key="nav_more_dropdown" className="relative h-full" data-nav-dropdown>
                    <button
                      onClick={() => toggleMenu("more")}
                      className={`h-full px-3 text-[11px] font-bold uppercase tracking-wider transition border-t-2 flex items-center gap-1.5 whitespace-nowrap ${
                        hasActiveMoreChild
                          ? "text-white"
                          : "border-transparent text-slate-300 hover:text-white hover:bg-white/5"
                      }`}
                      style={
                        hasActiveMoreChild
                          ? {
                              borderTopColor: "var(--brand-accent, #84cc16)",
                              backgroundColor: "var(--bg-topbar-active, #162d4e)",
                            }
                          : undefined
                      }
                    >
                      <MoreIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{moreLabel}</span>
                      <ChevronDown className={`w-3 h-3 transition-transform ${isMoreOpen ? "rotate-180" : ""}`} />
                    </button>
                    {isMoreOpen && (
                      <div
                        className="absolute top-full start-0 mt-0.5 w-60 rounded-md shadow-xl border overflow-hidden z-50 py-1 max-h-[75vh] overflow-y-auto"
                        style={{
                          backgroundColor: "var(--bg-topbar, #1b365d)",
                          borderColor: "var(--border-topbar, #334155)",
                        }}
                      >
                        {tabsInMore.map(({ id, icon: Icon, label_en, label_ar }) => {
                          const isItemActive = isNavTabActive(id);
                          return (
                            <button
                              key={id}
                              onClick={() => goTab(id)}
                              className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-start transition ${
                                isItemActive ? "text-white font-bold" : "text-slate-200 hover:bg-white/10"
                              }`}
                              style={
                                isItemActive
                                  ? { backgroundColor: "var(--brand-primary)" }
                                  : undefined
                              }
                            >
                              <Icon className="w-3.5 h-3.5 shrink-0" />
                              <span>{lbl(label_ar, label_en)}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              return null;
            })}
          </nav>
        </div>

        {/* Right Side: Tools + User Profile + AOC + Power */}
        <div className="flex items-center gap-1.5 text-xs h-full shrink-0">
          {(() => {
            const rptDisplayMode = settings?.reportsDisplayMode || "header_icon";
            const rptEnabled = settings?.reportsEnabled !== false;
            const rptPlacement = settings?.reportsPlacement || "both";
            const rptAllowedInHeader =
              Boolean(user) &&
              rptEnabled &&
              rptDisplayMode !== "tab" &&
              rptPlacement !== "crew_portal" &&
              rptPlacement !== "hidden";

            const enabledTools = headerToolsItems.filter((t) => {
              if (t.id === "incident_reports") return rptAllowedInHeader && t.enabled !== false;
              return t.enabled !== false;
            });

            // Override incident_reports direct vs menu placement from Reports Settings
            const isToolDirect = (t: any) => {
              if (t.id === "incident_reports") return rptDisplayMode === "header_icon";
              return t.showDirect !== false;
            };

            const directTools = headerToolsLayout === "all_menu"
              ? []
              : enabledTools.filter(isToolDirect);

            const menuTools = headerToolsLayout === "all_menu"
              ? enabledTools
              : enabledTools.filter((t) => !isToolDirect(t));

            const renderToolIcon = (tool: any, isMenu = false) => {
              if (tool.id === "ai_architect") {
                if (!checkPerm(user, "ai.view")) return null;
                return isMenu ? (
                  <button
                    key="ai_architect"
                    onClick={() => {
                      goTab("ai-architect");
                      setHeaderToolsMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition text-start"
                  >
                    <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>{lbl("الذكاء الاصطناعي", "AI Assistant")}</span>
                  </button>
                ) : (
                  <button
                    key="ai_architect"
                    onClick={() => goTab("ai-architect")}
                    className={`p-1 rounded transition ${
                      baseTabId === "ai-architect"
                        ? "bg-white/20 text-amber-300"
                        : "hover:bg-white/10 text-amber-300"
                    }`}
                    title={lbl("الذكاء الاصطناعي", "AI Assistant")}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>
                );
              }

              if (tool.id === "airports") {
                return isMenu ? (
                  <button
                    key="airports"
                    onClick={() => {
                      setAirportDirectoryOpen(true);
                      setHeaderToolsMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition text-start"
                  >
                    <Compass className="w-4 h-4 text-sky-400 shrink-0" />
                    <span>{lbl("دليل المطارات", "Airport Directory")}</span>
                  </button>
                ) : (
                  <button
                    key="airports"
                    onClick={() => setAirportDirectoryOpen(true)}
                    className="p-1 rounded hover:bg-white/10 text-slate-200 transition"
                    title={lbl("دليل المطارات", "Airport Directory")}
                  >
                    <Compass className="w-3.5 h-3.5 text-sky-300" />
                  </button>
                );
              }

              if (tool.id === "settings") {
                if (!checkPerm(user, "settings.view")) return null;
                return isMenu ? (
                  <button
                    key="settings"
                    onClick={() => {
                      goTab("settings");
                      setHeaderToolsMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition text-start"
                  >
                    <Settings className="w-4 h-4 text-slate-300 shrink-0" />
                    <span>{lbl("الإعدادات", "Settings")}</span>
                  </button>
                ) : (
                  <button
                    key="settings"
                    onClick={() => goTab("settings")}
                    className="p-1 rounded hover:bg-white/10 text-slate-200 transition"
                    title={lbl("الإعدادات", "Settings")}
                  >
                    <Settings className="w-3.5 h-3.5 text-slate-300" />
                  </button>
                );
              }

              if (tool.id === "notifications") {
                return isMenu ? (
                  <button
                    key="notifications"
                    onClick={() => {
                      setAlertsMenuOpen(true);
                      setHeaderToolsMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition text-start"
                  >
                    <Bell className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>{lbl("التنبيهات والإشعارات", "Notifications & Alerts")}</span>
                  </button>
                ) : (
                  <AlertsPanel
                    key="notifications"
                    variant="topbar"
                    crew={crew}
                    users={users}
                    fleet={unifiedFleet}
                    lang={effectiveLang}
                    notifPerm={notifPerm}
                    onTogglePush={handleToggleOrTestPush}
                  />
                );
              }

              if (tool.id === "messages") {
                const msgEnabled = settings?.messagesEnabled !== false;
                const msgPlacement = settings?.messagesPlacement || "both";
                const msgHeaderOk = settings?.messagesHeaderIcon !== false;
                const isMsgAdmin =
                  checkPerm(user, "portal.messages_admin") || checkPerm(user, "*");
                if (!user || !msgEnabled || !msgHeaderOk || msgPlacement === "crew_portal" || msgPlacement === "hidden") {
                  return null;
                }
                const unreadMsgs = getUnreadMessagesCount(sysMessages, user, isMsgAdmin);
                return isMenu ? (
                  <button
                    key="messages"
                    onClick={() => {
                      setMessagesModalOpen(true);
                      setHeaderToolsMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2.5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition text-start"
                  >
                    <span className="flex items-center gap-2.5">
                      <Mail className="w-4 h-4 text-sky-400 shrink-0" />
                      <span>{lbl("الرسائل", "Messages")}</span>
                    </span>
                    {unreadMsgs > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono">
                        {unreadMsgs}
                      </span>
                    )}
                  </button>
                ) : (
                  <button
                    key="messages"
                    onClick={() => setMessagesModalOpen(true)}
                    className="p-1 rounded hover:bg-white/10 text-slate-200 transition relative"
                    title={lbl("الرسائل", "Messages")}
                    aria-label="Messages"
                  >
                    <Mail className="w-3.5 h-3.5 text-sky-300" />
                    {unreadMsgs > 0 && (
                      <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[9px] min-w-[14px] h-[14px] px-0.5 rounded-full flex items-center justify-center font-bold font-mono leading-none">
                        {unreadMsgs}
                      </span>
                    )}
                  </button>
                );
              }

              if (tool.id === "incident_reports") {
                const isRptOfficer =
                  checkPerm(user, "portal.reports_admin") || checkPerm(user, "*");
                const newRpts = isRptOfficer ? getNewIncidentReportsCount(sysIncidentReports) : 0;
                return isMenu ? (
                  <button
                    key="incident_reports"
                    onClick={() => {
                      setReportsModalOpen(true);
                      setHeaderToolsMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2.5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition text-start"
                  >
                    <span className="flex items-center gap-2.5">
                      <Flag className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{lbl("التبليغات", "Reports")}</span>
                    </span>
                    {newRpts > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono">
                        {newRpts}
                      </span>
                    )}
                  </button>
                ) : (
                  <button
                    key="incident_reports"
                    onClick={() => setReportsModalOpen(true)}
                    className="p-1 rounded hover:bg-white/10 text-slate-200 transition relative"
                    title={lbl("التبليغات", "Reports")}
                    aria-label="Reports"
                  >
                    <Flag className="w-3.5 h-3.5 text-rose-400" />
                    {newRpts > 0 && (
                      <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[9px] min-w-[14px] h-[14px] px-0.5 rounded-full flex items-center justify-center font-bold font-mono leading-none">
                        {newRpts}
                      </span>
                    )}
                  </button>
                );
              }

              if (tool.id === "directory") {
                return isMenu ? (
                  <button
                    key="directory"
                    onClick={() => {
                      setDirectoryOpen(true);
                      setHeaderToolsMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition text-start"
                  >
                    <PhoneCall className="w-4 h-4 text-slate-300 shrink-0" />
                    <span>{lbl("دليل هواتف العمليات", "Operational Directory")}</span>
                  </button>
                ) : (
                  <button
                    key="directory"
                    onClick={() => setDirectoryOpen(true)}
                    className="p-1 rounded hover:bg-white/10 text-slate-200 transition"
                    title={lbl("دليل هواتف العمليات", "Operational Directory")}
                  >
                    <PhoneCall className="w-3.5 h-3.5 text-slate-300" />
                  </button>
                );
              }

              if (tool.id === "theme") {
                return isMenu ? (
                  <button
                    key="theme"
                    onClick={() => {
                      setHeaderToolsMenuOpen(false);
                      setThemePopoverOpen(true);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition text-start"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Palette className="w-4 h-4 shrink-0" style={{ color: activeGlobalTheme?.preview || "#38bdf8" }} />
                      <span className="truncate">{lbl("المظهر والثيمات", "Themes & Mode")}</span>
                    </span>
                    <span
                      className="w-3 h-3 rounded-full border border-white/60 shrink-0"
                      style={{ backgroundColor: activeGlobalTheme?.preview || "#38bdf8" }}
                    />
                  </button>
                ) : (
                  <div key="theme" className="relative" ref={themePopoverRef}>
                    <button
                      type="button"
                      onClick={() => setThemePopoverOpen((v) => !v)}
                      className={`px-1.5 py-1 rounded flex items-center gap-1.5 transition cursor-pointer ${
                        themePopoverOpen ? "bg-white/20 text-white" : "hover:bg-white/10 text-slate-100"
                      }`}
                      title={lbl(
                        `الثيم الحالي: ${activeGlobalTheme?.nameAr || activeGlobalThemeId}`,
                        `Theme: ${activeGlobalTheme?.name || activeGlobalThemeId}`
                      )}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-white/80 shrink-0"
                        style={{ backgroundColor: activeGlobalTheme?.preview || "#38bdf8" }}
                      />
                      <Palette className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden lg:inline text-[10.5px] font-bold max-w-[96px] truncate">
                        {lbl(activeGlobalTheme?.nameAr, activeGlobalTheme?.name)}
                      </span>
                      <ChevronDown className={`w-3 h-3 opacity-75 transition-transform ${themePopoverOpen ? "rotate-180" : ""}`} />
                    </button>
                    {themePopoverOpen && renderThemePopoverPanel("end-0 mt-1.5")}
                  </div>
                );
              }

              return null;
            };

            return (
              <div className="flex items-center gap-1">
                {/* Direct Tools rendered on header bar */}
                {directTools.map((t) => renderToolIcon(t, false))}

                {/* Grouped 3-Bars Menu for remaining tools */}
                {menuTools.length > 0 && (
                  <div className="relative" ref={headerToolsRef}>
                    <button
                      onClick={() => setHeaderToolsMenuOpen(!headerToolsMenuOpen)}
                      className="p-1 rounded hover:bg-white/10 text-slate-200 flex items-center gap-1 transition"
                      title={lbl("القائمة المجمعة", "Grouped Menu")}
                    >
                      <Menu className="w-4 h-4 text-sky-300" />
                    </button>

                    {headerToolsMenuOpen && (
                      <div
                        className="absolute top-full end-0 mt-1 w-56 rounded-xl shadow-2xl border overflow-hidden z-50 py-1.5 animate-in fade-in zoom-in-95 duration-100 font-sans"
                        style={{
                          backgroundColor: "var(--bg-topbar, #1b365d)",
                          borderColor: "var(--border-topbar, #334155)",
                        }}
                      >
                        {menuTools.map((t) => renderToolIcon(t, true))}
                      </div>
                    )}
                    {themePopoverOpen && !directTools.some((t) => t.id === "theme") && (
                      <div ref={themePopoverRef}>
                        {renderThemePopoverPanel("end-0 mt-1.5")}
                      </div>
                    )}

                    {/* Modal-free dropdown anchor when Notifications opened from 3-bars menu */}
                    <AlertsPanel
                      variant="topbar"
                      hiddenTrigger
                      externalOpen={alertsMenuOpen}
                      onExternalClose={() => setAlertsMenuOpen(false)}
                      crew={crew}
                      users={users}
                      fleet={unifiedFleet}
                      lang={effectiveLang}
                      notifPerm={notifPerm}
                      onTogglePush={handleToggleOrTestPush}
                    />
                  </div>
                )}
              </div>
            );
          })()}

          <span className="opacity-30">|</span>

          {canSwitchBetweenSystems && (
            <button
              type="button"
              onClick={() => switchInterfaceMode("portal")}
              className="flex items-center gap-1 px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-bold text-[11px] transition whitespace-nowrap shrink-0"
              title={lbl("التبديل إلى نظام كرو بورتال", "Switch to Crew Portal")}
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {lbl("كرو بورتال", "Crew Portal")}
              </span>
            </button>
          )}

          {/* User Display Name */}
          <button
            onClick={() => setViewingProfile(user)}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-white/10 text-white font-bold text-xs"
          >
            <User className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline font-mono text-[11px] uppercase tracking-tight">{displayName}</span>
          </button>

          {/* AOC / OCC Code Badge */}
          <button
            type="button"
            onClick={() => goTab(defaultOccTab)}
            className="px-1.5 py-0.5 rounded bg-sky-900/80 hover:bg-sky-800 border border-sky-600/50 text-[10px] font-mono font-bold text-sky-200 transition cursor-pointer"
            title={lbl("الانتقال للقسم الافتراضي", "Open Default Section")}
          >
            {operatorCode}
          </button>

          {/* Power / Logout */}
          <button
            onClick={handleLogout}
            className="p-1 rounded hover:bg-rose-600/30 text-rose-300 hover:text-rose-100 transition"
            title="Logout"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );

  return (
    <div
      className="h-screen flex flex-col overflow-hidden theme-transition aero-compact"
      style={{ backgroundColor: "var(--bg-app)", color: "var(--text-primary)" }}
      dir={t.dir}
    >
      <DialogHost />
      <OfflineIndicator />
      <SoundNotifications />
      <PhoneDirectoryModal
        isOpen={directoryOpen}
        onClose={() => setDirectoryOpen(false)}
        crew={crew}
        users={users}
        settings={settings}
        lang={effectiveLang}
        langMode={langMode}
      />
      <AirportDirectoryModal
        isOpen={airportDirectoryOpen}
        onClose={() => setAirportDirectoryOpen(false)}
        onOpenSettings={() => goTab("settings")}
      />
      <QrLoginScannerModal
        isOpen={qrScannerOpen}
        onClose={() => setQrScannerOpen(false)}
        user={user}
      />

      {showChrome && !isSideNav && renderTopHeader()}
      {showChrome && isSideNav && renderSideNav()}
      {isSideNav && themePopoverOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
          onClick={() => setThemePopoverOpen(false)}
        >
          <div className="relative w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <div className="relative">
              {renderThemePopoverPanel("start-0 end-0 mx-auto relative top-0 mt-0 !w-full")}
            </div>
          </div>
        </div>
      )}

      <main
        className={`flex-1 min-h-0 min-w-0 flex flex-col overflow-y-auto ${
          showChrome && isSideNav ? "md:ms-52" : ""
        }`}
      >
        {renderMain()}
      </main>

      {/* Mobile Navigation Drawer */}
      {drawerOpen && !shouldShowCrewPortal && (
        <>
          <div
            className="md:hidden fixed inset-0 bg-black/60 z-40 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <aside
            className="md:hidden fixed inset-y-0 start-0 z-50 w-[80%] max-w-xs flex flex-col shadow-2xl"
            style={{
              backgroundColor: "var(--bg-card)",
              color: "var(--text-primary)",
            }}
          >
            <div
              className="p-2.5 flex items-center gap-2.5 border-b"
              style={{ borderColor: "var(--border-default)" }}
            >
              {logoDisplayUrl ? (
                <img
                  src={logoDisplayUrl}
                  alt="logo"
                  className="w-7 h-7 rounded-md object-contain bg-white p-0.5"
                />
              ) : (
                <div
                  className="w-7 h-7 rounded-md flex items-center justify-center"
                  style={{ background: "var(--brand-gradient)" }}
                >
                  <Plane className="w-3.5 h-3.5 text-white" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div
                  className="font-black text-base font-mono tracking-widest"
                  style={{ color: "var(--text-primary)" }}
                >
                  {operatorCode}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <button
                    onClick={() => {
                      setDrawerOpen(false);
                      setViewingProfile(user);
                    }}
                    className="flex items-center gap-1 text-xs font-bold truncate transition hover:opacity-80"
                    style={{ color: "var(--text-muted)" }}
                    title={lbl("عرض الملف الشخصي", "View profile")}
                  >
                    <User className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--brand-primary)" }} />
                    <span className="truncate">{displayName}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      setQrScannerOpen(true);
                    }}
                    className="p-1 rounded-md transition shrink-0"
                    style={{ color: "var(--brand-primary)" }}
                    title={lbl("مسح باركود دخول الدسكتوب", "Scan Desktop QR Login")}
                    aria-label={lbl("مسح باركود دخول الدسكتوب", "Scan Desktop QR Login")}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                  </button>
                  {checkPerm(user, "ai.view") && (
                    <button
                      onClick={() => goTab("ai-architect")}
                      className={`p-1 rounded-md transition shrink-0 ${
                        effectiveTab === "ai-architect"
                          ? "ring-2 ring-sky-500 shadow-sm"
                          : ""
                      }`}
                      style={{
                        backgroundColor:
                          effectiveTab === "ai-architect"
                            ? "var(--bg-app)"
                            : "transparent",
                        color:
                          effectiveTab === "ai-architect"
                            ? "var(--brand-primary)"
                            : "var(--text-muted)",
                      }}
                      title={lbl("الذكاء الاصطناعي", "AI Assistant")}
                      aria-label={lbl("الذكاء الاصطناعي", "AI Assistant")}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {checkPerm(user, "settings.view") && (
                    <button
                      onClick={() => goTab("settings")}
                      className={`p-1 rounded-md transition shrink-0 ${
                        effectiveTab === "settings"
                          ? "ring-2 ring-blue-500 shadow-sm"
                          : ""
                      }`}
                      style={{
                        backgroundColor:
                          effectiveTab === "settings"
                            ? "var(--bg-app)"
                            : "transparent",
                        color:
                          effectiveTab === "settings"
                            ? "var(--brand-primary)"
                            : "var(--text-muted)",
                      }}
                      title={lbl("الإعدادات", "Settings")}
                      aria-label={lbl("الإعدادات", "Settings")}
                    >
                      <Settings className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ backgroundColor: "var(--bg-app)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
              {primaryTabs.map(({ id, icon: Icon, label_en, label_ar }) => {
                const isActive = isNavTabActive(id);
                return (
                  <button
                    key={id}
                    onClick={() => goTab(id)}
                    className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-start transition"
                    style={
                      isActive
                        ? {
                            background: "var(--brand-gradient)",
                            color: "white",
                          }
                        : { color: "var(--text-muted)" }
                    }
                  >
                    <div
                      className="w-7 h-7 rounded-md flex items-center justify-center"
                      style={{
                        backgroundColor: isActive
                          ? "rgba(255,255,255,0.2)"
                          : "var(--bg-app)",
                      }}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <span className="flex-1 truncate">
                      {lbl(label_ar, label_en)}
                    </span>
                  </button>
                );
              })}

              {customMenus.map((cMenu) => {
                const menuTabs = customMenuTabsMap[cMenu.id] || [];
                if (menuTabs.length === 0) return null;
                const MenuIcon = getMenuIcon(cMenu.icon);
                return (
                  <React.Fragment key={cMenu.id}>
                    <div
                      className="px-2.5 pt-2 pb-0.5 text-[10px] font-bold uppercase tracking-widest flex items-center gap-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <MenuIcon className="w-3 h-3" />
                      <span>
                        {lbl(cMenu.label_ar, cMenu.label_en)}
                      </span>
                    </div>
                    {menuTabs.map(({ id, icon: Icon, label_en, label_ar }) => {
                      const isActive = isNavTabActive(id);
                      return (
                        <button
                          key={id}
                          onClick={() => goTab(id)}
                          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-start transition"
                          style={
                            isActive
                              ? {
                                  background: "var(--brand-gradient)",
                                  color: "white",
                                }
                              : { color: "var(--text-muted)" }
                          }
                        >
                          <div
                            className="w-7 h-7 rounded-md flex items-center justify-center"
                            style={{
                              backgroundColor: isActive
                                ? "rgba(255,255,255,0.2)"
                                : "var(--bg-app)",
                            }}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <span className="flex-1 truncate">
                            {lbl(label_ar, label_en)}
                          </span>
                        </button>
                      );
                    })}
                  </React.Fragment>
                );
              })}

              {moreTabs.length > 0 && (
                <div
                  className="px-2.5 pt-2 pb-0.5 text-[10px] font-bold uppercase tracking-widest"
                  style={{ color: "var(--text-muted)" }}
                >
                  {lbl(
                    moreMenuConfig?.label_ar || "المزيد",
                    moreMenuConfig?.label_en || "More"
                  )}
                </div>
              )}

              {moreTabs.map(({ id, icon: Icon, label_en, label_ar }) => {
                const isActive = isNavTabActive(id);
                return (
                  <button
                    key={id}
                    onClick={() => goTab(id)}
                    className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-start transition"
                    style={
                      isActive
                        ? {
                            background: "var(--brand-gradient)",
                            color: "white",
                          }
                        : { color: "var(--text-muted)" }
                    }
                  >
                    <div
                      className="w-7 h-7 rounded-md flex items-center justify-center"
                      style={{
                        backgroundColor: isActive
                          ? "rgba(255,255,255,0.2)"
                          : "var(--bg-app)",
                      }}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <span className="flex-1 truncate">
                      {lbl(label_ar, label_en)}
                    </span>
                  </button>
                );
              })}
            </nav>

            <div
              className="p-2 border-t space-y-1.5"
              style={{ borderColor: "var(--border-default)" }}
            >
              {canSwitchBetweenSystems && (
                <button
                  type="button"
                  onClick={() => switchInterfaceMode("portal")}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs transition whitespace-nowrap"
                >
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {lbl("التبديل إلى كرو بورتال", "Switch to Crew Portal")}
                  </span>
                </button>
              )}

              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-500 font-bold text-xs"
              >
                <LogOut className="w-4 h-4" /> {t.logout}
              </button>
            </div>
          </aside>
        </>
      )}

      {/* Modals */}
      {genDec && (
        <GenDecModal
          flight={genDec}
          crew={crew}
          settings={settings}
          user={user}
          onClose={() => setGenDec(null)}
        />
      )}

      {viewingProfile && (
        <UserProfileModal
          user={viewingProfile}
          crew={crew}
          training={training}
          settings={settings}
          onClose={() => setViewingProfile(null)}
        />
      )}

      {messagesModalOpen && (
        <MessagesCenter
          mode="modal"
          open={messagesModalOpen}
          onClose={() => setMessagesModalOpen(false)}
          currentUser={user}
          users={users}
          isMessagesAdmin={
            checkPerm(user, "portal.messages_admin") || checkPerm(user, "*")
          }
        />
      )}

      {reportsModalOpen && (
        <ReportsCenter
          mode="modal"
          open={reportsModalOpen}
          onClose={() => setReportsModalOpen(false)}
          currentUser={user}
          users={users}
          isReportsOfficer={
            checkPerm(user, "portal.reports_admin") || checkPerm(user, "*")
          }
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

function AppContent() {
  const [lang, setLang] = useLocalStorage("aeroops.lang", "en");

  useEffect(() => {
    const mode = normalizeLangMode(lang);
    if (typeof document !== "undefined") {
      document.documentElement.dir = mode === "en" ? "ltr" : "rtl";
      document.documentElement.lang = mode === "en" ? "en" : "ar";
      document.documentElement.dataset.langMode = mode;
    }
    if (typeof window !== "undefined") {
      (window as any).__AEROOPS_LANG_MODE = mode;
    }
  }, [lang]);

  useEffect(() => {
    const onLangChanged = (ev: Event) => {
      const next = normalizeLangMode((ev as CustomEvent)?.detail);
      setLang((prev: string) => (normalizeLangMode(prev) === next ? prev : next));
    };
    window.addEventListener("aeroops:langModeChanged", onLangChanged);
    return () => window.removeEventListener("aeroops:langModeChanged", onLangChanged);
  }, [setLang]);

  const Provider = LangProvider as React.ComponentType<any>;
  return (
    <Provider lang={lang}>
      <AppInner lang={lang} setLang={setLang} />
    </Provider>
  );
}
