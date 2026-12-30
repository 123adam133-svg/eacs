/* ═══════════════════════════════════════════════════════════
 * SETTINGS MODULE — Theme-aware (CSS Variables) + Modern Design
 * v9.0 — FINAL: Country + CAMO/Permits/Catering + navLayout fix
 * ═══════════════════════════════════════════════════════════ */
import { showToast, confirmAction } from "../utils/dialog";
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { GroundServicesSettingsTab } from "./GroundServicesSettingsTab";
import { MessagesSettingsTab } from "./MessagesSettingsTab";
import { ReportsSettingsTab } from "./ReportsSettingsTab";
import {
  Camera,
  Upload,
  Save,
  Lock,
  Plane,
  Settings as SettingsIcon,
  Users as UsersIcon,
  Key,
  Shield,
  FileText,
  MessageCircle,
  Volume2,
  VolumeX,
  Bell,
  BellOff,
  Hash,
  Layout,
  PanelLeft,
  LayoutDashboard,
  Calendar,
  Clock,
  BarChart3,
  CalendarDays,
  Zap,
  Plane as PlaneIcon,
  GraduationCap,
  Navigation,
  Users,
  Sparkles,
  Image as ImageIcon,
  Mail,
  Flag,
  ListChecks,
  Palette,
  Globe,
  Check,
  ShieldCheck,
  FileSignature,
  UtensilsCrossed,
  Gauge,
  Search,
  X,
  SlidersHorizontal,
  Menu,
  Layers,
  CheckCircle2,
  Folder,
  Briefcase,
  Boxes,
  Grid,
  Compass,
  Sliders,
  Package,
  Wrench,
  Bookmark,
  Star,
  Activity,
  Plus,
  Trash2,
  Edit2,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  MoreHorizontal,
  BookOpen,
  Phone,
  PhoneCall,
  MapPin,
  ShieldAlert,
  MousePointer,
  User,
  Sun,
  Moon,
  FileDown,
  Eye,
  XCircle,
  AlertTriangle,
  Siren,
  Radio,
  Crown,
  Maximize2,
  Minimize2,
  LayoutGrid,
  UserCog,
  Building2,
  Scale,
  Database,
  ClipboardCheck,
} from "lucide-react";
import {
  generateSystemGuidePdf,
  SYSTEM_GUIDE_VERSION,
  SYSTEM_GUIDE_UPDATED_AT,
} from "../utils/systemGuidePdf";
import {
  generateRiskAssessmentPdf,
  exportRiskAssessmentCsv,
} from "../utils/riskAssessmentPdf";
import { getAllPermissionKeys } from "../config/permissions";
import {
  LANG_MODE_OPTIONS,
  normalizeLangMode,
  biText,
} from "../utils/langMode";

const CUSTOM_MENU_ICON_OPTIONS = [
  { id: "Layers", label: "طبقات / Layers" },
  { id: "Folder", label: "مجلد / Folder" },
  { id: "Briefcase", label: "حقيبة أعمال / Briefcase" },
  { id: "Boxes", label: "صناديق / Boxes" },
  { id: "Grid", label: "شبكة / Grid" },
  { id: "Compass", label: "بوصلة / Compass" },
  { id: "Sliders", label: "تحكم / Sliders" },
  { id: "Globe", label: "عالمي / Globe" },
  { id: "Package", label: "طرد / Package" },
  { id: "Wrench", label: "صيانة / Wrench" },
  { id: "Bookmark", label: "إشارة / Bookmark" },
  { id: "Star", label: "نجمة / Star" },
  { id: "Shield", label: "أمان / Shield" },
  { id: "Activity", label: "نشاط / Activity" },
  { id: "FileText", label: "ملفات / Documents" },
  { id: "Plane", label: "طيران / Aviation" },
  { id: "Crown", label: "إدارة عليا / Executive" },
];

const MENU_ICON_COMPONENTS = {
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
  Shield,
  Activity,
  FileText,
  Plane,
  Crown,
  MoreHorizontal,
};

function getMenuIconComponent(iconName) {
  return MENU_ICON_COMPONENTS[iconName] || Layers;
}

import { useT, useAuth } from "../contexts";
import { Field } from "../components/ui/Field";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { settingsAPI, uploadFile, toDisplayImageUrl } from "../api";
import { can as checkPerm, NOTIFICATION_DEPARTMENTS } from "../config/permissions";
import { SOUND_TYPES, testSound } from "../utils/sounds";
import { useSounds } from "../hooks/useSounds";
import {
  getNotificationSettings,
  saveNotificationSettings,
  requestBrowserNotificationPermission,
  testNotificationSystem,
  getNotificationHistory,
  clearNotificationHistory,
} from "../utils/notifications";
import {
  GLOBAL_THEMES,
  DEFAULT_GLOBAL_THEME,
  DEFAULT_PORTAL_THEME,
  getGlobalTheme,
} from "../config/constants";

/* ⭐ Modules */
import { UsersModule } from "./UsersModule";
import { RolesModule } from "./RolesModule";
import { LoginHistoryModule } from "./LoginHistoryModule";
import { AuditLogModule } from "./AuditLogModule";
import { WhatsAppModule } from "./WhatsAppModule";
import { EmailModule } from "./EmailModule";
import { PositionsSettingsTab } from "./PositionsSettingsTab";
import { DepartmentsSettingsTab } from "./DepartmentsSettingsTab";
import { UnitsSettingsTab } from "./UnitsSettingsTab";
import { PermissionsModule } from "./PermissionsModule";
import { WhatsAppSettingsTab } from "./WhatsAppSettingsTab";
import { FlightSettingsTab } from "./FlightSettingsTab";
import { AirportsManagementTab } from "./AirportsManagementTab";
import { DashboardSettingsTab } from "./DashboardSettingsTab";
import {
  getHeaderToolsConfig,
  saveHeaderToolsConfig,
  moveHeaderToolUp,
  moveHeaderToolDown,
  toggleHeaderToolDirect,
} from "../utils/headerToolsConfig";
import {
  DEFAULT_CREW_CARD_CONFIG,
  CREW_CARD_SIZE_MAP,
  getCrewContactCardConfig,
  saveCrewContactCardConfig,
  CrewContactCard,
} from "../components/CrewContactCard";
import {
  DEFAULT_AIRPORT_CARD_CONFIG,
  AIRPORT_CARD_SIZE_MAP,
  getAirportCardConfig,
  saveAirportCardConfig,
  AirportHoverCard,
} from "../components/AirportHoverCard";
import {
  SCHEDULE_DESIGNS,
  DEFAULT_SCHEDULE_DESIGN,
  SCHEDULE_DESIGN_EVENT,
  getScheduleDesign,
  applyScheduleDesign,
} from "../utils/scheduleDesigns";
import {
  DEFAULT_FLIGHT_CONTEXT_MENU_ITEMS,
  getFlightContextMenuConfig,
  saveFlightContextMenuConfig,
  getPermitPopupDisplayConfig,
  FLIGHT_CONTEXT_MENU_EVENT,
} from "../utils/flightContextMenuConfig";
import {
  listOperationalFormsSync,
  fetchOperationalForms,
  saveOperationalForm,
  JOURNEY_LOG_FORM_ID,
  setJourneyLogFormEnabledInSettings,
  PERMIT_RQST_FORM_ID,
  setPermitRqstFormEnabledInSettings,
  getCustomSpareAircraftList,
  addCustomSpareAircraft,
  removeCustomSpareAircraft,
  getSpareAircraftCatalog,
} from "../utils/operationalFormsService";
import { FormsModule } from "./FormsModule";
import { SettingsFleetManager } from "../components/SettingsFleetManager";
import { SettingsCrewManager } from "../components/SettingsCrewManager";
import { AiSystemArchitectTab } from "../components/AiSystemArchitectTab";
import { PopupMenuCustomizerPanel } from "../components/PopupMenuCustomizerModal";
import { FtlSettingsTab } from "../components/FtlSettingsTab";
import { LeaseTemplatesSettingsTab } from "../components/LeaseTemplatesSettingsTab";
import { DataManagementTab } from "../components/DataManagementTab";

/* ═══ Settings Categories & Grouping (6 PC Control-Panel Main Icons) ═══ */
export const SETTINGS_CATEGORIES = [
  {
    id: "system",
    label_ar: "النظام والمظهر واللغة",
    label_en: "System, Language & Themes",
    desc_ar: "الهوية، روبوت الذكاء الاصطناعي، اللغة، الثيمات، واللوحات",
    desc_en: "Identity, AI system architect, language, themes & boards",
    icon: Palette,
    tabIds: ["general", "ai-architect", "appearance", "dashboards", "sounds"],
  },
  {
    id: "fleetMgmt",
    label_ar: "إدارة الأسطول والعمليات",
    label_en: "Fleet Master & Operations",
    desc_ar: "الطائرات، المطارات، أوضاع الرحلات، والمستندات الخاصة (النماذج التشغيلية)",
    desc_en: "Aircraft, airports, flight statuses, FTL rules & Special Documents",
    icon: Plane,
    tabIds: ["fleet-setup", "flight-settings", "lease-templates", "ftl-settings", "airports", "special-docs"],
  },
  {
    id: "crewMgmt",
    label_ar: "إدارة الأطقم والوظائف",
    label_en: "Crew Master & Positions",
    desc_ar: "إضافة وحذف وتعديل الأطقم والملفات والمسميات الجوية",
    desc_en: "Add/edit/delete crew profiles, licenses & positions",
    icon: UserCog,
    tabIds: ["crew-setup", "positions"],
  },
  {
    id: "personnel",
    label_ar: "الحسابات والصلاحيات",
    label_en: "Users, Roles & Access",
    desc_ar: "المستخدمون، الأقسام، الوحدات التشغيلية، الأدوار، والصلاحيات",
    desc_en: "User accounts, departments, operational units, roles & ACL matrix",
    icon: ShieldCheck,
    tabIds: ["users", "departments", "units", "roles", "permissions"],
  },
  {
    id: "comms",
    label_ar: "الاتصالات والرسائل",
    label_en: "Communications",
    desc_ar: "البريد الإلكتروني، بوابة واتساب، وإعدادات الربط",
    desc_en: "SMTP/IMAP email, WhatsApp portal & API settings",
    icon: MessageCircle,
    tabIds: ["messages-settings", "reports-settings", "email", "whatsapp", "whatsappSettings"],
  },
  {
    id: "security",
    label_ar: "الأمان والتدقيق",
    label_en: "Security & Audit",
    desc_ar: "سجل جلسات الدخول، سجل النشاطات، تصدير البيانات ومسح النظام",
    desc_en: "Login history, audit log, data export & primary admin reset",
    icon: Shield,
    tabIds: ["login-history", "audit-log", "data-management"],
  },
];

/* ═══ Crew Portal Custom Tab Icons Config ═══ */
const PORTAL_TABS_CUSTOM_CONFIG = [
  {
    id: "home",
    label_ar: "الرئيسية",
    label_en: "Home",
    defaultIcon: "Home",
    options: ["Home", "Compass", "Gauge", "LayoutDashboard", "Sparkles"],
  },
  {
    id: "schedule",
    label_ar: "جدولي",
    label_en: "My Schedule",
    defaultIcon: "Calendar",
    options: ["Calendar", "CalendarDays", "Clock", "List", "Layout"],
  },
  {
    id: "my-roster",
    label_ar: "جدول الروستر",
    label_en: "My Roster",
    defaultIcon: "CalendarDays",
    options: ["CalendarDays", "Calendar", "Clock", "ListChecks", "Layers"],
  },
  {
    id: "completed-flights",
    label_ar: "الرحلات المكتملة",
    label_en: "Completed Flights",
    defaultIcon: "CheckCircle2",
    options: ["CheckCircle2", "ShieldCheck", "FileSignature", "BadgeCheck", "Award"],
  },
  {
    id: "catering",
    label_ar: "التموين",
    label_en: "Catering",
    defaultIcon: "UtensilsCrossed",
    options: ["UtensilsCrossed", "Coffee", "Package", "Boxes", "ShoppingBag"],
  },
  {
    id: "aircraft-status",
    label_ar: "حالة طائرتي",
    label_en: "My Aircraft",
    defaultIcon: "Plane",
    options: ["Plane", "Wrench", "Activity", "Gauge", "Navigation"],
  },
  {
    id: "certificates",
    label_ar: "الشهادات والمرفقات",
    label_en: "Certificates",
    defaultIcon: "Award",
    options: ["Award", "FileText", "BadgeCheck", "Shield", "GraduationCap"],
  },
  {
    id: "ftl",
    label_ar: "FTL وساعات الخدمة",
    label_en: "FTL & Duty Limits",
    defaultIcon: "Clock",
    options: ["Clock", "Timer", "Hourglass", "Activity", "Bell"],
  },
  {
    id: "manuals",
    label_ar: "الأدلة والمراجع",
    label_en: "Manuals",
    defaultIcon: "BookOpen",
    options: ["BookOpen", "Book", "FileText", "Folder", "Bookmark"],
  },
  {
    id: "hours",
    label_ar: "ساعاتي",
    label_en: "My Hours",
    defaultIcon: "TrendingUp",
    options: ["TrendingUp", "BarChart3", "Activity", "Zap", "Layers"],
  },
  {
    id: "operations",
    label_ar: "العمليات السريعة",
    label_en: "Quick Operations",
    defaultIcon: "PlaneTakeoff",
    options: ["PlaneTakeoff", "Plane", "Navigation", "Zap", "Layers"],
  },
  {
    id: "flight-forms",
    label_ar: "النماذج والجي دي",
    label_en: "Forms & GD",
    defaultIcon: "FileCheck2",
    options: ["FileCheck2", "FileText", "FileSignature", "ShieldCheck", "Bookmark"],
  },
  {
    id: "journey-log",
    label_ar: "سجل الرحلة",
    label_en: "Journey Log (24H)",
    defaultIcon: "ClipboardCheck",
    options: ["ClipboardCheck", "CheckCircle2", "Clock", "FileText", "Activity"],
  },
  {
    id: "top-management",
    label_ar: "الإدارة العليا والمدير العام",
    label_en: "Top Management & GM",
    defaultIcon: "Crown",
    options: ["Crown", "Building2", "Briefcase", "ShieldCheck", "LayoutDashboard"],
  },
];

/* ═══ Categorized Tabs ═══ */
const TABS = [
  {
    id: "general",
    categoryId: "system",
    icon: SettingsIcon,
    label_en: "General & Identity",
    label_ar: "عام والهوية",
    subLabel_ar: "اسم الشركة، الشعار والختم، رمز المشغل، ونظام الوقت",
    subLabel_en: "Company details, logo, stamp, operator code & time system",
    perm: "settings.general_view",
    keywords: ["general", "company", "logo", "stamp", "operator", "time", "عام", "شعار", "ختم", "مشغل", "وقت", "لغة", "دولة"],
  },
  {
    id: "ai-architect",
    categoryId: "system",
    icon: Sparkles,
    label_en: "AI Assistant",
    label_ar: "الذكاء الاصطناعي",
    subLabel_ar: "أوامر الشات لتعديل التصميم والبرمجة وشرح النظام مع رفع الصور و PDF",
    subLabel_en: "Chat commands to modify design & code, system guide, and image/PDF uploads",
    perm: "ai.view",
    keywords: ["ai", "bot", "assistant", "architect", "chat", "code", "design", "css", "theme", "pdf", "ذكاء", "روبوت", "بوت", "تعديل", "برمجة", "تصميم", "شات", "مساعد"],
  },
  {
    id: "appearance",
    categoryId: "system",
    icon: Palette,
    label_en: "Appearance & Themes",
    label_ar: "المظهر والثيمات",
    subLabel_ar: "أنماط المنظومة وبوابة الطاقم، تخطيط التنقل، وتفضيلات التبويبات",
    subLabel_en: "System & crew portal themes, navigation layout & tab preferences",
    perm: "settings.appearance_view",
    keywords: ["appearance", "theme", "colors", "portal", "layout", "tabs", "مظهر", "ثيم", "انماط", "الوان", "بورتال", "كرو", "قوائم", "شريط"],
  },
  {
    id: "dashboards",
    categoryId: "system",
    icon: LayoutDashboard,
    label_en: "Dashboards & Layout",
    label_ar: "تخصيص وتسمية اللوحات",
    subLabel_ar: "إنشاء وتسمية كل لوحة تحكم على حدة وتحديد صلاحياتها وبطاقاتها للعرض في الداشبورد",
    subLabel_en: "Create, name, assign permissions, and customize dashboard cards from Settings",
    perm: [
      "settings.dashboards_manage",
      "dashboard.manage_named",
      "quality.manage_dashboards",
      "camo.manage_dashboards",
      "training.manage_dashboards",
      "sales.manage_dashboards",
      "top_management.manage_dashboards",
      "users.perms",
    ],
    keywords: ["dashboard", "dashboards", "widgets", "layout", "cards", "boards", "داشبورد", "لوحة", "لوحات", "بطاقات", "تخصيص", "تسمية"],
  },
  {
    id: "sounds",
    categoryId: "system",
    icon: Volume2,
    label_en: "Sounds & Alerts",
    label_ar: "الأصوات والإشعارات",
    subLabel_ar: "أصوات المنظومة التفاعلية، نغمات التنبيه، وإشعارات سطح المكتب",
    subLabel_en: "System audio feedback, alert chimes & desktop push alerts",
    perm: "settings.sounds_view",
    keywords: ["sounds", "audio", "notifications", "alerts", "push", "volume", "اصوات", "تنبيهات", "اشعارات", "نغمات", "صوت"],
  },
  {
    id: "fleet-setup",
    categoryId: "fleetMgmt",
    icon: PlaneIcon,
    label_en: "Fleet Master Registry",
    label_ar: "سجل الأسطول الرئيسي (إضافة/حذف)",
    subLabel_ar: "إضافة وحذف الطائرات وإدارة المواصفات الفنية والشهادات الرسمية",
    subLabel_en: "Add, delete & configure aircraft specs, weights, range & certificates",
    perm: ["settings.fleet_manage", "fleet.create", "fleet.delete", "settings.general_edit"],
    keywords: ["fleet", "aircraft", "reg", "msn", "mtow", "add aircraft", "delete", "اسطول", "طائرات", "اضافة طائرة", "حذف طائرة"],
  },
  {
    id: "flight-settings",
    categoryId: "fleetMgmt",
    icon: Sliders,
    label_en: "Flight & A/C Statuses",
    label_ar: "أوضاع الرحلات والطائرات",
    subLabel_ar: "تخصيص وإضافة أوضاع الطائرات وحالات الرحلات في شريط الرحلات",
    subLabel_en: "Customize aircraft statuses and flight badges in schedule board",
    perm: ["settings.flight_statuses_manage", "settings.general_edit"],
    keywords: ["flight", "status", "aircraft", "a/c", "board", "رحلات", "اوضاع", "طائرة", "حالات"],
  },
  {
    id: "lease-templates",
    categoryId: "fleetMgmt",
    icon: Briefcase,
    label_en: "Leased Flight Models",
    label_ar: "نماذج الرحلات المؤجرة",
    subLabel_ar: "تعريف نماذج التأجير (ACMI / Wet / Dry / Charter) للربط في جدول الرحلات وتقاريرها المنفصلة",
    subLabel_en: "Define lease & charter templates (ACMI / Wet / Dry / Charter) linked from Schedule & Reports",
    perm: ["settings.flight_statuses_manage", "settings.general_edit"],
    keywords: ["lease", "leased", "charter", "acmi", "wet", "dry", "template", "تأجير", "مؤجرة", "نماذج", "عقد", "مستأجر"],
  },
  {
    id: "ftl-settings",
    categoryId: "fleetMgmt",
    icon: Clock,
    label_en: "FTL Rules & Limits",
    label_ar: "إعدادات وحسابات FTL",
    subLabel_ar: "اختيار معيار EASA أو FAA أو ICAO أو نظام مخصص CUSTOM وتحديد حدود الساعات والراحة",
    subLabel_en: "Configure EASA, FAA, ICAO or CUSTOM FTL limits, rest, FDP and cumulative caps",
    perm: ["settings.general_edit", "settings.general_view"],
    keywords: ["ftl", "easa", "faa", "icao", "custom", "duty", "fdp", "rest", "block", "ساعات", "راحة", "طيارين"],
  },
  {
    id: "airports",
    categoryId: "fleetMgmt",
    icon: Compass,
    label_en: "Airports Database",
    label_ar: "قاعدة بيانات المطارات",
    subLabel_ar: "إدارة وتحديث بيانات المطارات والمدارج وإضافة مطارات غير مدرجة",
    subLabel_en: "Manage aerodromes, runways, elevation & add custom airports",
    perm: ["settings.airports_manage", "settings.general_edit"],
    keywords: ["airports", "icao", "iata", "runways", "elevation", "aerodromes", "مطارات", "مدارج", "ايكاو", "احداثيات", "ملاحة"],
  },
  {
    id: "special-docs",
    categoryId: "fleetMgmt",
    icon: FileSignature,
    label_en: "Special Documents",
    label_ar: "المستندات الخاصة",
    subLabel_ar: "إدارة وتعديل النماذج التشغيلية، تخصيص الحقول، النشر في الجدول، وقائمة الطائرات البديلة",
    subLabel_en: "Manage operational forms, field mappings, schedule publishing, and spare aircraft catalog",
    perm: ["settings.general_view", "forms.view"],
    keywords: ["special", "documents", "forms", "ppr", "gd", "spare", "المستندات الخاصة", "نماذج", "النماذج", "الطائرات البديلة", "دول"],
  },
  {
    id: "crew-setup",
    categoryId: "crewMgmt",
    icon: Users,
    label_en: "Crew Master Registry",
    label_ar: "سجل الأطقم الرئيسي (إضافة/حذف)",
    subLabel_ar: "إضافة وحذف أعضاء الطاقم وإدارة التراخيص والجوازات والطوارئ",
    subLabel_en: "Add, delete & configure crew profiles, licenses, contracts & emergency info",
    perm: ["settings.crew_manage", "crew.create", "crew.delete", "settings.general_edit"],
    keywords: ["crew", "pilot", "captain", "add crew", "delete crew", "license", "اطقم", "طاقم", "اضافة طاقم", "حذف طاقم"],
  },
  {
    id: "positions",
    categoryId: "crewMgmt",
    icon: ListChecks,
    label_en: "Aviation Positions",
    label_ar: "الوظائف والمسميات",
    subLabel_ar: "مسميات الطواقم والكادر الجوي والأرضي (CPT, FO, FA...)",
    subLabel_en: "Cockpit, cabin & ground crew designations and ranks",
    perm: "settings.positions_view",
    keywords: ["positions", "captain", "crew", "dispatch", "fa", "fo", "وظائف", "مسميات", "كابتن", "مساعد", "ضيافة", "مهندس"],
  },
  {
    id: "users",
    categoryId: "personnel",
    icon: UsersIcon,
    label_en: "Users",
    label_ar: "المستخدمون",
    subLabel_ar: "إدارة حسابات مستخدمي النظام وربطهم بالكادر",
    subLabel_en: "System user credentials, link to crew & account status",
    perm: "users.view",
    keywords: ["users", "accounts", "passwords", "crew", "مستخدمين", "حسابات", "كلمات المرور", "كادر"],
  },
  {
    id: "departments",
    categoryId: "personnel",
    icon: Building2,
    label_en: "Departments",
    label_ar: "الأقسام والإدارات",
    subLabel_ar: "إضافة وتعديل وحذف أقسام الشركة المرتبطة بالمستخدمين",
    subLabel_en: "Add, edit & delete company departments used in Users",
    perm: ["users.view", "settings.departments_manage", "settings.general_edit"],
    keywords: ["departments", "divisions", "units", "sections", "users", "اقسام", "أقسام", "إدارات", "ادارات", "مستخدمين"],
  },
  {
    id: "units",
    categoryId: "personnel",
    icon: Layers,
    label_en: "Operational Units",
    label_ar: "الوحدات التشغيلية",
    subLabel_ar: "إدارة الوحدات (الترحيل، الضيافة، الفنية...) وربطها بالمستخدمين ودليل الاتصال",
    subLabel_en: "Manage units (Dispatch, Cabin, Technical...) linked to Users & Contacts",
    perm: ["users.view", "settings.units_manage", "settings.general_edit"],
    keywords: ["units", "dispatch", "cabin", "technical", "contacts", "وحدات", "وحدة", "الترحيل", "الضيافة", "الفنية", "الاتصال"],
  },
  {
    id: "roles",
    categoryId: "personnel",
    icon: Key,
    label_en: "Roles & Groups",
    label_ar: "الأدوار والمجموعات",
    subLabel_ar: "تعريف الأدوار التنظيمية ومجموعات الصلاحيات",
    subLabel_en: "Define operational roles and permission group tiers",
    perm: "users.view",
    keywords: ["roles", "groups", "admin", "dispatcher", "ادوار", "مجموعات", "مشرفين"],
  },
  {
    id: "permissions",
    categoryId: "personnel",
    icon: ShieldCheck,
    label_en: "Permissions Matrix",
    label_ar: "مصفوفة الصلاحيات",
    subLabel_ar: "التحكم التفصيلي في صلاحيات كل دور في المنظومة",
    subLabel_en: "Granular access control and permission toggles per role",
    perm: "users.perms",
    keywords: ["permissions", "matrix", "access", "control", "صلاحيات", "مصفوفة", "تحكم"],
  },
  {
    id: "messages-settings",
    categoryId: "comms",
    icon: Mail,
    label_en: "Internal Messages",
    label_ar: "الرسائل الداخلية",
    subLabel_ar: "إظهار/إخفاء أيقونة الرسائل، تغيير مكانها، وتعيين مسؤول الرسائل",
    subLabel_en: "Show/hide Messages icon, change placement & assign officers",
    perm: "settings.edit",
    keywords: ["messages", "inbox", "officer", "رسائل", "الرسائل", "مسؤول", "اخفاء", "مكان"],
  },
  {
    id: "reports-settings",
    categoryId: "comms",
    icon: Flag,
    label_en: "Reports & Incidents",
    label_ar: "التبليغات والبلاغات",
    subLabel_ar: "إظهار/إخفاء أيقونة التبليغ، تحويلها بين أيقونة/تبويب/قائمة، وتعيين المسؤولين",
    subLabel_en: "Show/hide Reports, switch Icon/Tab/Menu & assign officers",
    perm: "settings.edit",
    keywords: ["reports", "incident", "report", "safety", "تبليغ", "تبليغات", "بلاغ", "بلاغات", "مسؤول"],
  },
  {
    id: "email",
    categoryId: "comms",
    icon: Mail,
    label_en: "Email Accounts",
    label_ar: "البريد الإلكتروني",
    subLabel_ar: "ربط خوادم SMTP/IMAP لإرسال تنبيهات الرحلات والتقارير",
    subLabel_en: "Configure SMTP/IMAP servers for automated dispatches",
    perm: "email.view",
    keywords: ["email", "smtp", "imap", "mail", "بريد", "ايميل", "خادم", "رسائل"],
  },
  {
    id: "whatsapp",
    categoryId: "comms",
    icon: MessageCircle,
    label_en: "WhatsApp Portal",
    label_ar: "بوابة واتساب",
    subLabel_ar: "إرسال الجداول والرسائل المباشرة عبر واتساب للطاقم",
    subLabel_en: "Send rosters and instant dispatch messages to crew",
    perm: "whatsapp.view",
    keywords: ["whatsapp", "chat", "messages", "portal", "واتساب", "شات", "رسائل", "بوابة"],
  },
  {
    id: "whatsappSettings",
    categoryId: "comms",
    icon: MessageCircle,
    label_en: "WhatsApp Settings",
    label_ar: "إعدادات ربط واتساب",
    subLabel_ar: "تهيئة مزودي خدمة WhatsApp API والمفاتيح",
    subLabel_en: "API providers, gateway tokens and webhook endpoints",
    perm: "settings.edit",
    keywords: ["whatsapp", "api", "token", "webhook", "ربط", "مفتاح", "اعدادات واتساب"],
  },
  {
    id: "login-history",
    categoryId: "security",
    icon: Shield,
    label_en: "Login History",
    label_ar: "سجل تسجيلات الدخول",
    subLabel_ar: "مراقبة جلسات الدخول وعناوين IP للمستخدمين",
    subLabel_en: "Monitor sign-in attempts, active IP addresses & devices",
    perm: "security.login_history",
    keywords: ["login", "history", "security", "ip", "session", "دخول", "سجل", "جلسات", "امان"],
  },
  {
    id: "audit-log",
    categoryId: "security",
    icon: FileText,
    label_en: "Audit Log",
    label_ar: "سجل النشاطات والتدقيق",
    subLabel_ar: "سجل تتبع التعديلات والعمليات الحساسة في المنظومة",
    subLabel_en: "Compliance audit trail of flight & user modifications",
    perm: "security.audit_log",
    keywords: ["audit", "log", "compliance", "history", "تدقيق", "نشاطات", "سجل التعديلات"],
  },
  {
    id: "data-management",
    categoryId: "security",
    icon: Database,
    label_en: "Export & Data Wipe",
    label_ar: "تصدير ومسح البيانات",
    subLabel_ar: "تصدير كامل أو حسب القسم (JSON/CSV) ومسح النظام للمدير الرئيسي فقط",
    subLabel_en: "Export all or selected sections (JSON/CSV) & Primary Admin data wipe",
    perm: ["security.data_export", "security.audit_log", "settings.edit"],
    keywords: ["export", "backup", "json", "csv", "excel", "wipe", "delete", "reset", "تصدير", "نسخة احتياطية", "مسح", "حذف", "بيانات", "اعادة ضبط"],
  },
];

/* ═══ ALL TABS CONFIG ═══ */
const ALL_TABS_CONFIG = [
  {
    id: "dashboard",
    icon: LayoutDashboard,
    label_en: "Dashboard",
    label_ar: "الرئيسية",
    perm: "schedule.view",
  },
  {
    id: "schedule",
    icon: Calendar,
    label_en: "Schedule",
    label_ar: "الجدول",
    perm: "schedule.view",
  },
  {
    id: "journeyLog",
    icon: ClipboardCheck,
    label_en: "Journey Log",
    label_ar: "جورني لوق",
    perm: ["portal.journey_log", "schedule.jl_edit", "schedule.edit", "schedule.view"],
  },
  {
    id: "ftl",
    icon: Clock,
    label_en: "FTL",
    label_ar: "ساعات الطيران",
    perm: "ftl.view",
  },
  {
    id: "sales",
    icon: Briefcase,
    label_en: "Sales & Charter",
    label_ar: "المبيعات والرحلات العارضة",
    perm: "sales.view",
  },
  {
    id: "topManagement",
    icon: Crown,
    label_en: "Top Management",
    label_ar: "الإدارة العليا",
    perm: "top_management.view",
  },
  {
    id: "reports",
    icon: BarChart3,
    label_en: "Reports & Analytics",
    label_ar: "التقارير والإحصائيات",
    perm: "reports.view",
  },
  {
    id: "documents",
    icon: FileText,
    label_en: "Documents",
    label_ar: "الوثائق المركزية",
    perm: "documents.view",
  },
  {
    id: "manuals",
    icon: BookOpen,
    label_en: "Manuals",
    label_ar: "الأدلة والمراجع",
    perm: "schedule.view",
  },
  {
    id: "quality_dashboard",
    icon: Gauge,
    label_en: "Quality Dashboard",
    label_ar: "لوحة الجودة",
    perm: "quality.view",
  },
  {
    id: "roster",
    icon: CalendarDays,
    label_en: "Roster & Planning",
    label_ar: "الجداول والمناوبات والراحات",
    perm: "roster.view",
  },
  {
    id: "training",
    icon: GraduationCap,
    label_en: "Training",
    label_ar: "التدريب",
    perm: "training.view",
  },
  {
    id: "tracking",
    icon: Navigation,
    label_en: "Flight Following",
    label_ar: "متابعة الرحلات",
    perm: "tracking.view",
  },
  {
    id: "fleet",
    icon: Plane,
    label_en: "Fleet",
    label_ar: "الأسطول",
    perm: "fleet.view",
  },
  {
    id: "crew",
    icon: Users,
    label_en: "Crew",
    label_ar: "الطاقم",
    perm: "crew.view",
  },
  {
    id: "camo",
    icon: ShieldCheck,
    label_en: "CAMO",
    label_ar: "إدارة الصلاحية",
    perm: "camo.view",
  },
  {
    id: "permits",
    icon: BookOpen,
    label_en: "Permit Library",
    label_ar: "مكتبة التصاريح",
    perm: "permits.view",
  },
  {
    id: "catering",
    icon: UtensilsCrossed,
    label_en: "Catering",
    label_ar: "التموين",
    perm: "catering.view",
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
  },
  {
    id: "loadsheet",
    icon: Scale,
    label_en: "Flight Plan & Loadsheet",
    label_ar: "فلايت بلان واللودشيت",
    perm: "loadsheet.view",
  },
  {
    id: "ai-architect",
    icon: Sparkles,
    label_en: "AI Assistant",
    label_ar: "الذكاء الاصطناعي",
    perm: "ai.view",
  },
  {
    id: "settings",
    icon: SettingsIcon,
    label_en: "Settings",
    label_ar: "الإعدادات",
    perm: "settings.view",
  },
];

/* ═══ DEFAULT TAB PREFERENCES ═══ */
const DEFAULT_TAB_PREFERENCES = {
  dashboard: "primary",
  schedule: "primary",
  journeyLog: "primary",
  ftl: "primary",
  sales: "primary",
  topManagement: "primary",
  reports: "primary",
  documents: "primary",
  quality_dashboard: "more",
  roster: "more",
  training: "more",
  tracking: "more",
  fleet: "more",
  crew: "more",
  camo: "more",
  permits: "more",
  catering: "more",
  groundServices: "more",
  loadsheet: "primary",
  manuals: "more",
  "ai-architect": "primary",
  settings: "more",
};

function logoToDisplayUrl(url) {
  return toDisplayImageUrl(url);
}

/* ═══════════════════════════════════════════════════════════
 * MAIN MODULE
 * ═══════════════════════════════════════════════════════════ */
export function SettingsModule({
  settings,
  setSettings,
  lang,
  setLang,
  users = [],
  setUsers,
  roles = [],
  setRoles,
  loginHistory = [],
  setLoginHistory,
  auditLogs = [],
  setAuditLogs,
  crew = [],
  setCrew,
  flights = [],
  fleet = [],
  rawFleet,
  setFleet,
  camoList = [],
  setCamoList,
  melList = [],
  leave = [],
  roster = [],
  standby = [],
  training = [],
  setTab,
  initialSubTab,
  setSyncStatus,
  onChangeLangMode,
}) {
  const t = useT();
  const { user } = useAuth();
  const langMode = normalizeLangMode(lang);
  const effectiveLang = langMode === "en" ? "en" : "ar";
  const lbl = useCallback((ar, en) => biText(langMode, ar, en), [langMode]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);

  const handleChangeSystemLangMode = useCallback(
    async (nextModeRaw) => {
      const nextMode = normalizeLangMode(nextModeRaw);
      if (typeof onChangeLangMode === "function") {
        await onChangeLangMode(nextMode);
      } else {
        setLang?.(nextMode);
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
      const opt = LANG_MODE_OPTIONS.find((o) => o.id === nextMode);
      showToast(
        nextMode === "ar"
          ? "✅ تم توحيد لغة المنظومة: العربية فقط"
          : nextMode === "bi"
          ? "✅ تم توحيد لغة المنظومة: العربية والإنجليزية معاً"
          : "✅ System language unified: English Only",
        "success"
      );
      return opt;
    },
    [onChangeLangMode, setLang, setSettings]
  );

  const hasSettingPerm = useCallback(
    (perm) =>
      Array.isArray(perm)
        ? perm.some((p) => checkPerm(user, p))
        : checkPerm(user, perm),
    [user]
  );

  const visibleTabs = useMemo(
    () => TABS.filter((tab) => hasSettingPerm(tab.perm)),
    [hasSettingPerm]
  );

  // Icon-grid launcher ("icons") by default unless an explicit sub-tab is requested
  const [activeView, setActiveView] = useState(() =>
    initialSubTab && TABS.some((tb) => tb.id === initialSubTab) ? "detail" : "icons"
  );

  const [activeTab, setActiveTab] = useState(() => {
    if (initialSubTab && TABS.some((tb) => tb.id === initialSubTab)) {
      return initialSubTab;
    }
    return "general";
  });

  const currentTabObj = visibleTabs.find((tab) => tab.id === activeTab) || visibleTabs[0];
  const [selectedCategory, setSelectedCategory] = useState(
    () => currentTabObj?.categoryId || "system"
  );

  useEffect(() => {
    if (initialSubTab && visibleTabs.some((tb) => tb.id === initialSubTab)) {
      setActiveTab(initialSubTab);
      const tabObj = visibleTabs.find((tb) => tb.id === initialSubTab);
      if (tabObj?.categoryId) {
        setSelectedCategory(tabObj.categoryId);
      }
      setActiveView("detail");
    }
  }, [initialSubTab, visibleTabs]);

  useEffect(() => {
    if (!visibleTabs.find((tab) => tab.id === activeTab)) {
      setActiveTab(visibleTabs[0]?.id || "general");
    }
  }, [user, visibleTabs, activeTab]);

  useEffect(() => {
    const tabObj = visibleTabs.find((tb) => tb.id === activeTab);
    if (tabObj?.categoryId && tabObj.categoryId !== selectedCategory) {
      setSelectedCategory(tabObj.categoryId);
    }
  }, [activeTab, visibleTabs]);

  const accessibleCategories = useMemo(
    () =>
      SETTINGS_CATEGORIES.map((cat) => {
        const tabsInCat = visibleTabs.filter((tb) => cat.tabIds.includes(tb.id));
        return {
          ...cat,
          tabs: tabsInCat,
          count: tabsInCat.length,
        };
      }).filter((cat) => cat.count > 0),
    [visibleTabs]
  );

  const currentCategoryTabs = useMemo(
    () => visibleTabs.filter((tb) => tb.categoryId === selectedCategory),
    [visibleTabs, selectedCategory]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return visibleTabs.filter((tab) => {
      const matchLabel =
        (tab.label_ar && tab.label_ar.toLowerCase().includes(q)) ||
        (tab.label_en && tab.label_en.toLowerCase().includes(q));
      const matchSub =
        (tab.subLabel_ar && tab.subLabel_ar.toLowerCase().includes(q)) ||
        (tab.subLabel_en && tab.subLabel_en.toLowerCase().includes(q));
      const matchKeywords =
        Array.isArray(tab.keywords) &&
        tab.keywords.some((k) => k.toLowerCase().includes(q));
      return matchLabel || matchSub || matchKeywords;
    });
  }, [visibleTabs, searchQuery]);

  const activeThemeId =
    settings?.globalTheme || settings?.portalTheme || DEFAULT_GLOBAL_THEME;
  const activeThemeObj = getGlobalTheme(activeThemeId);

  const handleOpenCategory = (catId) => {
    setSelectedCategory(catId);
    setSearchQuery("");
    const tabsInCat = visibleTabs.filter((tb) => tb.categoryId === catId);
    if (tabsInCat.length > 0 && !tabsInCat.some((tb) => tb.id === activeTab)) {
      setActiveTab(tabsInCat[0].id);
    }
    setActiveView("detail");
  };

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setSearchQuery("");
    const tabObj = visibleTabs.find((tb) => tb.id === tabId);
    if (tabObj?.categoryId) {
      setSelectedCategory(tabObj.categoryId);
    }
    setActiveView("detail");
  };

  const currentCategoryObj =
    SETTINGS_CATEGORIES.find((c) => c.id === selectedCategory) ||
    SETTINGS_CATEGORIES[0];

  const CATEGORY_ACCENTS = {
    system: "text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/30",
    fleetMgmt: "text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/30",
    crewMgmt: "text-teal-600 dark:text-teal-400 bg-teal-500/10 border-teal-500/30",
    personnel: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
    comms: "text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 border-cyan-500/30",
    security: "text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/30",
  };

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-[75] flex flex-col overflow-hidden p-2 sm:p-3 gap-2.5 fade-in"
          : "w-full h-full flex flex-col gap-2.5 p-1.5 sm:p-2 fade-in"
      }
      style={isFullscreen ? { backgroundColor: "var(--bg-app)" } : undefined}
    >
      {/* ═══ Executive Settings Command Header ═══ */}
      <div
        className="rounded-xl px-3 py-2 shrink-0 flex flex-wrap items-center justify-between gap-2"
        style={{
          backgroundColor: "var(--bg-card)",
          border: "1px solid var(--border-default)",
          boxShadow: "var(--shadow-sm)",
        }}
      >
        {/* Title & Breadcrumb */}
        <div className="flex items-center gap-2.5 min-w-0">
          {activeView === "detail" && (
            <button
              type="button"
              onClick={() => {
                setActiveView("icons");
                setSearchQuery("");
              }}
              className="h-8 px-2.5 rounded-lg border flex items-center gap-1.5 text-xs font-bold shrink-0 transition hover:border-sky-500/60 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
              title={lbl("العودة إلى الأيقونات", "Back to Icons")}
            >
              {langMode === "en" ? (
                <ArrowLeft className="w-3.5 h-3.5" />
              ) : (
                <ArrowRight className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{lbl("الأيقونات", "Icons")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setActiveView((v) => (v === "icons" ? "detail" : "icons"));
              setSearchQuery("");
            }}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0 transition hover:opacity-90 cursor-pointer"
            style={{ background: "var(--brand-gradient)" }}
            title={lbl("تبديل عرض الأيقونات", "Toggle Icons / Workspace")}
          >
            <SettingsIcon className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <div
              className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold truncate"
              style={{ color: "var(--text-primary)" }}
            >
              <span>{lbl("لوحة الإعدادات", "Settings")}</span>
              {activeView === "detail" && currentCategoryObj && (
                <>
                  <span className="opacity-35">/</span>
                  <span className="truncate font-bold" style={{ color: "var(--text-muted)" }}>
                    {lbl(currentCategoryObj.label_ar, currentCategoryObj.label_en)}
                  </span>
                </>
              )}
              {activeView === "detail" && currentTabObj && (
                <>
                  <span className="opacity-35">/</span>
                  <span className="truncate" style={{ color: "var(--brand-primary)" }}>
                    {lbl(currentTabObj.label_ar, currentTabObj.label_en)}
                  </span>
                </>
              )}
            </div>
            {activeView === "detail" && currentTabObj && (
              <div className="text-[11px] truncate hidden sm:block" style={{ color: "var(--text-muted)" }}>
                {lbl(currentTabObj.subLabel_ar, currentTabObj.subLabel_en)}
              </div>
            )}
          </div>
        </div>

        {/* Right Controls: Search + Language + Overview Grid + PDF + AI + Fullscreen */}
        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          <div className="relative w-36 sm:w-48 shrink-0">
            <Search
              className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lbl("بحث في الإعدادات...", "Search settings...")}
              className="w-full h-7 rounded-lg ps-8 pe-6 text-[11px] focus:outline-none transition"
              style={{
                backgroundColor: "var(--bg-app)",
                border: "1px solid var(--border-default)",
                color: "var(--text-primary)",
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute end-1.5 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100 cursor-pointer"
                style={{ color: "var(--text-primary)" }}
                aria-label="Clear"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div
            className="inline-flex items-center rounded-lg p-0.5 shrink-0"
            style={{
              backgroundColor: "var(--bg-app)",
              border: "1px solid var(--border-default)",
            }}
            title={lbl("لغة المنظومة", "System Language")}
          >
            <Globe className="w-3 h-3 mx-1 shrink-0" style={{ color: "var(--text-muted)" }} />
            {LANG_MODE_OPTIONS.map((opt) => {
              const isLangActive = langMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleChangeSystemLangMode(opt.id)}
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                    isLangActive ? "text-white shadow-2xs" : "hover:opacity-80"
                  }`}
                  style={
                    isLangActive
                      ? { backgroundColor: "var(--brand-primary)" }
                      : { color: "var(--text-muted)" }
                  }
                >
                  {opt.id === "ar" ? "AR" : opt.id === "bi" ? "AR/EN" : "EN"}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setActiveView((v) => (v === "icons" ? "detail" : "icons"))}
            className="h-7 px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 transition cursor-pointer shrink-0 border whitespace-nowrap"
            style={
              activeView === "icons"
                ? {
                    backgroundColor: "var(--brand-primary)",
                    borderColor: "var(--brand-primary)",
                    color: "#ffffff",
                  }
                : {
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }
            }
            title={lbl("عرض الأيقونات", "Icons Grid View")}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{lbl("الأيقونات", "Icons")}</span>
          </button>

          <button
            type="button"
            onClick={() => generateSystemGuidePdf({ settings, lang: langMode, mode: "download" })}
            className="w-7 h-7 rounded-lg border flex items-center justify-center transition cursor-pointer shrink-0 hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
            title={lbl("تحميل دليل النظام (PDF)", "Download System Guide (PDF)")}
          >
            <FileDown className="w-3.5 h-3.5" />
          </button>

          {checkPerm(user, "ai.view") && (
            <button
              type="button"
              onClick={() => handleSelectTab("ai-architect")}
              className="w-7 h-7 rounded-lg border flex items-center justify-center transition cursor-pointer shrink-0"
              style={
                activeTab === "ai-architect" && activeView === "detail"
                  ? {
                      backgroundColor: "var(--brand-primary)",
                      borderColor: "var(--brand-primary)",
                      color: "#ffffff",
                    }
                  : {
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "#f59e0b",
                    }
              }
              title={lbl("الذكاء الاصطناعي للمنظومة", "AeroOps AI Assistant")}
            >
              <Sparkles className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            className="w-7 h-7 rounded-lg border flex items-center justify-center transition cursor-pointer shrink-0"
            style={
              isFullscreen
                ? {
                    backgroundColor: "var(--brand-primary)",
                    borderColor: "var(--brand-primary)",
                    color: "#ffffff",
                  }
                : {
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }
            }
            title={isFullscreen ? lbl("إنهاء ملء الشاشة", "Exit Fullscreen") : lbl("ملء الشاشة", "Fullscreen")}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* ═══ Quick Search Results Strip ═══ */}
      {searchQuery.trim() && (
        <div
          className="rounded-xl p-2 shrink-0"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px solid var(--border-default)",
          }}
        >
          {searchResults.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-2 text-xs" style={{ color: "var(--text-muted)" }}>
              <Search className="w-4 h-4 opacity-60" />
              <span>{lbl("لا توجد مهام مطابقة للبحث", "No matching settings tasks")}</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
              {searchResults.map((tab) => {
                const Icon = tab.icon;
                const accent = CATEGORY_ACCENTS[tab.categoryId] || CATEGORY_ACCENTS.system;
                const titleTxt = lbl(tab.label_ar, tab.label_en);
                const descTxt = lbl(tab.subLabel_ar, tab.subLabel_en);
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectTab(tab.id)}
                    className="rounded-lg border p-2 flex items-center gap-2.5 text-start transition hover:border-sky-500/60 cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${accent}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                        {titleTxt}
                      </div>
                      <div className="text-[10.5px] truncate" style={{ color: "var(--text-muted)" }}>
                        {descTxt}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════
       * VIEW 1: MODERN ICON-GRID SETTINGS LAUNCHER (DEFAULT)
       * ═══════════════════════════════════════════════════════════ */}
      {activeView === "icons" ? (
        <div className="flex-1 min-h-0 overflow-y-auto px-0.5 pb-4">
          <div className="space-y-5 max-w-[1400px] mx-auto pt-1">
            {accessibleCategories.map((cat) => {
              const CatIcon = cat.icon;
              const accent = CATEGORY_ACCENTS[cat.id] || CATEGORY_ACCENTS.system;
              const catTitle = lbl(cat.label_ar, cat.label_en);
              const catDesc = lbl(cat.desc_ar, cat.desc_en);
              return (
                <section key={cat.id} className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${accent}`}>
                        <CatIcon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <h3
                          className="text-xs sm:text-[13px] font-bold truncate"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {catTitle}
                        </h3>
                        <p
                          className="text-[11px] truncate hidden sm:block"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {catDesc}
                        </p>
                      </div>
                    </div>
                    <span
                      className="text-[11px] font-mono tabular-nums shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {cat.count}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
                    {cat.tabs.map((tb) => {
                      const TbIcon = tb.icon;
                      const tbTitle = lbl(tb.label_ar, tb.label_en);
                      const tbDesc = lbl(tb.subLabel_ar, tb.subLabel_en);
                      return (
                        <button
                          key={tb.id}
                          type="button"
                          onClick={() => handleSelectTab(tb.id)}
                          className="group rounded-2xl border p-4 flex flex-col items-center text-center gap-2.5 transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-500/60 hover:shadow-sm cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-card)",
                            borderColor: "var(--border-default)",
                          }}
                        >
                          <div
                            className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${accent}`}
                          >
                            <TbIcon className="w-5.5 h-5.5" />
                          </div>
                          <div className="min-w-0 w-full space-y-0.5">
                            <div
                              className="text-xs font-bold leading-snug line-clamp-1 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {tbTitle}
                            </div>
                            <div
                              className="text-[10.5px] leading-snug line-clamp-2 min-h-[26px]"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {tbDesc}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      ) : (
        /* ═══════════════════════════════════════════════════════════
         * VIEW 2: EXECUTIVE SPLIT SETTINGS WORKSPACE
         * Left Categorized Navigation Sidebar + Full-Width Content
         * ═══════════════════════════════════════════════════════════ */
        <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
          {/* Top Immersive Header Bar with Back to Hub & Category Tabs */}
          <div
            className="rounded-xl border p-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-xs"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
          >
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveView("icons")}
                className="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--brand-primary)",
                }}
              >
                <span>←</span>
                <span>{lbl("الرئيسية", "Settings Hub")}</span>
              </button>
              <div className="flex items-center gap-2">
                {currentTabObj && (() => {
                  const IconComponent = currentTabObj.icon;
                  return (
                    <div className="flex items-center gap-2">
                      <div
                        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-white"
                        style={{ background: "var(--brand-gradient)" }}
                      >
                        <IconComponent className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                        {lbl(currentTabObj.label_ar, currentTabObj.label_en)}
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {currentCategoryTabs.map((tab) => {
                const TabIcon = tab.icon;
                const isAct = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectTab(tab.id)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 border transition cursor-pointer"
                    style={
                      isAct
                        ? {
                            backgroundColor: "var(--brand-primary)",
                            color: "white",
                            borderColor: "transparent",
                          }
                        : {
                            backgroundColor: "var(--bg-app)",
                            borderColor: "var(--border-default)",
                            color: "var(--text-primary)",
                          }
                    }
                  >
                    <TabIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{lbl(tab.label_ar, tab.label_en)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main Full-Width Immersive Content Area */}
          <div className="flex-1 min-w-0 min-h-0 overflow-y-auto pb-4">
            {activeTab === "general" && (
              <GeneralTab
                settings={settings}
                setSettings={setSettings}
                lang={langMode}
                setLang={setLang}
                onChangeSystemLangMode={handleChangeSystemLangMode}
                user={user}
                t={t}
              />
            )}
            {activeTab === "ai-architect" && (
              <div className={isFullscreen ? "h-full min-h-[420px]" : "h-[calc(100vh-11rem)] min-h-[420px]"}>
                <AiSystemArchitectTab
                  settings={settings}
                  setSettings={setSettings}
                  user={user}
                  setSyncStatus={setSyncStatus}
                  setTab={setTab}
                />
              </div>
            )}
            {activeTab === "fleet-setup" && (
              <SettingsFleetManager
                fleet={fleet}
                rawFleet={rawFleet}
                setFleet={setFleet}
                camoList={camoList}
                setCamoList={setCamoList}
                melList={melList}
                setSyncStatus={setSyncStatus}
              />
            )}
            {activeTab === "crew-setup" && (
              <SettingsCrewManager
                crew={crew}
                setCrew={setCrew}
                fleet={fleet}
                users={users}
                setUsers={setUsers}
                settings={settings}
                setSyncStatus={setSyncStatus}
              />
            )}
            {activeTab === "positions" && (
              <PositionsSettingsTab
                settings={settings}
                setSettings={setSettings}
                fleet={fleet}
                t={t}
                lang={effectiveLang}
                langMode={langMode}
                setSyncStatus={setSyncStatus}
              />
            )}
            {activeTab === "appearance" && (
              <AppearanceTab
                settings={settings}
                setSettings={setSettings}
                lang={langMode}
                user={user}
                t={t}
                flights={flights}
                fleet={fleet}
                crew={crew}
              />
            )}
            {activeTab === "dashboards" && (
              <DashboardSettingsTab
                roles={roles}
                users={users}
                flights={flights}
                crew={crew}
                fleet={fleet}
                camoList={camoList}
                melList={melList}
                leave={leave}
                roster={roster}
                standby={standby}
                training={training}
                auditLogs={auditLogs}
                loginHistory={loginHistory}
                settings={settings}
                setTab={setTab}
                lang={effectiveLang}
                langMode={langMode}
              />
            )}
            {activeTab === "sounds" && <SoundsTab lang={langMode} t={t} user={user} />}
            {activeTab === "email" && (
              <EmailModule
                crew={crew}
                users={users}
                setSyncStatus={setSyncStatus}
              />
            )}
            {activeTab === "users" && (
              <UsersModule
                users={users}
                setUsers={setUsers}
                roles={roles}
                crew={crew}
                setCrew={setCrew}
                fleet={fleet}
                settings={settings}
                lang={effectiveLang}
                langMode={langMode}
                setSyncStatus={setSyncStatus}
              />
            )}
            {activeTab === "departments" && (
              <DepartmentsSettingsTab
                settings={settings}
                setSettings={setSettings}
                users={users}
                setSyncStatus={setSyncStatus}
              />
            )}
            {activeTab === "units" && (
              <UnitsSettingsTab
                settings={settings}
                setSettings={setSettings}
                users={users}
                crew={crew}
                setSyncStatus={setSyncStatus}
              />
            )}
            {activeTab === "roles" && (
              <RolesModule
                roles={roles}
                setRoles={setRoles}
                setSyncStatus={setSyncStatus}
                users={users}
              />
            )}
            {activeTab === "login-history" && (
              <LoginHistoryModule
                loginHistory={loginHistory}
                setLoginHistory={setLoginHistory}
                currentUser={user}
              />
            )}
            {activeTab === "audit-log" && (
              <AuditLogModule auditLogs={auditLogs} setAuditLogs={setAuditLogs} />
            )}
            {activeTab === "data-management" && (
              <DataManagementTab
                user={user}
                settings={settings}
                lang={langMode}
                setSyncStatus={setSyncStatus}
              />
            )}
            {activeTab === "whatsapp" && (
              <WhatsAppModule
                crew={crew}
                users={users}
                setSyncStatus={setSyncStatus}
              />
            )}
            {activeTab === "whatsappSettings" && (
              <WhatsAppSettingsTab />
            )}
            {activeTab === "permissions" && (
              <PermissionsModule
                roles={roles}
                setRoles={setRoles}
                setSyncStatus={setSyncStatus}
                users={users}
              />
            )}
            {activeTab === "flight-settings" && (
              <FlightSettingsTab lang={effectiveLang} langMode={langMode} t={t} user={user} />
            )}
            {activeTab === "groundServices" && (
              <GroundServicesSettingsTab
                settings={settings}
                setSettings={setSettings}
                users={users}
                setUsers={setUsers}
                user={user}
                t={t}
              />
            )}
            {activeTab === "messages-settings" && (
              <MessagesSettingsTab
                settings={settings}
                setSettings={setSettings}
                users={users}
                setUsers={setUsers}
              />
            )}
            {activeTab === "reports-settings" && (
              <ReportsSettingsTab
                settings={settings}
                setSettings={setSettings}
                users={users}
                setUsers={setUsers}
              />
            )}
            {activeTab === "lease-templates" && (
              <LeaseTemplatesSettingsTab fleet={fleet} />
            )}
            {activeTab === "ftl-settings" && (
              <FtlSettingsTab
                settings={settings}
                setSettings={setSettings}
                setSyncStatus={setSyncStatus}
              />
            )}
            {activeTab === "airports" && (
              <AirportsManagementTab lang={effectiveLang} langMode={langMode} t={t} user={user} />
            )}
            {activeTab === "special-docs" && (
              <SpecialDocumentsTab
                flights={flights}
                fleet={fleet}
                camoList={camoList}
                crew={crew}
                settings={settings}
                user={user}
                langMode={langMode}
                setSyncStatus={setSyncStatus}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
 * GENERAL TAB
 * ═══════════════════════════════════════════════════════════ */
function GeneralTab({ settings, setSettings, lang, setLang, onChangeSystemLangMode, user, t }) {
  const [draft, setDraft] = useState(settings || {});
  const [saving, setSaving] = useState(false);

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const logoRef = useRef();

  const [uploadingStamp, setUploadingStamp] = useState(false);
  const [stampError, setStampError] = useState(false);
  const stampRef = useRef();

  useEffect(() => {
    setDraft(settings || {});
    setLogoError(false);
    setStampError(false);
  }, [settings]);

  const editable = checkPerm(user, "settings.general_edit");
  const canUploadLogo = checkPerm(user, "settings.logo_upload");
  const canRemoveLogo = checkPerm(user, "settings.logo_remove");
  const canViewStamp = checkPerm(user, "settings.view_stamp");
  const canEditStamp = checkPerm(user, "settings.edit_stamp");

  const uploadLogo = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) {
      showToast("⚠️ الحد الأقصى 2 MB");
      if (logoRef.current) logoRef.current.value = "";
      return;
    }
    if (!f.type.startsWith("image/")) {
      showToast("⚠️ الرجاء اختيار صورة");
      if (logoRef.current) logoRef.current.value = "";
      return;
    }
    setUploadingLogo(true);
    try {
      const r = await uploadFile(f, "logos");
      if (!r || !r.fileUrl) throw new Error("لم يُرجع رابط الملف");
      const updated = { ...draft, logo: r.fileUrl };
      setDraft(updated);
      setLogoError(false);
      await settingsAPI.save({ logo: r.fileUrl });
      const fresh = await settingsAPI.get();
      setSettings(fresh || updated);
      showToast("✅ " + (t.logoUploaded || "تم رفع الشعار"));
    } catch (err) {
      showToast("❌ " + (t.failedUpload || "فشل الرفع") + "\n\n" + err.message);
    } finally {
      setUploadingLogo(false);
      if (logoRef.current) logoRef.current.value = "";
    }
  };

  const uploadStamp = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) {
      showToast("⚠️ الحد الأقصى 2 MB");
      if (stampRef.current) stampRef.current.value = "";
      return;
    }
    if (!f.type.startsWith("image/")) {
      showToast("⚠️ الرجاء اختيار صورة");
      if (stampRef.current) stampRef.current.value = "";
      return;
    }
    setUploadingStamp(true);
    try {
      const r = await uploadFile(f, "stamps");
      if (!r || !r.fileUrl) throw new Error("لم يُرجع رابط الملف");
      const updated = { ...draft, stamp: r.fileUrl };
      setDraft(updated);
      setStampError(false);
      await settingsAPI.save({ stamp: r.fileUrl });
      const fresh = await settingsAPI.get();
      setSettings(fresh || updated);
      showToast("✅ تم رفع الختم");
    } catch (err) {
      showToast("❌ فشل رفع الختم\n\n" + err.message);
    } finally {
      setUploadingStamp(false);
      if (stampRef.current) stampRef.current.value = "";
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const chosenTf = draft.timeFormat === "12" ? "12" : "24";
      const chosenTm = draft.timeMode === "LOCAL" ? "LOCAL" : "UTC";
      const chosenLangMode = normalizeLangMode(lang);
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem("aeroops.timeFormat", chosenTf);
          window.localStorage.setItem("aeroops.timeMode", chosenTm);
        } catch {}
        window.__AEROOPS_TIME_FORMAT = chosenTf;
        window.__AEROOPS_TIME_MODE = chosenTm;
        window.dispatchEvent(
          new CustomEvent("aeroops:timeFormatChanged", { detail: chosenTf })
        );
        window.dispatchEvent(
          new CustomEvent("aeroops:timeModeChanged", { detail: chosenTm })
        );
      }
      await settingsAPI.save({
        ...draft,
        timeFormat: chosenTf,
        timeMode: chosenTm,
        languageMode: chosenLangMode,
      });
      const fresh = await settingsAPI.get();
      setSettings({
        ...(fresh || draft),
        timeFormat: chosenTf,
        timeMode: chosenTm,
        languageMode: chosenLangMode,
      });
      showToast("✅ " + (t.settingsSaved || "تم الحفظ"));
    } catch (e) {
      showToast("❌ " + (t.failedSave || "فشل الحفظ") + ": " + e.message);
    } finally {
      setSaving(false);
    }
  };

  const removeLogo = async () => {
    if (!canRemoveLogo) return;
    if (!(await confirmAction("إزالة الشعار؟"))) return;
    const updated = { ...draft, logo: "" };
    setDraft(updated);
    setLogoError(false);
    try {
      await settingsAPI.save({ logo: "" });
      const fresh = await settingsAPI.get();
      setSettings(fresh || updated);
    } catch (e) {
      console.error(e);
    }
  };

  const removeStamp = async () => {
    if (!canEditStamp) return;
    if (!(await confirmAction("إزالة الختم؟"))) return;
    const updated = { ...draft, stamp: "" };
    setDraft(updated);
    setStampError(false);
    try {
      await settingsAPI.save({ stamp: "" });
      const fresh = await settingsAPI.get();
      setSettings(fresh || updated);
    } catch (e) {
      console.error(e);
    }
  };

  const sectionStyle = {
    backgroundColor: "var(--bg-card)",
    border: "1px solid var(--border-default)",
    boxShadow: "var(--shadow-sm)",
  };

  const langMode = normalizeLangMode(lang);
  const lbl = (ar, en) => biText(langMode, ar, en);

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-2 items-start">
      {!editable && (
        <div className="lg:col-span-12 p-2 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-500 text-xs font-bold flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" /> {t.readOnly || lbl("عرض فقط", "Read-only")}
        </div>
      )}

      {/* Left Column (8 cols): Company Identity & Time/Language Standards */}
      <section className="lg:col-span-8 p-2.5 rounded-lg space-y-2" style={sectionStyle}>
        <div className="flex items-center justify-between pb-1.5 border-b" style={{ borderColor: "var(--border-default)" }}>
          <h4 className="text-xs font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
            <div className="w-6 h-6 rounded-md flex items-center justify-center" style={{ backgroundColor: "var(--bg-app)", color: "var(--brand-primary)" }}>
              <Globe className="w-3.5 h-3.5" />
            </div>
            <span>{lbl("الهوية التشغيلية والمعايير الزمنية", "Company Identity & Operational Standards")}</span>
          </h4>
          <button
            disabled={!editable || saving}
            onClick={save}
            className="px-3 py-1 disabled:opacity-50 text-white rounded-md text-[11px] flex items-center gap-1 font-bold transition hover:opacity-95 cursor-pointer"
            style={{
              background: "var(--brand-gradient)",
              boxShadow: "var(--shadow-sm)",
            }}
          >
            <Save className="w-3 h-3" />
            <span>{saving ? "…" : t.saveChanges || lbl("حفظ التغييرات", "Save Changes")}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Field label={t.companyName || "Company Name (EN)"}>
            <Input
              disabled={!editable}
              value={draft.companyName || ""}
              onChange={(e) => setDraft({ ...draft, companyName: e.target.value })}
            />
          </Field>

          <Field label={t.companyNameAr || "Company Name (AR)"}>
            <Input
              disabled={!editable}
              value={draft.companyNameAr || ""}
              onChange={(e) => setDraft({ ...draft, companyNameAr: e.target.value })}
            />
          </Field>

          <Field label={t.operatorCode || "Operator Code"}>
            <div className="relative">
              <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                <Hash className="w-3.5 h-3.5" style={{ color: "var(--brand-primary)" }} />
              </div>
              <Input
                disabled={!editable}
                value={draft.operatorCode || ""}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    operatorCode: e.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9]/g, "")
                      .slice(0, 8),
                  })
                }
                placeholder="EACS"
                maxLength={8}
                className="pl-9 font-mono font-bold tracking-widest"
                style={{
                  letterSpacing: "2px",
                  fontSize: "13px",
                  color: "var(--brand-primary)",
                }}
              />
            </div>
          </Field>

          <Field label={t.country || lbl("الدولة", "Country")}>
            <Input
              disabled={!editable}
              value={draft.country || ""}
              onChange={(e) => setDraft({ ...draft, country: e.target.value })}
              placeholder="Libya / ليبيا"
            />
          </Field>

          <Field label={lbl("نظام عرض الساعات (12H / 24H)", "Hour Format System (12H / 24H)")}>
            <Select
              disabled={!editable}
              value={draft.timeFormat || "24"}
              onChange={(e) => {
                const nextTf = e.target.value === "12" ? "12" : "24";
                setDraft({ ...draft, timeFormat: nextTf });
                if (typeof window !== "undefined") {
                  try {
                    window.localStorage.setItem("aeroops.timeFormat", nextTf);
                  } catch {}
                  window.__AEROOPS_TIME_FORMAT = nextTf;
                  window.dispatchEvent(new CustomEvent("aeroops:timeFormatChanged", { detail: nextTf }));
                }
                setSettings((prev) => ({ ...(prev || {}), timeFormat: nextTf }));
              }}
            >
              <option value="24">
                {lbl("24 ساعة (مثال: 14:30) — قياسي", "24 Hours (e.g. 14:30) — Standard")}
              </option>
              <option value="12">
                {lbl("12 ساعة (مثال: 02:30 PM)", "12 Hours (e.g. 02:30 PM)")}
              </option>
            </Select>
          </Field>

          <Field label={lbl("نطاق التوقيت المعتمد (زولو / محلي)", "Base Time Mode (Zulu / Local)")}>
            <Select
              disabled={!editable}
              value={draft.timeMode === "LOCAL" ? "LOCAL" : "UTC"}
              onChange={(e) => {
                const nextTm = e.target.value === "LOCAL" ? "LOCAL" : "UTC";
                setDraft({ ...draft, timeMode: nextTm });
                if (typeof window !== "undefined") {
                  try {
                    window.localStorage.setItem("aeroops.timeMode", nextTm);
                  } catch {}
                  window.__AEROOPS_TIME_MODE = nextTm;
                  window.dispatchEvent(new CustomEvent("aeroops:timeModeChanged", { detail: nextTm }));
                }
                setSettings((prev) => ({ ...(prev || {}), timeMode: nextTm }));
              }}
            >
              <option value="UTC">
                {lbl("توقيت زولو العالمي (UTC / Zulu) — المعيار الجوي", "Zulu Universal Time (UTC / Zulu) — Aviation Standard")}
              </option>
              <option value="LOCAL">
                {lbl("التوقيت المحلي للجهاز (Local Time)", "Device Local Time")}
              </option>
            </Select>
          </Field>

          <div className="sm:col-span-2 p-2.5 rounded-xl border space-y-2" style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                <Globe className="w-3.5 h-3.5" style={{ color: "var(--brand-primary)" }} />
                <span>{lbl("توحيد لغة المنظومة (تغيير اللغة من الإعدادات فقط)", "Unified System Language (Controlled Exclusively from Settings)")}</span>
              </div>
              <span className="text-[10.5px] font-mono" style={{ color: "var(--text-muted)" }}>
                {langMode === "ar"
                  ? "AR · RTL"
                  : langMode === "bi"
                  ? "AR + EN · RTL"
                  : "EN · LTR"}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {LANG_MODE_OPTIONS.map((opt) => {
                const isSel = langMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChangeSystemLangMode
                        ? onChangeSystemLangMode(opt.id)
                        : setLang?.(opt.id)
                    }
                    className={`p-2 rounded-xl border text-start transition cursor-pointer flex flex-col gap-0.5 ${
                      isSel ? "ring-1 ring-sky-500/40" : "hover:opacity-90"
                    }`}
                    style={{
                      backgroundColor: isSel ? "rgba(37, 99, 235, 0.1)" : "var(--bg-card)",
                      borderColor: isSel ? "var(--brand-primary)" : "var(--border-default)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className="text-xs font-extrabold"
                        style={{ color: isSel ? "var(--brand-primary)" : "var(--text-primary)" }}
                      >
                        {lbl(opt.label_ar, opt.label_en)}
                      </span>
                      <span
                        className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded"
                        style={{
                          backgroundColor: isSel ? "var(--brand-primary)" : "var(--bg-app)",
                          color: isSel ? "#ffffff" : "var(--text-muted)",
                        }}
                      >
                        {opt.short}
                      </span>
                    </div>
                    <div className="text-[10px] leading-snug" style={{ color: "var(--text-muted)" }}>
                      {lbl(opt.desc_ar, opt.desc_en)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Right Column (4 cols): Compact Logo + Stamp + System Guide PDF */}
      <div className="lg:col-span-4 space-y-2">
        {/* Logo & Stamp Side-by-Side */}
        <div className="grid grid-cols-2 gap-2">
          <section className="p-2.5 rounded-lg flex flex-col items-center gap-1.5" style={sectionStyle}>
            <h4 className="text-[11px] font-bold flex items-center gap-1 self-start" style={{ color: "var(--text-primary)" }}>
              <Camera className="w-3 h-3" style={{ color: "var(--brand-primary)" }} />
              <span>{t.companyLogo || lbl("الشعار", "Logo")}</span>
            </h4>
            <div
              className="w-14 h-14 rounded-lg overflow-hidden border border-dashed flex items-center justify-center"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
              }}
            >
              {logoToDisplayUrl(draft.logo) && !logoError ? (
                <img
                  src={logoToDisplayUrl(draft.logo)}
                  alt="logo"
                  className="w-full h-full object-contain p-1"
                  onError={() => setLogoError(true)}
                />
              ) : (
                <Plane className="w-5 h-5" style={{ color: "var(--text-muted)", opacity: 0.4 }} />
              )}
            </div>
            <div className="flex gap-1 flex-wrap justify-center">
              <button
                type="button"
                disabled={!canUploadLogo || uploadingLogo}
                onClick={() => logoRef.current?.click()}
                className="px-2 py-0.5 rounded text-white text-[10.5px] font-bold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                style={{ background: "var(--brand-gradient)" }}
              >
                <Upload className="w-2.5 h-2.5" />
                <span>{uploadingLogo ? "…" : lbl("رفع", "Upload")}</span>
              </button>
              {draft.logo && canRemoveLogo && (
                <button
                  type="button"
                  onClick={removeLogo}
                  className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10.5px] font-bold hover:bg-rose-500/25 cursor-pointer"
                >
                  {lbl("إزالة", "Remove")}
                </button>
              )}
            </div>
            <input ref={logoRef} type="file" accept="image/*" onChange={uploadLogo} className="hidden" />
          </section>

          <section className="p-2.5 rounded-lg flex flex-col items-center gap-1.5" style={sectionStyle}>
            <h4 className="text-[11px] font-bold flex items-center gap-1 self-start" style={{ color: "var(--text-primary)" }}>
              <ImageIcon className="w-3 h-3" style={{ color: "var(--brand-primary)" }} />
              <span>{t.stamp || lbl("الختم", "Stamp")}</span>
            </h4>
            <div
              className="w-14 h-14 rounded-lg overflow-hidden border border-dashed flex items-center justify-center"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
              }}
            >
              {!canViewStamp ? (
                <Lock className="w-4 h-4" style={{ color: "var(--text-muted)" }} />
              ) : logoToDisplayUrl(draft.stamp) && !stampError ? (
                <img
                  src={logoToDisplayUrl(draft.stamp)}
                  alt="stamp"
                  className="w-full h-full object-contain p-1"
                  onError={() => setStampError(true)}
                />
              ) : (
                <ImageIcon className="w-5 h-5" style={{ color: "var(--text-muted)", opacity: 0.4 }} />
              )}
            </div>
            <div className="flex gap-1 flex-wrap justify-center">
              <button
                type="button"
                disabled={!canEditStamp || uploadingStamp}
                onClick={() => stampRef.current?.click()}
                className="px-2 py-0.5 rounded text-white text-[10.5px] font-bold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                style={{ background: "var(--brand-gradient)" }}
              >
                <Upload className="w-2.5 h-2.5" />
                <span>{uploadingStamp ? "…" : lbl("رفع", "Upload")}</span>
              </button>
              {draft.stamp && canEditStamp && (
                <button
                  type="button"
                  onClick={removeStamp}
                  className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10.5px] font-bold hover:bg-rose-500/25 cursor-pointer"
                >
                  {lbl("إزالة", "Remove")}
                </button>
              )}
            </div>
            <div className="flex items-center justify-between pt-1.5 w-full text-[10px] px-1 border-t mt-1" style={{ borderColor: "var(--border-default)" }}>
              <span className="font-bold truncate" style={{ color: "var(--text-primary)" }}>
                {lbl("تفعيل الختم بالمنظومة", "Enable System Stamp")}
              </span>
              <input
                type="checkbox"
                checked={draft.stampEnabled !== false}
                onChange={async (e) => {
                  const val = e.target.checked;
                  const updated = { ...draft, stampEnabled: val };
                  setDraft(updated);
                  try {
                    await settingsAPI.save({ stampEnabled: val });
                    const fresh = await settingsAPI.get();
                    setSettings(fresh || updated);
                  } catch {}
                }}
                className="w-3.5 h-3.5 accent-sky-600 cursor-pointer shrink-0"
              />
            </div>
            <input ref={stampRef} type="file" accept="image/*" onChange={uploadStamp} className="hidden" />
          </section>
        </div>

        {/* Executive System Guide & Features PDF Card */}
        <section className="p-2.5 rounded-lg space-y-2" style={sectionStyle}>
          <div className="flex items-center gap-1.5">
            <div className="w-7 h-7 rounded-md flex items-center justify-center shrink-0" style={{ backgroundColor: "var(--bg-app)", color: "var(--brand-primary)" }}>
              <BookOpen className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <h4 className="text-[11.5px] font-bold truncate" style={{ color: "var(--text-primary)" }}>
                {lbl("الدليل الشامل لطريقة عمل ومزايا النظام (PDF)", "System Guide & Features (PDF)")}
              </h4>
              <p className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  `محدّث تلقائياً (${SYSTEM_GUIDE_VERSION} · ${SYSTEM_GUIDE_UPDATED_AT} · ${getAllPermissionKeys().length} صلاحية) — عربي / إنجليزي / باللغتين`,
                  `Auto-synced (${SYSTEM_GUIDE_VERSION} · ${SYSTEM_GUIDE_UPDATED_AT} · ${getAllPermissionKeys().length} perms) — AR / EN / Both`
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => generateSystemGuidePdf({ settings: draft, lang: "ar", mode: "download" })}
              className="px-2 py-1.5 rounded-md text-white text-[11px] font-bold flex items-center justify-center gap-1 transition hover:opacity-95 cursor-pointer"
              style={{ background: "var(--brand-gradient)" }}
            >
              <FileDown className="w-3 h-3" />
              <span>{lbl("عربي AR", "AR PDF")}</span>
            </button>

            <button
              type="button"
              onClick={() => generateSystemGuidePdf({ settings: draft, lang: "en", mode: "download" })}
              className="px-2 py-1.5 rounded-md text-[11px] font-bold border flex items-center justify-center gap-1 transition cursor-pointer"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <FileDown className="w-3 h-3" />
              <span>{lbl("إنجليزي EN", "EN PDF")}</span>
            </button>

            <button
              type="button"
              onClick={() => generateSystemGuidePdf({ settings: draft, lang: "bi", mode: "download" })}
              className="px-2 py-1.5 rounded-md text-[11px] font-bold border border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 flex items-center justify-center gap-1 transition cursor-pointer"
            >
              <FileDown className="w-3 h-3" />
              <span>{lbl("باللغتين", "AR + EN")}</span>
            </button>

            <button
              type="button"
              onClick={() => generateSystemGuidePdf({ settings: draft, lang: langMode, mode: "preview" })}
              className="px-2 py-1.5 rounded-md text-[11px] font-bold border flex items-center justify-center gap-1 transition cursor-pointer"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <Eye className="w-3 h-3" />
              <span>{lbl("معاينة", "Preview")}</span>
            </button>
          </div>
        </section>

        {/* System Risk Assessment (SMS / ICAO Annex 19) Download Card */}
        <section className="p-2.5 rounded-lg space-y-2 border border-rose-500/35 bg-rose-500/5" style={sectionStyle}>
          <div className="flex items-center gap-1.5">
            <div className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 bg-rose-600/15 text-rose-600 dark:text-rose-400">
              <ShieldAlert className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <h4 className="text-[11.5px] font-bold truncate" style={{ color: "var(--text-primary)" }}>
                {lbl("تقييم مخاطر المنظومة (Risk Assessment · SMS)", "System Risk Assessment (SMS / ICAO Annex 19)")}
              </h4>
              <p className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  `محدّث تلقائياً (${SYSTEM_GUIDE_VERSION} · ${SYSTEM_GUIDE_UPDATED_AT}) — مصفوفة 5×5 + 12 خطر تشغيلي وأمني`,
                  `Auto-synced (${SYSTEM_GUIDE_VERSION} · ${SYSTEM_GUIDE_UPDATED_AT}) — 5×5 Matrix + 12 Hazards`
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            <button
              type="button"
              onClick={() => generateRiskAssessmentPdf({ settings: draft, lang: "ar", mode: "download" })}
              className="px-2 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
            >
              <FileDown className="w-3 h-3" />
              <span>{lbl("عربي AR", "AR PDF")}</span>
            </button>

            <button
              type="button"
              onClick={() => generateRiskAssessmentPdf({ settings: draft, lang: "en", mode: "download" })}
              className="px-2 py-1.5 rounded-md text-[11px] font-bold border flex items-center justify-center gap-1 transition cursor-pointer"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <FileDown className="w-3 h-3" />
              <span>{lbl("إنجليزي EN", "EN PDF")}</span>
            </button>

            <button
              type="button"
              onClick={() => generateRiskAssessmentPdf({ settings: draft, lang: "bi", mode: "download" })}
              className="px-2 py-1.5 rounded-md text-[11px] font-bold border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 flex items-center justify-center gap-1 transition cursor-pointer"
            >
              <FileDown className="w-3 h-3" />
              <span>{lbl("باللغتين", "AR + EN")}</span>
            </button>

            <button
              type="button"
              onClick={() => exportRiskAssessmentCsv({ settings: draft })}
              className="px-2 py-1.5 rounded-md text-[11px] font-bold border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-1 transition cursor-pointer"
            >
              <FileDown className="w-3 h-3" />
              <span>Excel CSV</span>
            </button>

            <button
              type="button"
              onClick={() => generateRiskAssessmentPdf({ settings: draft, lang: langMode, mode: "preview" })}
              className="px-2 py-1.5 rounded-md text-[11px] font-bold border flex items-center justify-center gap-1 transition cursor-pointer"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <Eye className="w-3 h-3" />
              <span>{lbl("معاينة", "Preview")}</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
 * SOUNDS TAB
 * ═══════════════════════════════════════════════════════════ */
function SoundsTab({ lang, t, user }) {
  const langMode = normalizeLangMode(lang);
  const lbl = (ar, en) => biText(langMode, ar, en);
  const {
    soundsEnabled,
    setSoundsEnabled,
    soundsVolume,
    setSoundsVolume,
    alertSoundsEnabled,
    setAlertSoundsEnabled,
  } = useSounds();

  const [notifConfig, setNotifConfig] = useState(() => getNotificationSettings());
  const [history, setHistory] = useState(() => getNotificationHistory());
  const [browserPerm, setBrowserPerm] = useState(() =>
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "unsupported"
  );

  const canEdit = checkPerm(user, "settings.sounds_edit");

  const updateConfig = (patch) => {
    if (!canEdit) return;
    const updated = saveNotificationSettings(patch);
    setNotifConfig(updated);
    if ("systemSounds" in patch) setSoundsEnabled(patch.systemSounds);
    if ("alertSounds" in patch) setAlertSoundsEnabled(patch.alertSounds);
    if ("volume" in patch) setSoundsVolume(patch.volume);
    showToast(lbl("✅ تم حفظ إعدادات الأصوات والإشعارات", "✅ Audio & notification settings saved"), "success");
  };

  const handleRequestBrowserPerm = async () => {
    const res = await requestBrowserNotificationPermission();
    setBrowserPerm(res);
    if (res === "granted") {
      updateConfig({ browserPush: true });
      showToast(lbl("✅ تم تفعيل إشعارات المتصفح بنجاح", "✅ Browser notifications enabled"), "success");
    } else {
      showToast(lbl("⚠️ تم رفض إذن إشعارات المتصفح أو غير مدعوم", "⚠️ Browser notifications denied or unsupported"), "warning");
    }
  };

  const handleClearHistory = () => {
    clearNotificationHistory();
    setHistory([]);
    showToast(lbl("تم مسح سجل الإشعارات", "Notification log cleared"), "info");
  };

  const cardStyle = {
    backgroundColor: "var(--bg-card)",
    border: "1px solid var(--border-default)",
    boxShadow: "var(--shadow-sm)",
  };
  const innerStyle = {
    backgroundColor: "var(--bg-app)",
    border: "1px solid var(--border-default)",
  };

  const SOUND_ICON_MAP = {
    CheckCircle2,
    XCircle,
    AlertTriangle,
    Bell,
    MousePointer,
    Siren,
  };

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-2 items-start">
      {!canEdit && (
        <div className="lg:col-span-12 p-2 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-500 text-xs font-bold flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" /> {t.readOnly || lbl("عرض فقط", "Read-only")}
        </div>
      )}

      {/* Column 1 (4 cols): System Notifications */}
      <section className="lg:col-span-4 space-y-2 p-2.5 rounded-lg" style={cardStyle}>
        <div
          className="flex items-center gap-1.5 pb-1.5"
          style={{ borderBottom: "1px solid var(--border-default)" }}
        >
          <div className="w-6 h-6 rounded-md flex items-center justify-center shrink-0" style={{ backgroundColor: "var(--bg-app)", color: "var(--brand-primary)" }}>
            <Bell className="w-3.5 h-3.5" />
          </div>
          <h3 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
            {lbl("إشعارات الرحلات والطاقم", "Flight & Crew Alerts")}
          </h3>
        </div>

        {/* Flight Changes Toggle */}
        <div className="flex items-center justify-between gap-2 p-2 rounded-md" style={innerStyle}>
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-md flex items-center justify-center bg-sky-500/15 text-sky-500 shrink-0">
              <Plane className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-[11.5px] truncate" style={{ color: "var(--text-primary)" }}>
                {lbl("تحديث وجدولة الرحلات", "Flight Updates & Scheduling")}
              </div>
              <div className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                {lbl("عند إضافة رحلة أو تعديل حالتها", "On flight creation or status edit")}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateConfig({ flightUpdates: !notifConfig.flightUpdates })}
            disabled={!canEdit}
            className="relative w-10 h-5 rounded-full transition disabled:opacity-50 shrink-0 cursor-pointer"
            style={{
              backgroundColor: notifConfig.flightUpdates ? "var(--brand-primary)" : "var(--border-default)",
            }}
          >
            <span
              className="absolute left-0 top-0.5 w-4 h-4 bg-white rounded-full shadow-xs transition-transform"
              style={{
                transform: notifConfig.flightUpdates ? "translateX(22px)" : "translateX(2px)",
              }}
            />
          </button>
        </div>

        {/* Crew Changes Toggle */}
        <div className="flex items-center justify-between gap-2 p-2 rounded-md" style={innerStyle}>
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-md flex items-center justify-center bg-emerald-500/15 text-emerald-500 shrink-0">
              <Users className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-[11.5px] truncate" style={{ color: "var(--text-primary)" }}>
                {lbl("تعيينات وجدول الطواقم", "Crew Assignments & Roster")}
              </div>
              <div className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                {lbl("تنبيه فوري لتعيين الطاقم", "Instant crew roster alert")}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateConfig({ crewUpdates: !notifConfig.crewUpdates })}
            disabled={!canEdit}
            className="relative w-10 h-5 rounded-full transition disabled:opacity-50 shrink-0 cursor-pointer"
            style={{
              backgroundColor: notifConfig.crewUpdates ? "var(--brand-primary)" : "var(--border-default)",
            }}
          >
            <span
              className="absolute left-0 top-0.5 w-4 h-4 bg-white rounded-full shadow-xs transition-transform"
              style={{
                transform: notifConfig.crewUpdates ? "translateX(22px)" : "translateX(2px)",
              }}
            />
          </button>
        </div>

        {/* Per-Department Notification Toggles */}
        <div className="pt-1 space-y-1.5">
          <div className="text-[10.5px] font-bold px-1 flex items-center justify-between" style={{ color: "var(--text-muted)" }}>
            <span>{lbl("نظام إشعارات كل قسم", "Per-Department Notifications")}</span>
            <span>{lbl("تُضبط الصلاحية من الأدوار", "Permissions in Roles")}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5 max-h-[340px] overflow-y-auto pe-0.5">
            {NOTIFICATION_DEPARTMENTS.map((dept) => {
              const isEnabled = notifConfig?.departments?.[dept.id] !== false;
              const userPermitted = checkPerm(user, dept.perm);
              return (
                <div
                  key={dept.id}
                  className="flex items-center justify-between gap-2 p-2 rounded-md"
                  style={innerStyle}
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[11px] truncate" style={{ color: "var(--text-primary)" }}>
                      {biText(langMode, dept.label_ar, dept.label_en)}
                    </div>
                    <div className="text-[9.5px] truncate" style={{ color: "var(--text-muted)" }}>
                      {userPermitted
                        ? lbl("مسموح في صلاحياتك", "Permitted in your role")
                        : lbl("مقيد بصلاحيات الدور", "Restricted by role")}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateConfig({
                        departments: {
                          ...(notifConfig.departments || {}),
                          [dept.id]: !isEnabled,
                        },
                      })
                    }
                    disabled={!canEdit}
                    className="relative w-10 h-5 rounded-full transition disabled:opacity-50 shrink-0 cursor-pointer"
                    style={{
                      backgroundColor: isEnabled ? "var(--brand-primary)" : "var(--border-default)",
                    }}
                  >
                    <span
                      className="absolute left-0 top-0.5 w-4 h-4 bg-white rounded-full shadow-xs transition-transform"
                      style={{
                        transform: isEnabled ? "translateX(22px)" : "translateX(2px)",
                      }}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Desktop / Browser Push */}
        <div className="flex items-center justify-between gap-2 p-2 rounded-md" style={innerStyle}>
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-md flex items-center justify-center bg-purple-500/15 text-purple-500 shrink-0">
              <Bell className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-[11.5px] flex items-center gap-1.5 truncate" style={{ color: "var(--text-primary)" }}>
                <span className="truncate">{lbl("إشعارات المتصفح (PWA)", "Browser Alerts")}</span>
                {browserPerm === "granted" && (
                  <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/15 px-1.5 py-0.2 rounded shrink-0">
                    {lbl("مفعل", "ON")}
                  </span>
                )}
              </div>
              <div className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                {lbl("تنبيهات سطح المكتب والهاتف", "Desktop & mobile alerts")}
              </div>
            </div>
          </div>

          {browserPerm === "granted" ? (
            <button
              type="button"
              onClick={() => updateConfig({ browserPush: !notifConfig.browserPush })}
              disabled={!canEdit}
              className="relative w-10 h-5 rounded-full transition disabled:opacity-50 shrink-0 cursor-pointer"
              style={{
                backgroundColor: notifConfig.browserPush ? "var(--brand-primary)" : "var(--border-default)",
              }}
            >
              <span
                className="absolute left-0 top-0.5 w-4 h-4 bg-white rounded-full shadow-xs transition-transform"
                style={{
                  transform: notifConfig.browserPush ? "translateX(22px)" : "translateX(2px)",
                }}
              />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRequestBrowserPerm}
              className="px-2 py-0.5 rounded-md text-[10.5px] font-bold text-white bg-purple-600 hover:bg-purple-700 shrink-0 cursor-pointer"
            >
              {lbl("تفعيل الإذن", "Allow")}
            </button>
          )}
        </div>
      </section>

      {/* Column 2 (4 cols): Audio Feedback & Preview */}
      <section className="lg:col-span-4 space-y-2 p-2.5 rounded-lg" style={cardStyle}>
        <div
          className="flex items-center gap-1.5 pb-1.5"
          style={{ borderBottom: "1px solid var(--border-default)" }}
        >
          <div className="w-6 h-6 rounded-md flex items-center justify-center shrink-0" style={{ backgroundColor: "var(--bg-app)", color: "var(--brand-primary)" }}>
            <Volume2 className="w-3.5 h-3.5" />
          </div>
          <h3 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
            {lbl("أصوات المنظومة التفاعلية", "Interactive Audio")}
          </h3>
        </div>

        {/* Master Audio Toggle */}
        <div className="flex items-center justify-between gap-2 p-2 rounded-md" style={innerStyle}>
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-7 h-7 rounded-md flex items-center justify-center shrink-0"
              style={{
                backgroundColor: soundsEnabled ? "rgba(34, 197, 94, 0.15)" : "var(--bg-card)",
              }}
            >
              {soundsEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" style={{ color: "var(--text-muted)" }} />
              )}
            </div>
            <div className="min-w-0">
              <div className="font-bold text-[11.5px] truncate" style={{ color: "var(--text-primary)" }}>
                {t.enableSounds || lbl("تشغيل الأصوات العامة", "Enable Sounds")}
              </div>
              <div className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                {lbl("المؤثرات الصوتية للعمليات", "Audio effects on actions")}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !soundsEnabled;
              setSoundsEnabled(next);
              updateConfig({ systemSounds: next });
            }}
            disabled={!canEdit}
            className="relative w-10 h-5 rounded-full transition disabled:opacity-50 shrink-0 cursor-pointer"
            style={{
              backgroundColor: soundsEnabled ? "var(--brand-primary)" : "var(--border-default)",
            }}
          >
            <span
              className="absolute left-0 top-0.5 w-4 h-4 bg-white rounded-full shadow-xs transition-transform"
              style={{
                transform: soundsEnabled ? "translateX(22px)" : "translateX(2px)",
              }}
            />
          </button>
        </div>

        {/* Alert Sounds Toggle */}
        <div className="flex items-center justify-between gap-2 p-2 rounded-md" style={innerStyle}>
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-7 h-7 rounded-md flex items-center justify-center shrink-0"
              style={{
                backgroundColor: alertSoundsEnabled ? "rgba(245, 158, 11, 0.15)" : "var(--bg-card)",
              }}
            >
              {alertSoundsEnabled ? (
                <Bell className="w-3.5 h-3.5 text-amber-500" />
              ) : (
                <BellOff className="w-3.5 h-3.5" style={{ color: "var(--text-muted)" }} />
              )}
            </div>
            <div className="min-w-0">
              <div className="font-bold text-[11.5px] truncate" style={{ color: "var(--text-primary)" }}>
                {t.enableAlertSounds || lbl("نغمات وأصوات التنبيه", "Alert Sounds")}
              </div>
              <div className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                {lbl("تحذيرات الطيران الحساسة", "Critical warnings audio")}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !alertSoundsEnabled;
              setAlertSoundsEnabled(next);
              updateConfig({ alertSounds: next });
            }}
            disabled={!canEdit}
            className="relative w-10 h-5 rounded-full transition disabled:opacity-50 shrink-0 cursor-pointer"
            style={{
              backgroundColor: alertSoundsEnabled ? "#f59e0b" : "var(--border-default)",
            }}
          >
            <span
              className="absolute left-0 top-0.5 w-4 h-4 bg-white rounded-full shadow-xs transition-transform"
              style={{
                transform: alertSoundsEnabled ? "translateX(22px)" : "translateX(2px)",
              }}
            />
          </button>
        </div>

        {soundsEnabled && (
          <>
            <div className="p-2 rounded-md" style={innerStyle}>
              <div className="flex items-center justify-between mb-1">
                <div className="text-[10.5px] font-bold" style={{ color: "var(--text-muted)" }}>
                  {t.volume || lbl("مستوى الصوت العام", "Volume")}
                </div>
                <div className="text-[11px] font-mono font-bold" style={{ color: "var(--brand-primary)" }}>
                  {Math.round(soundsVolume * 100)}%
                </div>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={soundsVolume}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setSoundsVolume(val);
                  updateConfig({ volume: val });
                }}
                disabled={!canEdit}
                className="w-full disabled:opacity-50 cursor-pointer"
              />
            </div>

            <div className="p-2 rounded-md" style={innerStyle}>
              <div className="text-[10.5px] font-bold mb-1" style={{ color: "var(--text-muted)" }}>
                {t.testSounds || lbl("معاينة النغمات", "Test System Sounds")}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {SOUND_TYPES.map((s) => {
                  const SIcon = SOUND_ICON_MAP[s.iconName] || Bell;
                  return (
                    <button
                      type="button"
                      key={s.key}
                      onClick={() => s.play()}
                      className="flex flex-col items-center gap-0.5 p-1.5 rounded-md transition active:scale-95 hover:opacity-90 cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-card)",
                        border: "1px solid var(--border-default)",
                      }}
                      title={lbl("انقر للاستماع للنغمة", "Click to test sound")}
                    >
                      <SIcon className="w-3.5 h-3.5" style={{ color: "var(--brand-primary)" }} />
                      <span className="text-[9.5px] font-bold truncate" style={{ color: "var(--text-primary)" }}>
                        {lbl(s.label_ar, s.label_en)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => testNotificationSystem()}
              className="w-full px-3 py-1.5 rounded-md text-white font-bold text-[11px] flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>
                {lbl("تجربة الإشعار والصوت الفوري", "Test Notification & Audio")}
              </span>
            </button>
          </>
        )}
      </section>

      {/* Column 3 (4 cols): Recent Notifications Log */}
      <section className="lg:col-span-4 space-y-2 p-2.5 rounded-lg" style={cardStyle}>
        <div className="flex items-center justify-between pb-1.5 border-b" style={{ borderColor: "var(--border-default)" }}>
          <div className="flex items-center gap-1.5 font-bold text-xs" style={{ color: "var(--text-primary)" }}>
            <div className="w-6 h-6 rounded-md flex items-center justify-center bg-sky-500/10 text-sky-500 shrink-0">
              <Clock className="w-3.5 h-3.5" />
            </div>
            <span>{lbl(`سجل الإشعارات (${history.length})`, `Notifications (${history.length})`)}</span>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={handleClearHistory}
              className="text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
            >
              {lbl("مسح السجل", "Clear")}
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="text-center py-6 text-xs" style={{ color: "var(--text-muted)" }}>
            {lbl("لا توجد إشعارات سابقة مسجلة", "No recorded notifications")}
          </div>
        ) : (
          <div className="space-y-1 max-h-[340px] overflow-y-auto pr-1">
            {history.slice(0, 15).map((item) => (
              <div
                key={item.id}
                className="p-1.5 rounded-md border text-[11px] flex items-start justify-between gap-2"
                style={innerStyle}
              >
                <div className="min-w-0">
                  <div className="font-bold truncate" style={{ color: "var(--text-primary)" }}>
                    {item.title}
                  </div>
                  {item.body && (
                    <div className="text-[10px] line-clamp-2" style={{ color: "var(--text-muted)" }}>
                      {item.body}
                    </div>
                  )}
                </div>
                <div className="text-[9.5px] font-mono shrink-0" style={{ color: "var(--text-muted)" }}>
                  {new Date(item.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
 * APPEARANCE TAB
 * ═══════════════════════════════════════════════════════════ */
function AppearanceTab({
  settings,
  setSettings,
  lang,
  user,
  t,
  flights = [],
  fleet = [],
  crew = [],
}) {
  const [draft, setDraft] = useState(settings || {});
  const [saving, setSaving] = useState(false);
  const [activeSubSection, setActiveSubSection] = useState("themes");
  const [isDarkModeLocal, setIsDarkModeLocal] = useState(() =>
    typeof document !== "undefined" ? document.documentElement.classList.contains("dark") : false
  );
  const langMode = normalizeLangMode(lang);
  const lbl = (ar, en) => biText(langMode, ar, en);
  const [headerToolsList, setHeaderToolsList] = useState(() =>
    getHeaderToolsConfig().filter((it) => it.id !== "lang")
  );
  const [contextMenuDraft, setContextMenuDraft] = useState(() =>
    getFlightContextMenuConfig()
  );
  const [opForms, setOpForms] = useState(() => listOperationalFormsSync());

  useEffect(() => {
    let mounted = true;
    fetchOperationalForms()
      .then((list) => {
        if (mounted && Array.isArray(list)) setOpForms(list);
      })
      .catch(() => {});
    const onFormsUpdated = () => setOpForms(listOperationalFormsSync());
    const onMenuCfgUpdated = () => {
      const latestMenu = getFlightContextMenuConfig();
      const latestPermitCfg = getPermitPopupDisplayConfig();
      setContextMenuDraft(latestMenu);
      setDraft((prev) => ({
        ...prev,
        flightContextMenuConfig: latestMenu,
        permitPopupDisplayConfig: latestPermitCfg,
      }));
    };
    window.addEventListener("aeroops:forms-updated", onFormsUpdated);
    window.addEventListener(FLIGHT_CONTEXT_MENU_EVENT, onMenuCfgUpdated);
    return () => {
      mounted = false;
      window.removeEventListener("aeroops:forms-updated", onFormsUpdated);
      window.removeEventListener(FLIGHT_CONTEXT_MENU_EVENT, onMenuCfgUpdated);
    };
  }, []);

  const handleToggleOpFormContextMenu = async (form) => {
    const nextShow = form.showInContextMenu === false;
    try {
      const updated = await saveOperationalForm({
        ...form,
        showInContextMenu: nextShow,
      });
      setOpForms(listOperationalFormsSync());
      if (nextShow) {
        // Ensure the parent Operational Forms section in the dropdown menu is also enabled
        const parentDisabled = contextMenuDraft.some(
          (it) => it.id === "operational_forms" && it.enabled === false
        );
        if (parentDisabled) {
          const nextMenu = contextMenuDraft.map((it) =>
            it.id === "operational_forms" ? { ...it, enabled: true } : it
          );
          setContextMenuDraft(nextMenu);
          saveFlightContextMenuConfig(nextMenu);
          const nextDraft = { ...draft, flightContextMenuConfig: nextMenu };
          setDraft(nextDraft);
          notifyAndSyncLive(nextDraft);
        }
      }
      showToast(
        nextShow
          ? lbl(
              `✅ يظهر النموذج "${updated.name}" الآن في القائمة المنسدلة للرحلة`,
              `"${updated.name}" added to flight dropdown menu`
            )
          : lbl(
              `تم إخفاء "${updated.name}" من القائمة المنسدلة للرحلة`,
              `"${updated.name}" hidden from flight dropdown menu`
            ),
        "info"
      );
    } catch (err) {
      showToast("❌ " + lbl("تعذر تحديث حالة النموذج: ", "Failed to update form status: ") + err.message, "error");
    }
  };

  const jlFormRecord = useMemo(
    () => opForms.find((f) => String(f?.id) === JOURNEY_LOG_FORM_ID),
    [opForms]
  );

  const rqstFormRecord = useMemo(
    () => opForms.find((f) => String(f?.id) === PERMIT_RQST_FORM_ID),
    [opForms]
  );

  const isJourneyLogFormEnabled = useMemo(() => {
    if (jlFormRecord) return jlFormRecord.showInContextMenu !== false;
    if (typeof draft.enableJourneyLogForm === "boolean") return draft.enableJourneyLogForm;
    if (typeof draft.tabPreferences?.__enableJourneyLogForm === "boolean") {
      return draft.tabPreferences.__enableJourneyLogForm;
    }
    try {
      return localStorage.getItem("aeroops.enableJourneyLogForm") !== "false";
    } catch {
      return true;
    }
  }, [jlFormRecord, draft.enableJourneyLogForm, draft.tabPreferences]);

  const isPermitRqstFormEnabled = useMemo(() => {
    if (rqstFormRecord) return rqstFormRecord.showInContextMenu !== false;
    if (typeof draft.enablePermitRqstForm === "boolean") return draft.enablePermitRqstForm;
    if (typeof draft.tabPreferences?.__enablePermitRqstForm === "boolean") {
      return draft.tabPreferences.__enablePermitRqstForm;
    }
    try {
      return localStorage.getItem("aeroops.enablePermitRqstForm") !== "false";
    } catch {
      return true;
    }
  }, [rqstFormRecord, draft.enablePermitRqstForm, draft.tabPreferences]);

  const isScheduleJlPhotoEnabled = useMemo(() => {
    if (typeof draft.enableScheduleJlPhoto === "boolean") return draft.enableScheduleJlPhoto;
    if (typeof draft.tabPreferences?.__enableScheduleJlPhoto === "boolean") {
      return draft.tabPreferences.__enableScheduleJlPhoto;
    }
    try {
      return localStorage.getItem("aeroops.enableScheduleJlPhoto") !== "false";
    } catch {
      return true;
    }
  }, [draft.enableScheduleJlPhoto, draft.tabPreferences]);

  const handleToggleJourneyLogForm = async (nextEnabled) => {
    const flag = typeof nextEnabled === "boolean" ? nextEnabled : !isJourneyLogFormEnabled;
    try {
      await setJourneyLogFormEnabledInSettings(flag);
      setOpForms(listOperationalFormsSync());
      let nextMenu = contextMenuDraft;
      if (flag) {
        const parentDisabled = contextMenuDraft.some(
          (it) => it.id === "operational_forms" && it.enabled === false
        );
        if (parentDisabled) {
          nextMenu = contextMenuDraft.map((it) =>
            it.id === "operational_forms" ? { ...it, enabled: true } : it
          );
          setContextMenuDraft(nextMenu);
          saveFlightContextMenuConfig(nextMenu);
        }
      }
      const nextDraft = {
        ...draft,
        enableJourneyLogForm: flag,
        flightContextMenuConfig: nextMenu,
      };
      setDraft(nextDraft);
      notifyAndSyncLive(nextDraft);
      showToast(
        flag
          ? lbl(
              "✅ تم تفعيل نموذج Journey Log (LWA/FO/F03 REV 00) في النماذج والقائمة المنسدلة للرحلة",
              "Official Journey Log (LWA/FO/F03 REV 00) enabled in Forms & Flight Menu"
            )
          : lbl(
              "تم إيقاف ظهور نموذج Journey Log في القائمة المنسدلة للرحلة",
              "Official Journey Log disabled in Flight Menu"
            ),
        "info"
      );
    } catch (err) {
      showToast("❌ " + lbl("تعذر تحديث إعداد نموذج سجل الرحلة: ", "Failed updating Journey Log form setting: ") + err.message, "error");
    }
  };

  const handleTogglePermitRqstForm = async (nextEnabled) => {
    const flag = typeof nextEnabled === "boolean" ? nextEnabled : !isPermitRqstFormEnabled;
    try {
      await setPermitRqstFormEnabledInSettings(flag);
      setOpForms(listOperationalFormsSync());
      let nextMenu = contextMenuDraft;
      if (flag) {
        const parentDisabled = contextMenuDraft.some(
          (it) => it.id === "operational_forms" && it.enabled === false
        );
        if (parentDisabled) {
          nextMenu = contextMenuDraft.map((it) =>
            it.id === "operational_forms" ? { ...it, enabled: true } : it
          );
          setContextMenuDraft(nextMenu);
          saveFlightContextMenuConfig(nextMenu);
        }
      }
      const nextDraft = {
        ...draft,
        enablePermitRqstForm: flag,
        flightContextMenuConfig: nextMenu,
      };
      setDraft(nextDraft);
      notifyAndSyncLive(nextDraft);
      showToast(
        flag
          ? lbl(
              "✅ تم تفعيل نموذج طلب تصريح الطيران و PPR في النماذج والقائمة المنسدلة للرحلة",
              "Flight Permit & PPR Request form enabled in Forms & Flight Menu"
            )
          : lbl(
              "تم إيقاف ظهور نموذج طلب تصريح الطيران و PPR في القائمة المنسدلة للرحلة",
              "Flight Permit & PPR Request form disabled in Flight Menu"
            ),
        "info"
      );
    } catch (err) {
      showToast("❌ " + lbl("تعذر تحديث إعداد نموذج التصريح و PPR: ", "Failed updating Permit & PPR setting: ") + err.message, "error");
    }
  };

  const handleToggleScheduleJlPhoto = (nextEnabled) => {
    const flag = typeof nextEnabled === "boolean" ? nextEnabled : !isScheduleJlPhotoEnabled;
    try {
      localStorage.setItem("aeroops.enableScheduleJlPhoto", String(flag));
    } catch {}
    const nextDraft = { ...draft, enableScheduleJlPhoto: flag };
    setDraft(nextDraft);
    notifyAndSyncLive(nextDraft);
    showToast(
      flag
        ? lbl(
            "✅ تم تفعيل تصوير وحفظ الجورني لوق في ماي سكجول وكرو بورتال",
            "My Schedule Journey Log camera capture enabled"
          )
        : lbl(
            "تم إيقاف ميزة تصوير الجورني لوق في ماي سكجول",
            "My Schedule Journey Log camera capture disabled"
          ),
      "info"
    );
  };

  const toggleFlightMenuItem = (id) => {
    const next = contextMenuDraft.map((it) =>
      it.id === id ? { ...it, enabled: it.enabled === false } : it
    );
    setContextMenuDraft(next);
    saveFlightContextMenuConfig(next);
    const nextDraft = { ...draft, flightContextMenuConfig: next };
    setDraft(nextDraft);
    notifyAndSyncLive(nextDraft);
  };

  const moveFlightMenuItem = (idx, direction) => {
    const target = direction === "up" ? idx - 1 : idx + 1;
    if (target < 0 || target >= contextMenuDraft.length) return;
    const list = [...contextMenuDraft];
    const tmp = list[idx];
    list[idx] = list[target];
    list[target] = tmp;
    const normalized = list.map((it, i) => ({ ...it, order: i + 1 }));
    setContextMenuDraft(normalized);
    saveFlightContextMenuConfig(normalized);
    const nextDraft = { ...draft, flightContextMenuConfig: normalized };
    setDraft(nextDraft);
    notifyAndSyncLive(nextDraft);
  };

  const resetFlightMenuDefault = () => {
    setContextMenuDraft(DEFAULT_FLIGHT_CONTEXT_MENU_ITEMS);
    saveFlightContextMenuConfig(DEFAULT_FLIGHT_CONTEXT_MENU_ITEMS);
    const nextDraft = {
      ...draft,
      flightContextMenuConfig: DEFAULT_FLIGHT_CONTEXT_MENU_ITEMS,
    };
    setDraft(nextDraft);
    notifyAndSyncLive(nextDraft);
    showToast(
      lbl(
        "تمت استعادة الترتيب والعناصر الافتراضية للقائمة المنسدلة للرحلة",
        "Reset flight dropdown menu to defaults"
      ),
      "info"
    );
  };

  const syncHeaderToolsChange = (updatedList) => {
    setHeaderToolsList(updatedList);
    saveHeaderToolsConfig(updatedList);
    if (typeof window !== "undefined") {
      localStorage.setItem("aeroops.headerToolsLayout", "direct");
      window.dispatchEvent(new Event("aeroops:headerToolsConfigChanged"));
      window.dispatchEvent(new Event("aeroops:headerToolsLayoutChanged"));
    }
    const nextDraft = { ...draft, headerToolsList: updatedList, headerToolsLayout: "direct" };
    setDraft(nextDraft);
    setSettings?.((prev) => ({ ...prev, headerToolsList: updatedList, headerToolsLayout: "direct" }));
    notifyAndSyncLive(nextDraft);
  };

  const handleToggleHeaderTool = (id) => {
    const updated = headerToolsList.map((item) =>
      item.id === id ? { ...item, enabled: !item.enabled } : item
    );
    syncHeaderToolsChange(updated);
    showToast(lbl("تم تحديث إظهار/إخفاء الأداة", "Tool visibility updated"), "success");
  };

  const handleToggleHeaderToolDirect = (id) => {
    const updated = toggleHeaderToolDirect(headerToolsList, id);
    syncHeaderToolsChange(updated);
    showToast(lbl("تم تحديث مكان عرض الأداة", "Tool placement updated"), "success");
  };

  const handleMoveHeaderToolUp = (idx) => {
    const updated = moveHeaderToolUp(headerToolsList, idx);
    syncHeaderToolsChange(updated);
  };

  const handleMoveHeaderToolDown = (idx) => {
    const updated = moveHeaderToolDown(headerToolsList, idx);
    syncHeaderToolsChange(updated);
  };

  const [crewCardDraft, setCrewCardDraft] = useState(() => {
    return draft.crewContactCard || getCrewContactCardConfig();
  });
  const [airportCardDraft, setAirportCardDraft] = useState(() => {
    return draft.airportCard || getAirportCardConfig();
  });

  const [uploadingWatermark, setUploadingWatermark] = useState(false);
  const watermarkRef = useRef();

  const uploadWatermarkLogo = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) {
      showToast("⚠️ الحد الأقصى 2 MB");
      if (watermarkRef.current) watermarkRef.current.value = "";
      return;
    }
    setUploadingWatermark(true);
    try {
      const r = await uploadFile(f, "logos");
      if (!r || !r.fileUrl) throw new Error("لم يُرجع رابط الملف");
      const updated = { ...draft, portalWatermarkLogo: r.fileUrl };
      setDraft(updated);
      notifyAndSyncLive(updated);
      showToast("✅ تم رفع شعار العلامة المائية بنجاح");
    } catch (err) {
      showToast("❌ فشل الرفع: " + err.message);
    } finally {
      setUploadingWatermark(false);
      if (watermarkRef.current) watermarkRef.current.value = "";
    }
  };

  const removeWatermarkLogo = () => {
    const updated = { ...draft, portalWatermarkLogo: "" };
    setDraft(updated);
    notifyAndSyncLive(updated);
    showToast("تمت إزالة الشعار المائي الخاص والرجوع لشعار الشركة الرئيسي");
  };

  useEffect(() => {
    setDraft(settings || {});
    if (settings?.crewContactCard) {
      setCrewCardDraft(settings.crewContactCard);
    }
    if (settings?.airportCard) {
      setAirportCardDraft(settings.airportCard);
    }
  }, [settings]);

  useEffect(() => {
    const onDesignChange = (e) => {
      const next = e?.detail?.design;
      if (next) {
        setDraft((prev) => ({ ...(prev || {}), scheduleDesign: next }));
      }
    };
    const onFlightMenuChange = () => {
      setContextMenuDraft(getFlightContextMenuConfig());
    };
    const onThemeExternal = (e) => {
      const nextTheme = e?.detail;
      if (nextTheme) {
        setDraft((prev) => ({
          ...(prev || {}),
          globalTheme: nextTheme,
          portalTheme: nextTheme,
        }));
      }
      if (typeof document !== "undefined") {
        setIsDarkModeLocal(document.documentElement.classList.contains("dark"));
      }
    };
    const onDarkExternal = (e) => {
      setIsDarkModeLocal(Boolean(e?.detail));
    };
    window.addEventListener(SCHEDULE_DESIGN_EVENT, onDesignChange);
    window.addEventListener(FLIGHT_CONTEXT_MENU_EVENT, onFlightMenuChange);
    window.addEventListener("aeroops:themeChanged", onThemeExternal);
    window.addEventListener("aeroops:darkModeChanged", onDarkExternal);
    return () => {
      window.removeEventListener(SCHEDULE_DESIGN_EVENT, onDesignChange);
      window.removeEventListener(FLIGHT_CONTEXT_MENU_EVENT, onFlightMenuChange);
      window.removeEventListener("aeroops:themeChanged", onThemeExternal);
      window.removeEventListener("aeroops:darkModeChanged", onDarkExternal);
    };
  }, []);

  const updateCrewCardConfig = (partial) => {
    const next = { ...crewCardDraft, ...partial };
    setCrewCardDraft(next);
    const nextDraft = { ...draft, crewContactCard: next };
    setDraft(nextDraft);
    saveCrewContactCardConfig(next);
    notifyAndSyncLive(nextDraft);
  };

  const updateAirportCardConfig = (partial) => {
    const next = { ...airportCardDraft, ...partial };
    setAirportCardDraft(next);
    const nextDraft = { ...draft, airportCard: next };
    setDraft(nextDraft);
    saveAirportCardConfig(next);
    notifyAndSyncLive(nextDraft);
  };

  const editable = checkPerm(user, "settings.appearance_edit");
  const canChangeTheme =
    editable &&
    (checkPerm(user, "settings.global_theme") ||
      checkPerm(user, "settings.portal_theme"));
  const canChangeNavLayout = checkPerm(user, "settings.nav_layout");
  const canChangeTabPrefs = checkPerm(user, "settings.tab_prefs");
  const canConfigureHeaderTools = checkPerm(user, "settings.header_tools") || canChangeTabPrefs;

  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState(null);
  const [expandedMenuId, setExpandedMenuId] = useState(null);
  const [tabSearch, setTabSearch] = useState("");
  const [menuDraft, setMenuDraft] = useState({
    id: "",
    label_ar: "",
    label_en: "",
    icon: "Layers",
    defaultTab: "",
    assignedTabs: [],
  });

  const customMenus = useMemo(() => {
    if (Array.isArray(draft.customMenus)) return draft.customMenus;
    const tp = draft.tabPreferences;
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
  }, [draft.customMenus, draft.tabPreferences]);

  const prefs = { ...DEFAULT_TAB_PREFERENCES, ...(draft.tabPreferences || {}) };
  const getTabPosition = (id) =>
    prefs[id] || DEFAULT_TAB_PREFERENCES[id] || "more";

  const moreMenuConfig = useMemo(() => {
    if (draft.moreMenuConfig && typeof draft.moreMenuConfig === "object") {
      return draft.moreMenuConfig;
    }
    if (settings?.moreMenuConfig && typeof settings.moreMenuConfig === "object") {
      return settings.moreMenuConfig;
    }
    const tp = draft.tabPreferences || settings?.tabPreferences;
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
    return { enabled: true, label_ar: "المزيد", label_en: "More", icon: "MoreHorizontal" };
  }, [draft.moreMenuConfig, draft.tabPreferences, settings]);

  const navItemsOrder = useMemo(() => {
    if (Array.isArray(draft.navItemsOrder)) return draft.navItemsOrder;
    if (Array.isArray(draft.tabPreferences?.__navItemsOrder))
      return draft.tabPreferences.__navItemsOrder;
    try {
      const raw = localStorage.getItem("aeroops.navItemsOrder");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  }, [draft.navItemsOrder, draft.tabPreferences]);

  const defaultOccTab = useMemo(() => {
    if (draft.defaultOccTab) return draft.defaultOccTab;
    if (draft.tabPreferences?.__defaultOccTab) return draft.tabPreferences.__defaultOccTab;
    if (settings?.defaultOccTab) return settings.defaultOccTab;
    try {
      const raw = localStorage.getItem("aeroops.defaultOccTab");
      if (raw) return raw;
    } catch {}
    return "schedule";
  }, [draft.defaultOccTab, draft.tabPreferences, settings?.defaultOccTab]);

  const notifyAndSyncLive = (updatedDraft) => {
    try {
      const cleanCustomMenus = updatedDraft.customMenus || customMenus;
      const cleanTabOrder = updatedDraft.tabOrder || tabOrder;
      const cleanMoreMenu = updatedDraft.moreMenuConfig || moreMenuConfig;
      const cleanNavItemsOrder = updatedDraft.navItemsOrder || navItemsOrder;
      const cleanDefaultOccTab = updatedDraft.defaultOccTab || defaultOccTab || "schedule";
      const cleanHeaderToolsList = updatedDraft.headerToolsList || headerToolsList;
      const cleanHeaderToolsLayout =
        updatedDraft.headerToolsLayout ||
        (typeof window !== "undefined" && localStorage.getItem("aeroops.headerToolsLayout")) ||
        "direct";
      const cleanCrewCard = updatedDraft.crewContactCard || crewCardDraft;
      const cleanAirportCard = updatedDraft.airportCard || airportCardDraft;
      const cleanScheduleDesign =
        updatedDraft.scheduleDesign ||
        draft.scheduleDesign ||
        getScheduleDesign(DEFAULT_SCHEDULE_DESIGN);
      const cleanFlightContextMenu =
        updatedDraft.flightContextMenuConfig || contextMenuDraft;
      const cleanEnableScheduleJlPhoto =
        typeof updatedDraft.enableScheduleJlPhoto === "boolean"
          ? updatedDraft.enableScheduleJlPhoto
          : typeof updatedDraft.tabPreferences?.__enableScheduleJlPhoto === "boolean"
          ? updatedDraft.tabPreferences.__enableScheduleJlPhoto
          : isScheduleJlPhotoEnabled;
      const cleanEnableJourneyLogForm =
        typeof updatedDraft.enableJourneyLogForm === "boolean"
          ? updatedDraft.enableJourneyLogForm
          : typeof updatedDraft.tabPreferences?.__enableJourneyLogForm === "boolean"
          ? updatedDraft.tabPreferences.__enableJourneyLogForm
          : isJourneyLogFormEnabled;
      const cleanEnablePermitRqstForm =
        typeof updatedDraft.enablePermitRqstForm === "boolean"
          ? updatedDraft.enablePermitRqstForm
          : typeof updatedDraft.tabPreferences?.__enablePermitRqstForm === "boolean"
          ? updatedDraft.tabPreferences.__enablePermitRqstForm
          : isPermitRqstFormEnabled;
      const cleanTabPreferences = {
        ...(updatedDraft.tabPreferences || {}),
        __customMenus: cleanCustomMenus,
        __tabOrder: cleanTabOrder,
        __moreMenuConfig: cleanMoreMenu,
        __navItemsOrder: cleanNavItemsOrder,
        __defaultOccTab: cleanDefaultOccTab,
        __headerToolsList: cleanHeaderToolsList,
        __headerToolsLayout: cleanHeaderToolsLayout,
        __crewContactCard: cleanCrewCard,
        __airportCard: cleanAirportCard,
        __scheduleDesign: cleanScheduleDesign,
        __flightContextMenuConfig: cleanFlightContextMenu,
        __enableScheduleJlPhoto: cleanEnableScheduleJlPhoto,
        __enableJourneyLogForm: cleanEnableJourneyLogForm,
        __enablePermitRqstForm: cleanEnablePermitRqstForm,
      };

      localStorage.setItem("aeroops.tabPreferences", JSON.stringify(cleanTabPreferences));
      localStorage.setItem("aeroops.customMenus", JSON.stringify(cleanCustomMenus));
      localStorage.setItem("aeroops.tabOrder", JSON.stringify(cleanTabOrder));
      localStorage.setItem("aeroops.moreMenu", JSON.stringify(cleanMoreMenu));
      localStorage.setItem("aeroops.navItemsOrder", JSON.stringify(cleanNavItemsOrder));
      localStorage.setItem("aeroops.defaultOccTab", cleanDefaultOccTab);
      localStorage.setItem("aeroops.crewContactCard", JSON.stringify(cleanCrewCard));
      localStorage.setItem("aeroops.airportCard", JSON.stringify(cleanAirportCard));
      localStorage.setItem("aeroops.enableScheduleJlPhoto", String(cleanEnableScheduleJlPhoto));
      localStorage.setItem("aeroops.enableJourneyLogForm", String(cleanEnableJourneyLogForm));
      localStorage.setItem("aeroops.enablePermitRqstForm", String(cleanEnablePermitRqstForm));

      try {
        const cache = JSON.parse(localStorage.getItem("aeroops.settingsCache") || "{}");
        if (updatedDraft.portalIconStyle !== undefined) cache.portalIconStyle = updatedDraft.portalIconStyle;
        if (updatedDraft.portalCustomIcons !== undefined) cache.portalCustomIcons = updatedDraft.portalCustomIcons;
        if (updatedDraft.portalWatermarkLogo !== undefined) cache.portalWatermarkLogo = updatedDraft.portalWatermarkLogo;
        if (updatedDraft.portalWatermarkOpacity !== undefined) cache.portalWatermarkOpacity = updatedDraft.portalWatermarkOpacity;
        cache.defaultOccTab = cleanDefaultOccTab;
        cache.scheduleDesign = cleanScheduleDesign;
        cache.enableScheduleJlPhoto = cleanEnableScheduleJlPhoto;
        cache.enableJourneyLogForm = cleanEnableJourneyLogForm;
        cache.enablePermitRqstForm = cleanEnablePermitRqstForm;
        localStorage.setItem("aeroops.settingsCache", JSON.stringify(cache));
      } catch {}

      setSettings?.((prev) => ({
        ...(prev || {}),
        ...(updatedDraft || {}),
        tabPreferences: cleanTabPreferences,
        customMenus: cleanCustomMenus,
        tabOrder: cleanTabOrder,
        moreMenuConfig: cleanMoreMenu,
        navItemsOrder: cleanNavItemsOrder,
        defaultOccTab: cleanDefaultOccTab,
        crewContactCard: cleanCrewCard,
        airportCard: cleanAirportCard,
        scheduleDesign: cleanScheduleDesign,
        enableScheduleJlPhoto: cleanEnableScheduleJlPhoto,
        enableJourneyLogForm: cleanEnableJourneyLogForm,
        enablePermitRqstForm: cleanEnablePermitRqstForm,
        portalIconStyle: updatedDraft.portalIconStyle !== undefined ? updatedDraft.portalIconStyle : prev?.portalIconStyle,
        portalCustomIcons: updatedDraft.portalCustomIcons !== undefined ? updatedDraft.portalCustomIcons : prev?.portalCustomIcons,
        portalWatermarkLogo: updatedDraft.portalWatermarkLogo !== undefined ? updatedDraft.portalWatermarkLogo : prev?.portalWatermarkLogo,
        portalWatermarkOpacity: updatedDraft.portalWatermarkOpacity !== undefined ? updatedDraft.portalWatermarkOpacity : prev?.portalWatermarkOpacity,
      }));

      window.dispatchEvent(new Event("aeroops:prefsChanged"));
    } catch (e) {
      console.warn("Live sync error:", e);
    }
  };

  const updateDefaultOccTab = (nextTabId) => {
    const cleanVal = nextTabId || "schedule";
    const updatedDraft = {
      ...draft,
      defaultOccTab: cleanVal,
      tabPreferences: {
        ...(draft.tabPreferences || {}),
        __defaultOccTab: cleanVal,
      },
    };
    setDraft(updatedDraft);
    notifyAndSyncLive(updatedDraft);
  };

  const updateCustomMenuDefaultTab = (menuId, nextDefaultTab) => {
    const updatedMenus = customMenus.map((m) =>
      m.id === menuId ? { ...m, defaultTab: nextDefaultTab } : m
    );
    const updatedDraft = {
      ...draft,
      customMenus: updatedMenus,
      tabPreferences: {
        ...(draft.tabPreferences || {}),
        __customMenus: updatedMenus,
      },
    };
    setDraft(updatedDraft);
    notifyAndSyncLive(updatedDraft);
  };

  const updateMoreMenuConfig = (partial) => {
    const nextMore = { ...moreMenuConfig, ...partial };
    const updatedDraft = {
      ...draft,
      moreMenuConfig: nextMore,
      tabPreferences: {
        ...(draft.tabPreferences || {}),
        __moreMenuConfig: nextMore,
      },
    };
    setDraft(updatedDraft);
    notifyAndSyncLive(updatedDraft);
  };

  const setTabPosition = (id, position) => {
    const nextMore =
      position === "more" && !moreMenuConfig?.enabled
        ? { ...moreMenuConfig, enabled: true }
        : moreMenuConfig;
    const updatedDraft = {
      ...draft,
      moreMenuConfig: nextMore,
      tabPreferences: {
        ...(draft.tabPreferences || {}),
        [id]: position,
        __moreMenuConfig: nextMore,
      },
    };
    setDraft(updatedDraft);
    notifyAndSyncLive(updatedDraft);
  };

  const toggleTabInCustomMenu = (tabId, menuId) => {
    const curPos = getTabPosition(tabId);
    const nextPos = curPos === menuId ? "primary" : menuId;
    setTabPosition(tabId, nextPos);
  };

  const getMenuTabsCount = (menuId) => {
    return ALL_TABS_CONFIG.filter((t) => getTabPosition(t.id) === menuId).length;
  };

  const handleSaveMenu = (data) => {
    const list = [...customMenus];
    const targetId = editingMenu ? editingMenu.id : `menu_${Date.now()}`;
    const { assignedTabs, ...menuMeta } = data;
    let updated;
    if (editingMenu) {
      updated = list.map((m) =>
        m.id === editingMenu.id ? { ...m, ...menuMeta } : m
      );
    } else {
      updated = [...list, { id: targetId, ...menuMeta }];
    }

    const updatedPrefs = { ...(draft.tabPreferences || {}) };
    if (Array.isArray(assignedTabs)) {
      const assignedSet = new Set(assignedTabs);
      ALL_TABS_CONFIG.forEach((tb) => {
        const curPos = updatedPrefs[tb.id] || DEFAULT_TAB_PREFERENCES[tb.id] || "more";
        if (assignedSet.has(tb.id)) {
          updatedPrefs[tb.id] = targetId;
        } else if (curPos === targetId) {
          updatedPrefs[tb.id] = "primary";
        }
      });
    }
    updatedPrefs.__customMenus = updated;

    const updatedDraft = {
      ...draft,
      customMenus: updated,
      tabPreferences: updatedPrefs,
    };
    setDraft(updatedDraft);
    notifyAndSyncLive(updatedDraft);
    setMenuModalOpen(false);
    setEditingMenu(null);
    setExpandedMenuId(targetId);
    showToast(lbl("تم حفظ القائمة وتطبيق الأقسام المختارة بنجاح", "Menu & assigned modules saved"));
  };

  const handleDeleteMenu = async (menuId) => {
    const ok = await confirmAction(
      lbl(
        "هل أنت متأكد من حذف هذه القائمة؟ سيتم نقل جميع التبويبات التابعة لها تلقائياً إلى قائمة المزيد (More).",
        "Are you sure you want to delete this menu? Tabs inside it will be moved to 'More'."
      )
    );
    if (!ok) return;

    const updated = customMenus.filter((m) => m.id !== menuId);
    const updatedPrefs = { ...(draft.tabPreferences || {}) };
    Object.keys(updatedPrefs).forEach((k) => {
      if (updatedPrefs[k] === menuId) {
        updatedPrefs[k] = "more";
      }
    });
    updatedPrefs.__customMenus = updated;

    const updatedDraft = {
      ...draft,
      customMenus: updated,
      tabPreferences: updatedPrefs,
    };
    setDraft(updatedDraft);
    notifyAndSyncLive(updatedDraft);
    showToast(
      lbl(
        "تم حذف القائمة ونقل التبويبات إلى المزيد",
        "Menu deleted and tabs moved to More"
      )
    );
  };

  const moveCustomMenu = (index, direction) => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= customMenus.length) return;
    const list = [...customMenus];
    const temp = list[index];
    list[index] = list[targetIndex];
    list[targetIndex] = temp;
    const updatedDraft = {
      ...draft,
      customMenus: list,
      tabPreferences: {
        ...(draft.tabPreferences || {}),
        __customMenus: list,
      },
    };
    setDraft(updatedDraft);
    notifyAndSyncLive(updatedDraft);
  };

  const tabOrder = useMemo(() => {
    if (Array.isArray(draft.tabOrder)) return draft.tabOrder;
    if (Array.isArray(draft.tabPreferences?.__tabOrder))
      return draft.tabPreferences.__tabOrder;
    return ALL_TABS_CONFIG.map((t) => t.id);
  }, [draft.tabOrder, draft.tabPreferences]);

  const sortedTabs = useMemo(() => {
    const currentOrder = tabOrder;
    return [...ALL_TABS_CONFIG].sort((a, b) => {
      const idxA = currentOrder.indexOf(a.id);
      const idxB = currentOrder.indexOf(b.id);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return 0;
    });
  }, [tabOrder]);

  const moveTab = (tabId, direction) => {
    const list = sortedTabs.map((t) => t.id);
    const index = list.indexOf(tabId);
    if (index === -1) return;
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= list.length) return;
    const temp = list[index];
    list[index] = list[targetIndex];
    list[targetIndex] = temp;
    const updatedDraft = {
      ...draft,
      tabOrder: list,
      tabPreferences: {
        ...(draft.tabPreferences || {}),
        __tabOrder: list,
      },
    };
    setDraft(updatedDraft);
    notifyAndSyncLive(updatedDraft);
  };

  const unifiedTopBarElements = useMemo(() => {
    const items = [];

    // Primary tabs
    ALL_TABS_CONFIG.forEach((t) => {
      const pos = getTabPosition(t.id);
      if (pos === "primary" || (pos === "more" && !moreMenuConfig.enabled)) {
        items.push({
          id: t.id,
          kind: "tab",
          label_ar: t.label_ar,
          label_en: t.label_en,
          icon: t.icon,
        });
      }
    });

    // Custom dropdown menus
    customMenus.forEach((cm) => {
      const count = getMenuTabsCount(cm.id);
      if (count > 0) {
        items.push({
          id: cm.id,
          kind: "menu",
          label_ar: cm.label_ar || cm.label_en,
          label_en: cm.label_en || cm.label_ar,
          icon: getMenuIconComponent(cm.icon),
        });
      }
    });

    // More menu
    const moreTabsCount = ALL_TABS_CONFIG.filter(
      (t) => getTabPosition(t.id) === "more"
    ).length;
    if (moreMenuConfig.enabled && moreTabsCount > 0) {
      items.push({
        id: "more",
        kind: "more",
        label_ar: moreMenuConfig.label_ar || "المزيد",
        label_en: moreMenuConfig.label_en || "More",
        icon: getMenuIconComponent(moreMenuConfig.icon || "MoreHorizontal"),
      });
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
  }, [prefs, customMenus, moreMenuConfig, navItemsOrder]);

  const moveTopBarItem = (id, direction) => {
    const list = unifiedTopBarElements.map((el) => el.id);
    const index = list.indexOf(id);
    if (index === -1) return;
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= list.length) return;
    const temp = list[index];
    list[index] = list[targetIndex];
    list[targetIndex] = temp;

    const updatedDraft = {
      ...draft,
      navItemsOrder: list,
      tabPreferences: {
        ...(draft.tabPreferences || {}),
        __navItemsOrder: list,
      },
    };
    setDraft(updatedDraft);
    notifyAndSyncLive(updatedDraft);
  };

  // Deduplicate themes list (eliminating aliases)
  const themeList = useMemo(() => {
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

  const selectUnifiedTheme = (themeId) => {
    if (!canChangeTheme) return;

    setDraft((prev) => ({
      ...prev,
      globalTheme: themeId,
      portalTheme: themeId,
    }));

    // Instant live application to document root CSS variables
    const themeObj = getGlobalTheme(themeId);
    if (themeObj && typeof document !== "undefined") {
      const isDark = document.documentElement.classList.contains("dark");
      const vars =
        isDark && Object.keys(themeObj.darkVars || {}).length > 0
          ? { ...themeObj.vars, ...themeObj.darkVars }
          : themeObj.vars;

      Object.entries(vars).forEach(([key, value]) => {
        document.documentElement.style.setProperty(key, value);
      });
      document.documentElement.setAttribute("data-theme", themeId);
    }

    // Inform App & CrewPortal state
    setSettings?.((prev) => ({
      ...(prev || {}),
      globalTheme: themeId,
      portalTheme: themeId,
    }));

    // Cache locally for instant persistence
    try {
      localStorage.setItem("aeroops.activeTheme", themeId);
      const cache = JSON.parse(
        localStorage.getItem("aeroops.settingsCache") || "{}"
      );
      cache.globalTheme = themeId;
      cache.portalTheme = themeId;
      localStorage.setItem("aeroops.settingsCache", JSON.stringify(cache));
    } catch {}

    window.dispatchEvent(new Event("aeroops:prefsChanged"));

    showToast(
      lbl(
        `✨ تم تطبيق نمط (${themeObj?.nameAr || themeId}) فورياً على كامل النظام وكرو بورتال`,
        `✨ Applied theme (${themeObj?.name || themeId}) across system & Crew Portal`
      ),
      "info"
    );
  };

  const selectScheduleDesign = (designId) => {
    const applied = applyScheduleDesign(designId, { persist: true });
    const designObj = SCHEDULE_DESIGNS.find((d) => d.id === applied);
    const nextDraft = { ...draft, scheduleDesign: applied };
    setDraft(nextDraft);
    notifyAndSyncLive(nextDraft);
    showToast(
      lbl(
        `تم اعتماد تصميم جدول الرحلات: ${designObj?.nameAr || applied}`,
        `Applied Schedule Board design: ${designObj?.nameEn || applied}`
      ),
      "success"
    );
  };

  const save = async () => {
    setSaving(true);
    try {
      const unifiedTheme =
        draft.globalTheme || draft.portalTheme || DEFAULT_GLOBAL_THEME;
      const cleanScheduleDesign =
        draft.scheduleDesign ||
        settings?.scheduleDesign ||
        getScheduleDesign(DEFAULT_SCHEDULE_DESIGN);
      const cleanCustomMenus = customMenus;
      const cleanTabOrder = tabOrder;
      const cleanMoreMenu = moreMenuConfig;
      const cleanNavItemsOrder = navItemsOrder;
      const cleanHeaderToolsList = headerToolsList;
      const cleanHeaderToolsLayout =
        draft.headerToolsLayout ||
        (typeof window !== "undefined" && localStorage.getItem("aeroops.headerToolsLayout")) ||
        "direct";
      const cleanFlightContextMenu = contextMenuDraft;
      const cleanEnableScheduleJlPhoto = isScheduleJlPhotoEnabled;
      const cleanEnableJourneyLogForm = isJourneyLogFormEnabled;
      const cleanEnablePermitRqstForm = isPermitRqstFormEnabled;
      const cleanTabPreferences = {
        ...(draft.tabPreferences || {}),
        __customMenus: cleanCustomMenus,
        __tabOrder: cleanTabOrder,
        __moreMenuConfig: cleanMoreMenu,
        __navItemsOrder: cleanNavItemsOrder,
        __defaultOccTab: defaultOccTab || "schedule",
        __headerToolsList: cleanHeaderToolsList,
        __headerToolsLayout: cleanHeaderToolsLayout,
        __crewContactCard: crewCardDraft,
        __airportCard: airportCardDraft,
        __scheduleDesign: cleanScheduleDesign,
        __flightContextMenuConfig: cleanFlightContextMenu,
        __enableScheduleJlPhoto: cleanEnableScheduleJlPhoto,
        __enableJourneyLogForm: cleanEnableJourneyLogForm,
        __enablePermitRqstForm: cleanEnablePermitRqstForm,
      };
      const payload = {
        ...settings,
        ...draft,
        globalTheme: unifiedTheme,
        portalTheme: unifiedTheme,
        scheduleDesign: cleanScheduleDesign,
        flightContextMenuConfig: cleanFlightContextMenu,
        enableScheduleJlPhoto: cleanEnableScheduleJlPhoto,
        enableJourneyLogForm: cleanEnableJourneyLogForm,
        enablePermitRqstForm: cleanEnablePermitRqstForm,
        portalIconStyle: draft.portalIconStyle || "vector3d",
        portalCustomIcons: draft.portalCustomIcons || {},
        portalWatermarkLogo: draft.portalWatermarkLogo || "",
        portalWatermarkOpacity: draft.portalWatermarkOpacity ?? 0.18,
        customMenus: cleanCustomMenus,
        tabOrder: cleanTabOrder,
        moreMenuConfig: cleanMoreMenu,
        navItemsOrder: cleanNavItemsOrder,
        defaultOccTab: defaultOccTab || "schedule",
        headerToolsList: cleanHeaderToolsList,
        headerToolsLayout: cleanHeaderToolsLayout,
        tabPreferences: cleanTabPreferences,
        crewContactCard: crewCardDraft,
        airportCard: airportCardDraft,
      };
      await settingsAPI.save(payload);
      applyScheduleDesign(cleanScheduleDesign, { persist: true });
      saveFlightContextMenuConfig(cleanFlightContextMenu);
      localStorage.setItem("aeroops.enableScheduleJlPhoto", String(cleanEnableScheduleJlPhoto));
      localStorage.setItem("aeroops.enableJourneyLogForm", String(cleanEnableJourneyLogForm));
      localStorage.setItem("aeroops.enablePermitRqstForm", String(cleanEnablePermitRqstForm));
      const fresh = await settingsAPI.get();
      setSettings(
        fresh
          ? {
              ...fresh,
              globalTheme: unifiedTheme,
              portalTheme: unifiedTheme,
              scheduleDesign: cleanScheduleDesign,
              flightContextMenuConfig: cleanFlightContextMenu,
              enableScheduleJlPhoto: cleanEnableScheduleJlPhoto,
              enableJourneyLogForm: cleanEnableJourneyLogForm,
              enablePermitRqstForm: cleanEnablePermitRqstForm,
              portalIconStyle: draft.portalIconStyle || fresh.portalIconStyle || "vector3d",
              portalCustomIcons: draft.portalCustomIcons || fresh.portalCustomIcons || {},
              portalWatermarkLogo: draft.portalWatermarkLogo !== undefined ? draft.portalWatermarkLogo : fresh.portalWatermarkLogo,
              portalWatermarkOpacity: draft.portalWatermarkOpacity !== undefined ? draft.portalWatermarkOpacity : fresh.portalWatermarkOpacity,
              moreMenuConfig: cleanMoreMenu,
              navItemsOrder: cleanNavItemsOrder,
              defaultOccTab: defaultOccTab || fresh.defaultOccTab || "schedule",
              headerToolsList: cleanHeaderToolsList,
              headerToolsLayout: cleanHeaderToolsLayout,
              crewContactCard: crewCardDraft,
              airportCard: airportCardDraft,
            }
          : payload
      );
      localStorage.setItem("aeroops.tabPreferences", JSON.stringify(cleanTabPreferences));
      localStorage.setItem("aeroops.customMenus", JSON.stringify(cleanCustomMenus));
      localStorage.setItem("aeroops.tabOrder", JSON.stringify(cleanTabOrder));
      localStorage.setItem("aeroops.moreMenu", JSON.stringify(cleanMoreMenu));
      localStorage.setItem("aeroops.navItemsOrder", JSON.stringify(cleanNavItemsOrder));
      localStorage.setItem("aeroops.defaultOccTab", defaultOccTab || "schedule");
      localStorage.setItem("aeroops.navLayout", draft.navLayout || "top");
      localStorage.setItem("aeroops.headerToolsLayout", cleanHeaderToolsLayout);
      saveHeaderToolsConfig(cleanHeaderToolsList);
      localStorage.setItem("aeroops.crewContactCard", JSON.stringify(crewCardDraft));
      localStorage.setItem("aeroops.airportCard", JSON.stringify(airportCardDraft));
      window.dispatchEvent(new Event("aeroops:headerToolsConfigChanged"));
      window.dispatchEvent(new Event("aeroops:headerToolsLayoutChanged"));
      window.dispatchEvent(new Event("aeroops:prefsChanged"));
      showToast(
        lbl(
          "✅ تم حفظ التغييرات وتعميم القوائم والنمط والشريط الرئيسي وتصميم الجدول",
          "✅ Settings saved & synced across system"
        )
      );
    } catch (e) {
      showToast("❌ " + lbl("فشل الحفظ", "Save failed") + ": " + e.message);
    } finally {
      setSaving(false);
    }
  };

  const resetToDefault = () => {
    setCrewCardDraft(DEFAULT_CREW_CARD_CONFIG);
    saveCrewContactCardConfig(DEFAULT_CREW_CARD_CONFIG);
    setAirportCardDraft(DEFAULT_AIRPORT_CARD_CONFIG);
    saveAirportCardConfig(DEFAULT_AIRPORT_CARD_CONFIG);
    setContextMenuDraft(DEFAULT_FLIGHT_CONTEXT_MENU_ITEMS);
    saveFlightContextMenuConfig(DEFAULT_FLIGHT_CONTEXT_MENU_ITEMS);
    applyScheduleDesign(DEFAULT_SCHEDULE_DESIGN, { persist: true });
    localStorage.setItem("aeroops.enableScheduleJlPhoto", "true");
    localStorage.setItem("aeroops.enableJourneyLogForm", "true");
    localStorage.setItem("aeroops.enablePermitRqstForm", "true");
    localStorage.setItem("aeroops.defaultOccTab", "schedule");
    setJourneyLogFormEnabledInSettings(true).catch(() => {});
    setPermitRqstFormEnabledInSettings(true).catch(() => {});
    setDraft({
      ...draft,
      tabPreferences: {
        ...DEFAULT_TAB_PREFERENCES,
        __defaultOccTab: "schedule",
        __enableScheduleJlPhoto: true,
        __enableJourneyLogForm: true,
        __enablePermitRqstForm: true,
      },
      customMenus: [],
      defaultOccTab: "schedule",
      navLayout: "top",
      globalTheme: DEFAULT_GLOBAL_THEME,
      portalTheme: DEFAULT_GLOBAL_THEME,
      scheduleDesign: DEFAULT_SCHEDULE_DESIGN,
      flightContextMenuConfig: DEFAULT_FLIGHT_CONTEXT_MENU_ITEMS,
      enableScheduleJlPhoto: true,
      enableJourneyLogForm: true,
      enablePermitRqstForm: true,
    });
    if (canChangeTheme) {
      selectUnifiedTheme(DEFAULT_GLOBAL_THEME);
    }
  };

  const cardStyle = {
    backgroundColor: "var(--bg-card)",
    border: "1px solid var(--border-default)",
    boxShadow: "var(--shadow-sm)",
  };

  const activeUnifiedTheme =
    draft.globalTheme || draft.portalTheme || DEFAULT_GLOBAL_THEME;
  const activeScheduleDesign =
    draft.scheduleDesign ||
    settings?.scheduleDesign ||
    settings?.tabPreferences?.__scheduleDesign ||
    getScheduleDesign(DEFAULT_SCHEDULE_DESIGN);

  const SUB_SECTIONS = [
    { id: "themes", ar: "الثيمات وتصميم الجدول", en: "Themes & Schedule" },
    { id: "header_nav", ar: "الشريط العلوي والتنقل", en: "Top Bar & Nav" },
    { id: "menus_tabs", ar: "القوائم والتبويبات", en: "Menus & Tabs" },
    { id: "flight_menu", ar: "منسدلة الرحلة والنماذج", en: "Flight Menu & Forms" },
    { id: "portal", ar: "بوابة الطاقم", en: "Crew Portal" },
    { id: "crew_card", ar: "بطاقات الطاقم والمطار", en: "Crew & Airport Cards" },
    { id: "schedule_design", ar: "قوالب الجدول", en: "Schedule Layouts" },
    { id: "all", ar: "عرض شامل", en: "All Sections" },
  ];

  return (
    <div className="w-full space-y-2.5">
      {!editable && (
        <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-500 text-xs flex items-center gap-2 font-bold">
          <Lock className="w-4 h-4 shrink-0" /> {t.readOnly || lbl("عرض فقط", "Read-only")}
        </div>
      )}

      {/* Compact Sticky Filter + Action Strip */}
      <div
        className="p-1.5 rounded-xl flex flex-wrap items-center justify-between gap-2"
        style={cardStyle}
      >
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {SUB_SECTIONS.map((sec) => {
            const isSel = activeSubSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSubSection(sec.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  isSel ? "text-white shadow-2xs" : "hover:opacity-80"
                }`}
                style={
                  isSel
                    ? { background: "var(--brand-gradient)" }
                    : {
                        backgroundColor: "var(--bg-app)",
                        color: "var(--text-primary)",
                        border: "1px solid var(--border-default)",
                      }
                }
              >
                {lbl(sec.ar, sec.en)}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!canChangeTabPrefs}
            onClick={resetToDefault}
            className="px-2.5 py-1 rounded-lg text-[11px] font-bold border transition disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-muted)",
            }}
          >
            {lbl("الافتراضي", "Reset")}
          </button>
          <button
            type="button"
            disabled={!editable || saving}
            onClick={save}
            className="px-3 py-1 rounded-lg text-white text-[11px] font-bold flex items-center gap-1.5 transition active:scale-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            style={{
              background: "var(--brand-gradient)",
              boxShadow: "var(--shadow-sm)",
            }}
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "…" : lbl("حفظ وتثبيت المظهر", "Save & Sync")}</span>
          </button>
        </div>
      </div>

      {/* ═══ SECTION 1: COMPACT EXECUTIVE THEMES SELECTOR ═══ */}
      {(activeSubSection === "all" || activeSubSection === "themes") && (
      <section className="p-3 rounded-xl space-y-2.5" style={cardStyle}>
        <div
          className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: "var(--bg-app)", color: "var(--brand-primary)" }}
            >
              <Palette className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4
                className="text-xs sm:text-sm font-bold flex items-center gap-1.5 truncate"
                style={{ color: "var(--text-primary)" }}
              >
                <span>{lbl("ثيمات المنظومة والشريط العلوي", "System & Top Bar Themes")}</span>
                {!canChangeTheme && (
                  <Lock className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
                )}
              </h4>
              <p className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "مرتبط مباشرة بالشريط العلوي وبوابة الطاقم — اختر أي ثيم للتطبيق الفوري",
                  "Synced directly with the main top bar & Crew Portal — click any theme to apply"
                )}
              </p>
            </div>
          </div>

          <div
            className="inline-flex items-center rounded-lg p-0.5 border shrink-0"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
          >
            <button
              type="button"
              onClick={() => {
                setIsDarkModeLocal(false);
                window.dispatchEvent(new CustomEvent("aeroops:darkModeChanged", { detail: false }));
              }}
              className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                !isDarkModeLocal ? "text-white shadow-2xs" : "opacity-70 hover:opacity-100"
              }`}
              style={!isDarkModeLocal ? { backgroundColor: "var(--brand-primary)" } : { color: "var(--text-primary)" }}
            >
              <Sun className="w-3 h-3" />
              <span>{lbl("نهاري", "Light")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsDarkModeLocal(true);
                window.dispatchEvent(new CustomEvent("aeroops:darkModeChanged", { detail: true }));
              }}
              className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                isDarkModeLocal ? "text-white shadow-2xs" : "opacity-70 hover:opacity-100"
              }`}
              style={isDarkModeLocal ? { backgroundColor: "var(--brand-primary)" } : { color: "var(--text-primary)" }}
            >
              <Moon className="w-3 h-3" />
              <span>{lbl("ليلي", "Dark")}</span>
            </button>
          </div>
        </div>

        {/* Compact Miniaturized Theme Swatch Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2">
          {themeList.map((themeObj) => {
            const isSelected = activeUnifiedTheme === themeObj.id;
            const topbarHex = themeObj.vars?.["--bg-topbar"] || "#1b365d";
            const accentHex = themeObj.preview || themeObj.vars?.["--brand-primary"];
            const surfaceHex = isDarkModeLocal
              ? themeObj.darkVars?.["--bg-app"] || "#0f172a"
              : themeObj.vars?.["--bg-app"] || "#f8fafc";
            return (
              <button
                key={themeObj.id}
                type="button"
                onClick={() => selectUnifiedTheme(themeObj.id)}
                className="group relative rounded-xl border p-2 text-start transition flex items-center gap-2.5 cursor-pointer hover:border-sky-500/60"
                style={{
                  backgroundColor: isSelected ? "var(--bg-app)" : "var(--bg-card)",
                  borderColor: isSelected ? "var(--brand-primary)" : "var(--border-default)",
                  boxShadow: isSelected ? "0 0 0 1px var(--brand-primary)" : undefined,
                }}
              >
                {/* Mini Split Swatch (Top Bar + Accent + Canvas) */}
                <div
                  className="w-9 h-9 rounded-lg border shrink-0 overflow-hidden flex flex-col"
                  style={{
                    borderColor: isSelected ? "var(--brand-primary)" : "var(--border-default)",
                  }}
                >
                  <div className="h-3 w-full" style={{ backgroundColor: topbarHex }} />
                  <div
                    className="flex-1 w-full flex items-center justify-end p-1"
                    style={{ backgroundColor: surfaceHex }}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/70"
                      style={{ backgroundColor: accentHex }}
                    />
                  </div>
                </div>

                {/* Compact Name & Subtitle */}
                <div className="min-w-0 flex-1">
                  <div
                    className="text-xs font-bold truncate leading-tight"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {lbl(themeObj.nameAr, themeObj.name)}
                  </div>
                  <div
                    className="text-[10px] truncate mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {themeObj.badge || themeObj.name}
                  </div>
                </div>

                {isSelected && (
                  <CheckCircle2
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--brand-primary)" }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </section>
      )}

      {/* ═══ SECTION: EXECUTIVE SCHEDULE BOARD DESIGNS (5 LAYOUT ARCHITECTURES) ═══ */}
      {(activeSubSection === "all" || activeSubSection === "themes" || activeSubSection === "schedule_design") && (
      <section className="p-3.5 rounded-xl space-y-3" style={cardStyle}>
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center gap-2">
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: "var(--bg-app)", color: "var(--brand-primary)" }}
            >
              <CalendarDays className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                {lbl(
                  "تصاميم جدول الرحلات الاحترافية (Schedule Board Designs)",
                  "Executive Schedule Board Layouts"
                )}
              </h4>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "اختر القالب البصري لجدول العمليات — يتغيّر فوراً كما يمكن تبديله مباشرة من شريط الجدول",
                  "Switch between 5 OCC layouts anytime here or directly from the Schedule Board toolbar"
                )}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-mono font-semibold" style={{ color: "var(--text-muted)" }}>
            {SCHEDULE_DESIGNS.length} {lbl("تصاميم معتمدة", "Layouts")}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {SCHEDULE_DESIGNS.map((dsn) => {
            const isSel = activeScheduleDesign === dsn.id;
            const pal = dsn.previewPalette || {};
            return (
              <button
                key={dsn.id}
                type="button"
                onClick={() => selectScheduleDesign(dsn.id)}
                className="rounded-xl border transition text-start overflow-hidden flex flex-col justify-between cursor-pointer hover:opacity-95"
                style={{
                  borderColor: isSel ? "var(--brand-primary)" : "var(--border-default)",
                  backgroundColor: "var(--bg-card)",
                  boxShadow: isSel ? "0 0 0 2px var(--brand-accent)" : "none",
                }}
              >
                {/* Miniature Architecture Wireframe */}
                <div className="p-2.5 space-y-2 flex-1 w-full">
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className="font-bold uppercase tracking-wider" style={{ color: dsn.accentColor }}>
                      {dsn.badge}
                    </span>
                    <span style={{ color: isSel ? "var(--brand-primary)" : "var(--text-muted)" }}>
                      {isSel ? lbl("نشط ✓", "Active ✓") : lbl("تطبيق", "Select")}
                    </span>
                  </div>

                  {/* Mockup Screen Preview */}
                  <div
                    className="rounded-lg p-1.5 border space-y-1"
                    style={{
                      backgroundColor: pal.bg || "#f8fafc",
                      borderColor: pal.border || "#cbd5e1",
                    }}
                  >
                    <div
                      className="h-3 rounded flex items-center justify-between px-1.5"
                      style={{ backgroundColor: pal.header || "#0f172a" }}
                    >
                      <span className="w-8 h-1 rounded bg-white/75" />
                      <span className="w-3 h-1 rounded" style={{ backgroundColor: pal.accent || "#0284c7" }} />
                    </div>

                    {dsn.id === "executive_strips" ? (
                      <div className="space-y-1">
                        {[0, 1].map((r) => (
                          <div
                            key={r}
                            className="p-1 rounded border flex items-center justify-between gap-1"
                            style={{ backgroundColor: pal.surface, borderColor: pal.border }}
                          >
                            <span className="w-6 h-1.5 rounded" style={{ backgroundColor: pal.accent }} />
                            <span className="flex-1 h-1 rounded" style={{ backgroundColor: pal.text, opacity: 0.35 }} />
                            <span className="w-4 h-1.5 rounded" style={{ backgroundColor: pal.muted, opacity: 0.4 }} />
                          </div>
                        ))}
                      </div>
                    ) : dsn.id === "compact_matrix" ? (
                      <div className="space-y-0.5">
                        {[0, 1, 2, 3].map((r) => (
                          <div
                            key={r}
                            className="h-2 px-1 flex items-center gap-1 border-b"
                            style={{ borderColor: pal.border }}
                          >
                            <span className="w-4 h-1 rounded" style={{ backgroundColor: pal.accent }} />
                            <span className="flex-1 h-0.5 rounded" style={{ backgroundColor: pal.text, opacity: 0.4 }} />
                            <span className="w-3 h-1 rounded" style={{ backgroundColor: pal.muted, opacity: 0.5 }} />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {[0, 1, 2].map((r) => (
                          <div
                            key={r}
                            className="h-2.5 px-1 rounded flex items-center justify-between gap-1"
                            style={{ backgroundColor: pal.surface, border: `1px solid ${pal.border}` }}
                          >
                            <span className="w-4 h-1 rounded" style={{ backgroundColor: pal.accent }} />
                            <span className="w-7 h-1 rounded" style={{ backgroundColor: pal.text, opacity: 0.65 }} />
                            <span className="w-4 h-1 rounded" style={{ backgroundColor: pal.muted, opacity: 0.5 }} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="text-xs font-bold leading-snug" style={{ color: "var(--text-primary)" }}>
                      {lbl(dsn.nameAr, dsn.nameEn)}
                    </div>
                    <div className="text-[11px] leading-snug mt-0.5 line-clamp-2" style={{ color: "var(--text-muted)" }}>
                      {lbl(dsn.subtitleAr, dsn.subtitleEn)}
                    </div>
                  </div>
                </div>

                <div
                  className="w-full px-3 py-1.5 border-t text-[11px] font-bold flex items-center justify-between"
                  style={{
                    borderColor: "var(--border-default)",
                    backgroundColor: isSel ? "var(--brand-primary)" : "var(--bg-app)",
                    color: isSel ? "#ffffff" : "var(--text-primary)",
                  }}
                >
                  <span>{isSel ? lbl("التصميم المعتمد", "Active Layout") : lbl("تفعيل التصميم", "Use Layout")}</span>
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: dsn.accentColor }} />
                </div>
              </button>
            );
          })}
        </div>
      </section>
      )}

      {/* ═══ SECTION 2 & HEADER TOOLS SIDE-BY-SIDE ═══ */}
      {(activeSubSection === "all" || activeSubSection === "header_nav") && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* Left (5 cols): Navigation Layout + Header Tools Mode */}
        <div className="lg:col-span-5 space-y-3">
          <section className="p-3.5 rounded-xl space-y-2.5" style={cardStyle}>
            <h4
              className="text-xs font-bold flex items-center gap-2"
              style={{ color: "var(--text-primary)" }}
            >
              <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: "var(--bg-app)", color: "var(--brand-primary)" }}>
                <Layout className="w-4 h-4" />
              </div>
              <span>{lbl("تخطيط شريط التنقل الرئيسي", "Navigation Layout")}</span>
              {!canChangeNavLayout && <Lock className="w-3.5 h-3.5" style={{ color: "var(--text-muted)" }} />}
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              {[
                {
                  id: "top",
                  icon: Layout,
                  label: lbl("أفقي أعلى الصفحة (Top Nav)", "Top Navigation"),
                  desc: lbl("شريط علوي مدمج مع قوائم سريعة", "Classic horizontal bar with dropdowns"),
                },
                {
                  id: "side",
                  icon: PanelLeft,
                  label: lbl("جانبي عمودي (Sidebar)", "Side Navigation"),
                  desc: lbl("قائمة جانبية قابلة للطي لعمليات الطيران", "Vertical collapsible sidebar"),
                },
              ].map((opt) => {
                const Icon = opt.icon;
                const isActive = (draft.navLayout || "top") === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!canChangeNavLayout}
                    onClick={() => setDraft({ ...draft, navLayout: opt.id })}
                    className="p-2.5 rounded-lg border-2 transition flex items-center gap-2.5 text-start disabled:opacity-60 cursor-pointer"
                    style={{
                      borderColor: isActive ? "var(--brand-primary)" : "var(--border-default)",
                      backgroundColor: isActive ? "var(--bg-app)" : "var(--bg-card)",
                    }}
                  >
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: isActive ? "var(--brand-primary)" : "var(--bg-app)",
                        color: isActive ? "#ffffff" : "var(--brand-primary)",
                      }}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate" style={{ color: isActive ? "var(--brand-primary)" : "var(--text-primary)" }}>
                        {opt.label}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                        {opt.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="p-3.5 rounded-xl space-y-2.5" style={cardStyle}>
            <div>
              <h4 className="text-xs font-bold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: "var(--bg-app)", color: "var(--brand-primary)" }}>
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <span>{lbl("نمط أدوات الشريط العلوي", "Top Header Tools Display Mode")}</span>
              </h4>
              <p className="text-[11px] mt-1" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "تحكم في عرض الأدوات مباشرة على الشريط أو تجميعها داخل زر 3 أشرطة",
                  "Show tool buttons directly on top bar or group them inside the 3-bars menu"
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              {[
                {
                  id: "direct",
                  icon: Grid,
                  label: lbl("عرض مباشر على الشريط (Direct)", "Direct on Header Bar"),
                  desc: lbl("أزرار مستقلة على الشريط العلوي", "Separate buttons on top bar"),
                },
                {
                  id: "menu",
                  icon: Menu,
                  label: lbl("تجميع داخل 3 أشرطة (Grouped Menu)", "Grouped in 3-Bars Menu"),
                  desc: lbl("تجميع الأدوات داخل قائمة مختصرة أنيقة", "Collapse tools in a clean menu"),
                },
              ].map((opt) => {
                const Icon = opt.icon;
                const currentVal =
                  draft.headerToolsLayout ||
                  (typeof window !== "undefined" && localStorage.getItem("aeroops.headerToolsLayout")) ||
                  "direct";
                const isActive = currentVal === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!canConfigureHeaderTools}
                    onClick={() => {
                      const nextDraft = { ...draft, headerToolsLayout: opt.id };
                      setDraft(nextDraft);
                      if (typeof window !== "undefined") {
                        localStorage.setItem("aeroops.headerToolsLayout", opt.id);
                        window.dispatchEvent(new Event("aeroops:headerToolsLayoutChanged"));
                      }
                      notifyAndSyncLive(nextDraft);
                      showToast(
                        opt.id === "menu"
                          ? lbl("تم تفعيل نمط تجميع الأيقونات داخل قائمة 3 أشرطة", "Header tools set to Grouped Menu")
                          : lbl("تم تفعيل نمط العرض المباشر للأيقونات على الشريط", "Header tools set to Direct Bar")
                      );
                    }}
                    className="p-2.5 rounded-lg border-2 transition flex items-center gap-2.5 text-start cursor-pointer disabled:opacity-50"
                    style={{
                      borderColor: isActive ? "var(--brand-primary)" : "var(--border-default)",
                      backgroundColor: isActive ? "var(--bg-app)" : "var(--bg-card)",
                    }}
                  >
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: isActive ? "var(--brand-primary)" : "var(--bg-app)",
                        color: isActive ? "#ffffff" : "var(--brand-primary)",
                      }}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate" style={{ color: isActive ? "var(--brand-primary)" : "var(--text-primary)" }}>
                        {opt.label}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                        {opt.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right (7 cols): Header Tools Items Reordering & Visibility (Semantic CSS Vars) */}
        <section className="lg:col-span-7 p-3.5 rounded-xl space-y-2.5" style={cardStyle}>
          <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: "var(--bg-app)", color: "var(--brand-primary)" }}>
                <Menu className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                  {lbl(
                    "ترتيب وإظهار الأيقونات في الشريط الرئيسي وقائمة 3 أشرطة",
                    "Top Bar & Grouped Menu Items Order & Visibility"
                  )}
                </h4>
                <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                  {lbl("حدد كل أداة: مباشرة على الشريط أم في القائمة المجمعة ورتّب ظهورها", "Choose direct bar vs grouped menu per tool and reorder")}
                </p>
              </div>
            </div>
            <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "var(--bg-app)", color: "var(--brand-primary)" }}>
              {headerToolsList.filter((t) => t.enabled).length} / {headerToolsList.length} {lbl("مُفعّل", "Active")}
            </span>
          </div>

          <div className="space-y-1.5">
            {headerToolsList.filter((tool) => tool.id !== "lang").map((tool, idx) => {
              const ToolIcon =
                tool.id === "ai_architect"
                  ? Sparkles
                  : tool.id === "airports"
                  ? Compass
                  : tool.id === "settings"
                  ? SettingsIcon
                  : tool.id === "notifications"
                  ? Bell
                  : tool.id === "directory"
                  ? Phone
                  : Palette;

              return (
                <div
                  key={tool.id}
                  className={`p-2 rounded-lg border transition flex items-center justify-between gap-2 ${
                    tool.enabled ? "" : "opacity-55"
                  }`}
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-5 h-5 rounded text-[10px] font-mono font-bold flex items-center justify-center shrink-0 border"
                      style={{
                        backgroundColor: "var(--bg-card)",
                        borderColor: "var(--border-default)",
                        color: "var(--brand-primary)",
                      }}
                    >
                      #{idx + 1}
                    </span>

                    <div
                      className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 border"
                      style={{
                        backgroundColor: "var(--bg-card)",
                        borderColor: "var(--border-default)",
                        color: "var(--brand-primary)",
                      }}
                    >
                      <ToolIcon className="w-3.5 h-3.5" />
                    </div>

                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                        {lbl(tool.label_ar, tool.label_en)}
                      </div>
                      <div className="text-[10px] font-mono truncate" style={{ color: "var(--text-muted)" }}>
                        {tool.id}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={!canConfigureHeaderTools}
                      onClick={() => handleToggleHeaderToolDirect(tool.id)}
                      className="px-2 py-1 rounded-md text-[10px] font-bold border transition flex items-center gap-1 cursor-pointer disabled:opacity-45"
                      style={
                        tool.showDirect !== false
                          ? {
                              backgroundColor: "rgba(14, 165, 233, 0.12)",
                              color: "var(--brand-primary)",
                              borderColor: "rgba(14, 165, 233, 0.35)",
                            }
                          : {
                              backgroundColor: "var(--bg-card)",
                              color: "var(--text-primary)",
                              borderColor: "var(--border-default)",
                            }
                      }
                      title={lbl("تبديل بين العرض المباشر أو قائمة 3 أشرطة", "Toggle Direct vs Grouped Menu")}
                    >
                      {tool.showDirect !== false ? (
                        <>
                          <Zap className="w-3 h-3" />
                          <span>{lbl("مباشر", "Direct")}</span>
                        </>
                      ) : (
                        <>
                          <Menu className="w-3 h-3" />
                          <span>{lbl("3 أشرطة", "Menu")}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!canConfigureHeaderTools || idx === 0}
                      onClick={() => handleMoveHeaderToolUp(idx)}
                      className="p-1 rounded border disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-card)",
                        borderColor: "var(--border-default)",
                        color: "var(--text-primary)",
                      }}
                      title={lbl("تحريك لأعلى", "Move Up")}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={!canConfigureHeaderTools || idx === headerToolsList.length - 1}
                      onClick={() => handleMoveHeaderToolDown(idx)}
                      className="p-1 rounded border disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-card)",
                        borderColor: "var(--border-default)",
                        color: "var(--text-primary)",
                      }}
                      title={lbl("تحريك لأسفل", "Move Down")}
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>

                    <label className="flex items-center gap-1 cursor-pointer ms-1">
                      <input
                        type="checkbox"
                        disabled={!canConfigureHeaderTools}
                        checked={tool.enabled}
                        onChange={() => handleToggleHeaderTool(tool.id)}
                        className="w-3.5 h-3.5 rounded text-sky-600 focus:ring-sky-500 cursor-pointer"
                      />
                      <span className="text-[11px] font-bold" style={{ color: "var(--text-primary)" }}>
                        {tool.enabled ? lbl("مفعل", "On") : lbl("مخفي", "Off")}
                      </span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      )}

      {/* ═══ SECTION: CREW PORTAL ICONS & STYLE (تخصيص أيقونات ونمط بوابة الطاقم) ═══ */}
      {(activeSubSection === "all" || activeSubSection === "portal") && (
      <section className="p-3.5 rounded-xl space-y-3" style={cardStyle}>
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <div>
            <h4 className="text-sm font-bold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
              <Sparkles className="w-4 h-4 text-amber-500" />
              {lbl("نمط وأيقونات بوابة الطاقم (Crew Portal)", "Crew Portal Icons & Style")}
            </h4>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "تخصيص أيقونات الأقسام ونمط عرضها على بوابات الطاقم (بدون إيموجي - عصرية واحترافية)",
                "Customize icon style and individual tab icons across Crew Portal (Clean & modern, no emojis)"
              )}
            </p>
          </div>
        </div>

        {/* Icon Style Selector */}
        <div className="space-y-3">
          <label className="text-xs font-bold block" style={{ color: "var(--text-primary)" }}>
            {lbl("نمط التصميم البصري للأيقونات في كرو بورتال:", "Crew Portal Visual Icon Style:")}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                id: "vector3d",
                label: lbl("ثلاثية الأبعاد (3D Vector)", "3D Vector Illuminated"),
                desc: lbl("أيقونات ثلاثية الأبعاد مجسمة بلمعان تفاعلي", "3D isometric illuminated vector icons"),
                Icon: Layers,
              },
              {
                id: "minimalist",
                label: lbl("خطية عصرية (Lucide Minimalist)", "Modern Minimalist Lines"),
                desc: lbl("أيقونات خطية عصرية مدمجة وأنيقة", "Clean vector line icons with accent tint"),
                Icon: Grid,
              },
              {
                id: "glassmorphism",
                label: lbl("زجاجية متوهجة (Glassmorphism)", "Glass Badged Glow"),
                desc: lbl("أيقونات شفافة زجاجية بتأثير التوهج", "Glass frosted badge with ambient glow"),
                Icon: Sparkles,
              },
              {
                id: "watermark_logo",
                label: lbl("شعار الشركة المائي (Watermark Logo)", "Company Logo Watermark"),
                desc: lbl("عرض شعار الشركة خلفية مائية شفافة خلف الأيقونات والكروت", "Company logo watermark displayed behind icons & cards"),
                Icon: ImageIcon,
              },
            ].map((st) => {
              const StIcon = st.Icon;
              const isActive = (draft.portalIconStyle || "vector3d") === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    const updated = { ...draft, portalIconStyle: st.id };
                    setDraft(updated);
                    notifyAndSyncLive(updated);
                  }}
                  className="p-3 rounded-xl border-2 transition text-start flex flex-col justify-between cursor-pointer"
                  style={{
                    borderColor: isActive ? "var(--brand-primary)" : "var(--border-default)",
                    backgroundColor: isActive ? "var(--bg-app)" : "var(--bg-card)",
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <StIcon
                      className="w-5 h-5"
                      style={{ color: isActive ? "var(--brand-primary)" : "var(--text-muted)" }}
                    />
                    {isActive && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500">
                        {lbl("محدد", "Selected")}
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                      {st.label}
                    </div>
                    <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                      {st.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Watermark Logo Customization Subsection */}
        <div
          className="p-3.5 rounded-xl border space-y-3"
          style={{
            backgroundColor: "var(--bg-app)",
            borderColor: "var(--border-default)",
          }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-bold text-xs flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                <ImageIcon className="w-4 h-4 text-sky-500" />
                <span>{lbl("إعدادات شعار الشركة المائي في كرو بورتال:", "Watermark Logo Settings:")}</span>
              </div>
              <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "يُعرض هذا الشعار كعلامة مائية شفافة أنيقة خلف كروت وأيقونات الطاقم عند اختيار نمط «شعار الشركة المائي»",
                  "Rendered as a watermark background behind Crew Portal cards when Watermark Logo style is active"
                )}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={watermarkRef}
                type="file"
                accept="image/*"
                onChange={uploadWatermarkLogo}
                className="hidden"
                disabled={!editable || uploadingWatermark}
              />
              <button
                type="button"
                onClick={() => watermarkRef.current?.click()}
                disabled={!editable || uploadingWatermark}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 shadow-sm transition disabled:opacity-50 flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingWatermark ? "…" : lbl("تغيير الشعار المائي", "Upload Watermark Logo")}</span>
              </button>
              {draft.portalWatermarkLogo && (
                <button
                  type="button"
                  onClick={removeWatermarkLogo}
                  disabled={!editable}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-rose-500 hover:bg-rose-500/10 border border-rose-500/20 transition"
                  title={lbl("إزالة واستخدام الشعار الرئيسي", "Remove & use main logo")}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Opacity Slider & Live Watermark Preview */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center pt-2 border-t" style={{ borderColor: "var(--border-default)" }}>
            <div className="md:col-span-2 space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <span style={{ color: "var(--text-primary)" }}>
                  {lbl("درجة شفافية الشعار المائي (Opacity):", "Watermark Opacity:")}
                </span>
                <span className="font-mono text-sky-500">
                  {Math.round((draft.portalWatermarkOpacity ?? 0.18) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.05"
                max="0.50"
                step="0.01"
                value={draft.portalWatermarkOpacity ?? 0.18}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  const updated = { ...draft, portalWatermarkOpacity: val };
                  setDraft(updated);
                  notifyAndSyncLive(updated);
                }}
                className="w-full cursor-pointer accent-sky-500"
              />
              <div className="flex justify-between text-[10px]" style={{ color: "var(--text-muted)" }}>
                <span>{lbl("خفيف جداً (5%)", "Subtle (5%)")}</span>
                <span>{lbl("قياسي (18%)", "Standard (18%)")}</span>
                <span>{lbl("بارز (50%)", "Prominent (50%)")}</span>
              </div>
            </div>

            {/* Mini Card Preview */}
            <div
              className="relative p-3 rounded-xl border flex flex-col items-center justify-center text-center overflow-hidden min-h-[90px]"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-default)",
              }}
            >
              {/* Background Watermark Preview */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none p-2">
                {toDisplayImageUrl(draft.portalWatermarkLogo || settings?.logo) ? (
                  <img
                    src={toDisplayImageUrl(draft.portalWatermarkLogo || settings?.logo)}
                    alt="Preview"
                    className="max-h-full max-w-full object-contain"
                    style={{ opacity: draft.portalWatermarkOpacity ?? 0.18 }}
                  />
                ) : (
                  <Shield
                    className="w-12 h-12 text-muted-foreground"
                    style={{ opacity: draft.portalWatermarkOpacity ?? 0.18 }}
                  />
                )}
              </div>

              {/* Foreground content mockup */}
              <div className="relative z-10 space-y-1">
                <Plane className="w-5 h-5 mx-auto" style={{ color: "var(--brand-primary)" }} />
                <span className="font-bold text-xs block" style={{ color: "var(--text-primary)" }}>
                  {lbl("معاينة كارت الطاقم", "Crew Card Preview")}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Journey Log Photo Capture Feature Toggle in My Schedule & Crew Portal */}
        <div
          className="p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{
            backgroundColor: isScheduleJlPhotoEnabled
              ? "rgba(16, 185, 129, 0.06)"
              : "var(--bg-app)",
            borderColor: isScheduleJlPhotoEnabled
              ? "rgba(16, 185, 129, 0.4)"
              : "var(--border-default)",
          }}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: isScheduleJlPhotoEnabled
                  ? "rgba(16, 185, 129, 0.14)"
                  : "var(--bg-card)",
                color: isScheduleJlPhotoEnabled ? "#10b981" : "var(--text-muted)",
              }}
            >
              <Camera className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold flex items-center gap-2 flex-wrap" style={{ color: "var(--text-primary)" }}>
                <span>
                  {lbl(
                    "تفعيل تصوير وحفظ الجورني لوق في ماي سكجول وكرو بورتال (My Schedule JL Camera)",
                    "Enable Journey Log Photo Capture in My Schedule & Crew Portal"
                  )}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                    isScheduleJlPhotoEnabled
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : "bg-slate-500/15 text-slate-500"
                  }`}
                >
                  {isScheduleJlPhotoEnabled ? lbl("مفعّل", "Enabled") : lbl("معطّل", "Disabled")}
                </span>
              </div>
              <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "يسمح للطواقم بالتقاط صورة أو رفع ملف صورة لسجل الرحلة الورقي مباشرة من قسم «جدولي» (My Schedule) وحفظها وأرشفتها في تبويب Journey Log داخل بوابة الطاقم.",
                  "Allows crew members to snap or upload a paper Journey Log photo directly from My Schedule and store it in the Crew Portal Journey Log archive."
                )}
              </p>
            </div>
          </div>

          <label className="flex items-center gap-2 shrink-0 cursor-pointer select-none">
            <input
              type="checkbox"
              disabled={!editable}
              checked={isScheduleJlPhotoEnabled}
              onChange={(e) => handleToggleScheduleJlPhoto(e.target.checked)}
              className="w-4.5 h-4.5 rounded accent-emerald-600 cursor-pointer disabled:opacity-50"
            />
            <span className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {isScheduleJlPhotoEnabled ? lbl("مفعّل", "Active") : lbl("تفعيل", "Enable")}
            </span>
          </label>
        </div>

        {/* Individual Tab Customization */}
        <div className="pt-2 border-t space-y-3" style={{ borderColor: "var(--border-default)" }}>
          <label className="text-xs font-bold block" style={{ color: "var(--text-primary)" }}>
            {lbl("تخصيص أيقونات الأقسام الفردية:", "Individual Tab Icons Customization:")}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {PORTAL_TABS_CUSTOM_CONFIG.map((pt) => {
              const currentIconName = draft.portalCustomIcons?.[pt.id] || pt.defaultIcon;
              return (
                <div
                  key={pt.id}
                  className="p-2.5 rounded-xl border flex items-center justify-between gap-2"
                  style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                      {lbl(pt.label_ar, pt.label_en)}
                    </div>
                    <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                      {currentIconName}
                    </div>
                  </div>
                  <select
                    value={currentIconName}
                    onChange={(e) => {
                      const nextCustom = {
                        ...(draft.portalCustomIcons || {}),
                        [pt.id]: e.target.value,
                      };
                      const updated = { ...draft, portalCustomIcons: nextCustom };
                      setDraft(updated);
                      notifyAndSyncLive(updated);
                    }}
                    className="bg-transparent text-xs font-bold border rounded px-2 py-1 focus:outline-none cursor-pointer"
                    style={{
                      borderColor: "var(--border-default)",
                      color: "var(--brand-primary)",
                      backgroundColor: "var(--bg-card)",
                    }}
                  >
                    {pt.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        </div>
      </section>
      )}

      {/* ═══ SECTION 3 & 4: MENUS & TAB PREFERENCES (FULL-PAGE 12-COL GRID) ═══ */}
      {(activeSubSection === "all" || activeSubSection === "menus_tabs") && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        <div className="lg:col-span-5 space-y-3">
      {/* Default OCC / Top-Bar Shortcut Section Selector */}
      <section className="p-3.5 rounded-xl space-y-2.5" style={cardStyle}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4
              className="text-sm font-bold flex items-center gap-2"
              style={{ color: "var(--text-primary)" }}
            >
              <Calendar className="w-4 h-4 shrink-0" style={{ color: "var(--brand-primary)" }} />
              <span>{lbl("القسم الافتراضي لـ OCC في الشريط العلوي", "Default Section on OCC Click (Top Bar)")}</span>
            </h4>
            <p className="text-[11px] mt-1" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "اختر القسم الذي يفتح افتراضياً عند الضغط على زر OCC / الشعار في الشريط العلوي (الافتراضي: الجدول).",
                "Choose which module opens by default when clicking OCC / Operator code in the top bar (Default: Schedule)."
              )}
            </p>
          </div>
        </div>
        <select
          disabled={!canChangeTabPrefs}
          value={defaultOccTab || "schedule"}
          onChange={(e) => updateDefaultOccTab(e.target.value)}
          className="w-full px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor: "var(--bg-app)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
        >
          {ALL_TABS_CONFIG.map((tb) => (
            <option key={tb.id} value={tb.id} style={{ backgroundColor: "var(--bg-card)", color: "var(--text-primary)" }}>
              {lbl(tb.label_ar, tb.label_en)}
            </option>
          ))}
        </select>
      </section>

      <section className="p-3.5 rounded-xl space-y-3" style={cardStyle}>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4
              className="text-sm font-bold flex items-center gap-2"
              style={{ color: "var(--text-primary)" }}
            >
              <Layers className="w-4 h-4 text-brand-primary" style={{ color: "var(--brand-primary)" }} />
              {lbl(
                "إدارة القوائم المنسدلة الإضافية (Dropdown Menus)",
                "Custom Dropdown Menus & 'More' Menu"
              )}
            </h4>
            <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "أنشئ قوائم منسدلة جديدة أو خصّص قائمة «المزيد»، وأضف إليها أي قسم مثل المبيعات والرحلات العارضة والإدارة العليا بنقرة واحدة.",
                "Create dropdown menus or configure 'More', and assign Sales & Charter, Top Management, or any module directly inside them."
              )}
            </p>
          </div>

          <button
            type="button"
            disabled={!canChangeTabPrefs}
            onClick={() => {
              setEditingMenu(null);
              setMenuDraft({
                id: "",
                label_ar: "",
                label_en: "",
                icon: "Layers",
                defaultTab: "",
                assignedTabs: [],
              });
              setMenuModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-white transition flex items-center gap-1.5 shrink-0 self-start sm:self-auto cursor-pointer disabled:opacity-50"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Plus className="w-4 h-4" />
            <span>{lbl("إضافة قائمة منسدلة", "Add Dropdown Menu")}</span>
          </button>
        </div>

        {/* Built-in 'More' Dropdown Menu Toggle & Title */}
        <div
          className="p-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2"
          style={{
            backgroundColor: moreMenuConfig?.enabled ? "rgba(245, 158, 11, 0.06)" : "var(--bg-app)",
            borderColor: moreMenuConfig?.enabled ? "rgba(245, 158, 11, 0.35)" : "var(--border-default)",
          }}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <MoreHorizontal className="w-4 h-4 text-amber-500 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold flex items-center gap-2 flex-wrap" style={{ color: "var(--text-primary)" }}>
                <span>{lbl("قائمة «المزيد» المنسدلة (More Dropdown)", "'More' Dropdown Menu")}</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  {ALL_TABS_CONFIG.filter((t) => getTabPosition(t.id) === "more").length} {lbl("أقسام", "tabs")}
                </span>
              </div>
              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                <input
                  type="text"
                  disabled={!canChangeTabPrefs}
                  value={moreMenuConfig?.label_ar || ""}
                  onChange={(e) => updateMoreMenuConfig({ label_ar: e.target.value })}
                  placeholder={lbl("الاسم بالعربية (المزيد)", "Arabic Name (More)")}
                  className="px-2 py-1 rounded-lg border text-[11px] font-medium w-32"
                  style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
                <input
                  type="text"
                  disabled={!canChangeTabPrefs}
                  value={moreMenuConfig?.label_en || ""}
                  onChange={(e) => updateMoreMenuConfig({ label_en: e.target.value })}
                  placeholder="English (More)"
                  dir="ltr"
                  className="px-2 py-1 rounded-lg border text-[11px] font-medium w-28"
                  style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
            </div>
          </div>

          <label className="flex items-center gap-1.5 cursor-pointer shrink-0 select-none">
            <input
              type="checkbox"
              disabled={!canChangeTabPrefs}
              checked={Boolean(moreMenuConfig?.enabled)}
              onChange={(e) => updateMoreMenuConfig({ enabled: e.target.checked })}
              className="w-4 h-4 rounded accent-amber-600 cursor-pointer"
            />
            <span className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {moreMenuConfig?.enabled ? lbl("مفعّلة", "Active") : lbl("تفعيل", "Enable")}
            </span>
          </label>
        </div>

        {customMenus.length === 0 ? (
          <div
            className="p-5 rounded-xl border border-dashed text-center flex flex-col items-center justify-center gap-2"
            style={{
              borderColor: "var(--border-default)",
              backgroundColor: "var(--bg-app)",
            }}
          >
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{
                backgroundColor: "rgba(37, 99, 235, 0.1)",
                color: "var(--brand-primary)",
              }}
            >
              <Layers className="w-4.5 h-4.5" />
            </div>
            <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl("لا توجد قوائم منسدلة مخصصة حتى الآن", "No custom dropdown menus yet")}
            </div>
            <div className="text-[11px] max-w-sm text-center" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "انقر على زر «إضافة قائمة منسدلة» أعلاه لإنشاء قائمة (مثل: الإدارة والمبيعات) واختيار الأقسام داخلها مباشرة.",
                "Click 'Add Dropdown Menu' above to create a dropdown menu and assign Sales, Top Management, or any modules directly inside it."
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2">
            {customMenus.map((cm, index) => {
              const MenuIcon = getMenuIconComponent(cm.icon);
              const assignedTabsList = ALL_TABS_CONFIG.filter((t) => getTabPosition(t.id) === cm.id);
              const tabsCount = assignedTabsList.length;
              const isExpanded = expandedMenuId === cm.id;
              return (
                <div
                  key={cm.id}
                  className="p-2.5 rounded-lg border transition space-y-2"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: isExpanded ? "var(--brand-primary)" : "var(--border-default)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: "rgba(37, 99, 235, 0.1)",
                          color: "var(--brand-primary)",
                        }}
                      >
                        <MenuIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div
                          className="text-sm font-bold truncate"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {lbl(cm.label_ar || cm.label_en, cm.label_en || cm.label_ar)}
                        </div>
                        <div className="text-[11px] text-muted-foreground flex items-center gap-2 mt-0.5">
                          <span className="truncate">{cm.label_en || cm.label_ar}</span>
                          <span>•</span>
                          <span className="font-semibold text-brand-primary" style={{ color: "var(--brand-primary)" }}>
                            {tabsCount} {lbl("قسم", "modules")}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={!canChangeTabPrefs}
                        onClick={() => setExpandedMenuId(isExpanded ? null : cm.id)}
                        className="px-2 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-40"
                        style={{
                          backgroundColor: isExpanded ? "var(--brand-primary)" : "var(--bg-card)",
                          borderColor: isExpanded ? "var(--brand-primary)" : "var(--border-default)",
                          color: isExpanded ? "#ffffff" : "var(--brand-primary)",
                        }}
                        title={lbl("اختيار الأقسام داخل هذه القائمة", "Assign Modules")}
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        <span>{lbl("الأقسام", "Modules")}</span>
                      </button>

                      <button
                        type="button"
                        disabled={!canChangeTabPrefs || index === 0}
                        onClick={() => moveCustomMenu(index, "up")}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition disabled:opacity-30"
                        title={lbl("تقديم القائمة للأعلى في الشريط", "Move Menu Up")}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={!canChangeTabPrefs || index === customMenus.length - 1}
                        onClick={() => moveCustomMenu(index, "down")}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition disabled:opacity-30"
                        title={lbl("تأخير القائمة للأسفل في الشريط", "Move Menu Down")}
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={!canChangeTabPrefs}
                        onClick={() => {
                          setEditingMenu(cm);
                          setMenuDraft({
                            id: cm.id,
                            label_ar: cm.label_ar || "",
                            label_en: cm.label_en || "",
                            icon: cm.icon || "Layers",
                            defaultTab: cm.defaultTab || "",
                            assignedTabs: ALL_TABS_CONFIG.filter((t) => getTabPosition(t.id) === cm.id).map((t) => t.id),
                          });
                          setMenuModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg transition hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-50"
                        style={{ color: "var(--brand-primary)" }}
                        title={lbl("تعديل الاسم والأيقونة والأقسام", "Edit Menu")}
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={!canChangeTabPrefs}
                        onClick={() => handleDeleteMenu(cm.id)}
                        className="p-1.5 rounded-lg transition hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500 disabled:opacity-50"
                        title={lbl("حذف القائمة", "Delete Menu")}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Quick Default Tab Selector on Click for this Custom Menu */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                      {lbl("القسم الافتراضي عند الضغط:", "Default on Click:")}
                    </span>
                    <select
                      disabled={!canChangeTabPrefs}
                      value={cm.defaultTab || ""}
                      onChange={(e) => updateCustomMenuDefaultTab(cm.id, e.target.value)}
                      className="px-2 py-1 rounded-lg border text-[11px] font-bold max-w-[200px] cursor-pointer disabled:opacity-50"
                      style={{
                        backgroundColor: "var(--bg-card)",
                        borderColor: "var(--border-default)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <option value="">
                        {/\bocc\b|اوس\s*سي|أو\s*سي\s*سي/i.test(`${cm.label_en || ""} ${cm.label_ar || ""}`)
                          ? lbl("تلقائي (الجدول - Schedule)", "Auto (Schedule)")
                          : lbl("فتح القائمة المنسدلة فقط", "Open Dropdown Only")}
                      </option>
                      <option value="none">{lbl("فتح القائمة المنسدلة فقط", "Open Dropdown Only")}</option>
                      {ALL_TABS_CONFIG.map((tb) => (
                        <option key={tb.id} value={tb.id}>
                          {lbl(tb.label_ar, tb.label_en)}
                          {getTabPosition(tb.id) === cm.id ? " ★" : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Assigned preview chips */}
                  {tabsCount > 0 && !isExpanded && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {assignedTabsList.map((tb) => (
                        <span
                          key={tb.id}
                          className="text-[10px] font-bold px-2 py-0.5 rounded-md border"
                          style={{
                            backgroundColor: "var(--bg-card)",
                            borderColor: "var(--border-default)",
                            color: "var(--text-primary)",
                          }}
                        >
                          {lbl(tb.label_ar, tb.label_en)}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Quick Inline Module Assignment Grid */}
                  {isExpanded && (
                    <div
                      className="p-2.5 rounded-lg border space-y-2"
                      style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
                    >
                      <div className="text-[11px] font-bold" style={{ color: "var(--text-muted)" }}>
                        {lbl(
                          "اختر الأقسام المراد عرضها داخل هذه القائمة المنسدلة (بما في ذلك المبيعات والإدارة العليا):",
                          "Toggle modules to include inside this dropdown menu (including Sales & Top Management):"
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {ALL_TABS_CONFIG.map((tb) => {
                          const isChecked = getTabPosition(tb.id) === cm.id;
                          const TbIcon = tb.icon;
                          return (
                            <button
                              key={tb.id}
                              type="button"
                              disabled={!canChangeTabPrefs}
                              onClick={() => toggleTabInCustomMenu(tb.id, cm.id)}
                              className={`px-2 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                                isChecked ? "shadow-xs" : "opacity-75 hover:opacity-100"
                              }`}
                              style={
                                isChecked
                                  ? {
                                      backgroundColor: "rgba(37, 99, 235, 0.14)",
                                      borderColor: "var(--brand-primary)",
                                      color: "var(--brand-primary)",
                                    }
                                  : {
                                      backgroundColor: "var(--bg-app)",
                                      borderColor: "var(--border-default)",
                                      color: "var(--text-primary)",
                                    }
                              }
                            >
                              <TbIcon className="w-3 h-3 shrink-0" />
                              <span>{lbl(tb.label_ar, tb.label_en)}</span>
                              {isChecked && <Check className="w-3 h-3 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ═══ SECTION 3.5: UNIFIED TOP BAR DISPLAY & ORDERING ═══ */}
      <section className="p-3.5 rounded-xl" style={cardStyle}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h4
              className="text-sm font-bold flex items-center gap-2"
              style={{ color: "var(--text-primary)" }}
            >
              <Layout className="w-4 h-4 text-brand-primary" style={{ color: "var(--brand-primary)" }} />
              {lbl(
                "ترتيب وتداخل عناصر شريط التنقل العلوي المباشر",
                "Top Navigation Bar Unified Items Order"
              )}
            </h4>
            <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "التحكم في الترتيب المباشر لجميع التبويبات والقوائم المنسدلة (بما فيها قائمة 'المزيد') على شريط التنقل العلوي في الواجهة. يمكنك ترتيبها بأي تسلسل تريده وتتحدث فورياً",
                "Reorder primary tabs, custom dropdown menus, and the 'More' menu seamlessly across the top navigation bar"
              )}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {unifiedTopBarElements.map((el, idx) => {
            const IconComp = el.icon || Layers;
            const label = lbl(el.label_ar, el.label_en);

            return (
              <div
                key={`top_bar_el_${el.id}`}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border transition"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex flex-col gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={!canChangeTabPrefs || idx === 0}
                      onClick={() => moveTopBarItem(el.id, "up")}
                      className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 transition disabled:opacity-20 text-slate-500 cursor-pointer"
                      title={lbl("تقديم العنصر للأمام في الشريط", "Move Item Left/Up")}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!canChangeTabPrefs || idx === unifiedTopBarElements.length - 1}
                      onClick={() => moveTopBarItem(el.id, "down")}
                      className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 transition disabled:opacity-20 text-slate-500 cursor-pointer"
                      title={lbl("تأخير العنصر للخلف في الشريط", "Move Item Right/Down")}
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor:
                        el.kind === "tab"
                          ? "rgba(37, 99, 235, 0.1)"
                          : el.kind === "menu"
                          ? "rgba(147, 51, 234, 0.1)"
                          : "rgba(245, 158, 11, 0.1)",
                      color:
                        el.kind === "tab"
                          ? "var(--brand-primary)"
                          : el.kind === "menu"
                          ? "#9333ea"
                          : "#d97706",
                    }}
                  >
                    <IconComp className="w-4 h-4" />
                  </div>

                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold truncate" style={{ color: "var(--text-primary)" }}>
                      {label}
                    </div>
                    <div className="text-[10px] text-muted-foreground flex items-center gap-1.5 truncate">
                      <span>{el.id}</span>
                      <span>•</span>
                      <span className="font-semibold">
                        {el.kind === "tab"
                          ? lbl("تبويب مباشر", "Direct Tab")
                          : el.kind === "menu"
                          ? lbl("قائمة منسدلة مخصصة", "Custom Dropdown Menu")
                          : lbl("قائمة المزيد (More)", "More Menu")}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="px-2.5 py-1 rounded-full text-[11px] font-bold border"
                    style={
                      el.kind === "tab"
                        ? {
                            backgroundColor: "rgba(37, 99, 235, 0.1)",
                            color: "var(--brand-primary)",
                            borderColor: "rgba(37, 99, 235, 0.3)",
                          }
                        : el.kind === "menu"
                        ? {
                            backgroundColor: "rgba(147, 51, 234, 0.1)",
                            color: "#9333ea",
                            borderColor: "rgba(147, 51, 234, 0.3)",
                          }
                        : {
                            backgroundColor: "rgba(245, 158, 11, 0.1)",
                            color: "#d97706",
                            borderColor: "rgba(245, 158, 11, 0.3)",
                          }
                    }
                  >
                    #{idx + 1} {lbl("في الشريط", "on Bar")}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
        </div>

      {/* ═══ SECTION 4: TAB PREFERENCES & VISIBILITY (7 cols) ═══ */}
      <section className="lg:col-span-7 p-3.5 rounded-xl" style={cardStyle}>
        <h4
          className="text-sm font-bold mb-1.5 flex items-center gap-2"
          style={{ color: "var(--text-primary)" }}
        >
          <Sparkles className="w-4 h-4" />
          {lbl("تخصيص وترتيب تبويبات المنظومة", "Tab Preferences & Visibility")}
          {!canChangeTabPrefs && (
            <Lock
              className="w-3.5 h-3.5"
              style={{ color: "var(--text-muted)" }}
              title={lbl("ليس لديك صلاحية تخصيص التبويبات", "No permission to customize tabs")}
            />
          )}
        </h4>
        <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>
          {lbl(
            "اختر موضع وترتيب كل تبويب في الواجهة: الشريط الأساسي المباشر، أو قائمة «المزيد» المنسدلة، أو إحدى القوائم المنسدلة المخصصة، أو مخفياً",
            "Reorder and assign each module (including Sales & Top Management) to Primary Bar, More Dropdown, Custom Dropdown Menu, or Hidden"
          )}
        </p>

        <div className="relative mb-2.5">
          <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-3 opacity-50" />
          <input
            type="text"
            value={tabSearch}
            onChange={(e) => setTabSearch(e.target.value)}
            placeholder={lbl("ابحث عن قسم (مثل: المبيعات، الإدارة العليا، التقارير)...", "Search module (e.g. Sales, Top Management)...")}
            className="w-full ps-8 pe-3 py-1.5 rounded-xl border text-xs font-medium"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          />
        </div>

        <div className="space-y-1.5 mt-2 max-h-[560px] overflow-y-auto pr-1">
          {sortedTabs
            .filter((tab) => {
              const q = tabSearch.trim().toLowerCase();
              if (!q) return true;
              return (
                String(tab.label_ar || "").toLowerCase().includes(q) ||
                String(tab.label_en || "").toLowerCase().includes(q) ||
                String(tab.id || "").toLowerCase().includes(q)
              );
            })
            .map((tab, idx) => {
            const Icon = tab.icon;
            const label = lbl(tab.label_ar, tab.label_en);
            const position = getTabPosition(tab.id);
            const isCustom = customMenus.some((m) => m.id === position);
            const activeCustomMenu = customMenus.find((m) => m.id === position);

            return (
              <div
                key={tab.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl border transition"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {/* Move Up / Down Buttons for Tab */}
                  <div className="flex flex-col gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={!canChangeTabPrefs || idx === 0}
                      onClick={() => moveTab(tab.id, "up")}
                      className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 transition disabled:opacity-20 text-slate-500"
                      title={lbl("تقديم التبويب للأعلى", "Move Up")}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!canChangeTabPrefs || idx === sortedTabs.length - 1}
                      onClick={() => moveTab(tab.id, "down")}
                      className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 transition disabled:opacity-20 text-slate-500"
                      title={lbl("تأخير التبويب للأسفل", "Move Down")}
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: "var(--bg-app)" }}
                  >
                    <Icon
                      className="w-4 h-4"
                      style={{ color: "var(--brand-primary)" }}
                    />
                  </div>
                  <div className="min-w-0">
                    <div
                      className="text-xs sm:text-sm font-bold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {label}
                    </div>
                    <div className="text-[10px] text-muted-foreground truncate">
                      {tab.id}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
                  {/* Current Position Badge */}
                  <span
                    className="px-2 py-1 rounded-md text-[11px] font-bold border flex items-center gap-1 shrink-0"
                    style={
                      position === "primary"
                        ? {
                            backgroundColor: "rgba(37, 99, 235, 0.1)",
                            color: "var(--brand-primary)",
                            borderColor: "rgba(37, 99, 235, 0.3)",
                          }
                        : position === "more"
                        ? {
                            backgroundColor: "rgba(245, 158, 11, 0.1)",
                            color: "#d97706",
                            borderColor: "rgba(245, 158, 11, 0.3)",
                          }
                        : isCustom
                        ? {
                            backgroundColor: "rgba(147, 51, 234, 0.1)",
                            color: "#9333ea",
                            borderColor: "rgba(147, 51, 234, 0.3)",
                          }
                        : {
                            backgroundColor: "var(--bg-app)",
                            color: "var(--text-muted)",
                            borderColor: "var(--border-default)",
                          }
                    }
                  >
                    {position === "primary" && lbl("الشريط الأساسي", "Primary Bar")}
                    {position === "more" && lbl("قائمة المزيد (More)", "More Menu")}
                    {isCustom && (
                      <>
                        <Layers className="w-3 h-3" />
                        <span>{lbl(activeCustomMenu?.label_ar || activeCustomMenu?.label_en, activeCustomMenu?.label_en || activeCustomMenu?.label_ar)}</span>
                      </>
                    )}
                    {position === "hidden" && lbl("مخفي", "Hidden")}
                  </span>

                  {/* Destination Dropdown */}
                  <select
                    disabled={!canChangeTabPrefs}
                    value={position}
                    onChange={(e) => setTabPosition(tab.id, e.target.value)}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold border transition bg-transparent cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      color: "var(--text-primary)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    <option value="primary" style={{ backgroundColor: "var(--bg-card)", color: "var(--text-primary)" }}>
                      {lbl("الشريط الأساسي (Top Bar)", "Primary Bar")}
                    </option>
                    <option value="more" style={{ backgroundColor: "var(--bg-card)", color: "var(--text-primary)" }}>
                      {lbl("قائمة المزيد (More)", "More Menu")}
                    </option>
                    {customMenus.length > 0 && (
                      <optgroup label={lbl("القوائم الإضافية المخصصة", "Custom Menus")}>
                        {customMenus.map((cm) => (
                          <option
                            key={cm.id}
                            value={cm.id}
                            style={{ backgroundColor: "var(--bg-card)", color: "var(--text-primary)" }}
                          >
                            {lbl(cm.label_ar || cm.label_en, cm.label_en || cm.label_ar)}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <option value="hidden" style={{ backgroundColor: "var(--bg-card)", color: "var(--text-primary)" }}>
                      {lbl("مخفي تماماً (Hidden)", "Hidden")}
                    </option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>

        <div
          className="flex gap-2 mt-4 pt-4"
          style={{ borderTop: "1px solid var(--border-default)" }}
        >
          <button
            type="button"
            disabled={!canChangeTabPrefs}
            onClick={resetToDefault}
            className="px-3 py-2 rounded-xl text-xs font-bold transition disabled:opacity-60 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-app)",
              color: "var(--text-primary)",
              border: "1px solid var(--border-default)",
            }}
          >
            {lbl("استعادة التفضيلات الافتراضية", "Reset Tabs to Default")}
          </button>
        </div>
      </section>
      </div>
      )}

      {/* ═══ SECTION 5: CREW CONTACT CARD SETTINGS (تخصيص بطاقة معلومات الطاقم) ═══ */}
      {(activeSubSection === "all" || activeSubSection === "crew_card") && (
      <section className="p-3.5 rounded-xl" style={cardStyle}>
        {/* Section Header */}
        <div className="flex items-start justify-between gap-4 mb-4 pb-3 border-b" style={{ borderColor: "var(--border-default)" }}>
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{
                backgroundColor: "rgba(37, 99, 235, 0.1)",
                color: "var(--brand-primary)",
              }}
            >
              <Phone className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base" style={{ color: "var(--text-primary)" }}>
                {lbl("تخصيص بطاقة معلومات الطاقم (Crew Contact Card)", "Crew Contact Card Customization")}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {lbl(
                  "تحكم دقيق في حجم، وحقول، وطريقة تفاعل بطاقة الطاقم التفاعلية عند تمرير الفأرة أو النقر في جدول الرحلات وسكجول",
                  "Full control over card size, display fields, and trigger mode in Schedule & FTL boards"
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateCrewCardConfig(DEFAULT_CREW_CARD_CONFIG)}
            className="px-3 py-1.5 rounded-lg text-xs font-bold transition border hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            {lbl("استعادة الافتراضي", "Reset Card")}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          {/* Settings Controls (Cols 1-7) */}
          <div className="lg:col-span-7 space-y-3">
            {/* 1. Card Size / Zoom Selector (xs..xl) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                  <Sliders className="w-3.5 h-3.5 text-blue-500" />
                  <span>{lbl("حجم وتكبير البطاقة (Zoom / Size)", "Card Zoom & Size")}</span>
                </label>
                <div className="flex items-center gap-1">
                  {(() => {
                    const order = ["xs", "sm", "md", "lg", "xl"];
                    const curIdx = Math.max(0, order.indexOf(crewCardDraft.cardSize || "sm"));
                    return (
                      <>
                        <button
                          type="button"
                          disabled={curIdx === 0}
                          onClick={() => updateCrewCardConfig({ cardSize: order[curIdx - 1] })}
                          className="px-2 py-0.5 rounded border text-xs font-mono font-bold disabled:opacity-40 cursor-pointer"
                          style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}
                          title={lbl("تصغير أكثر", "Zoom Out")}
                        >
                          −
                        </button>
                        <span className="px-2 py-0.5 text-[11px] font-mono tabular-nums font-bold text-blue-600">
                          {CREW_CARD_SIZE_MAP[order[curIdx]]?.width || 248}px
                        </span>
                        <button
                          type="button"
                          disabled={curIdx === order.length - 1}
                          onClick={() => updateCrewCardConfig({ cardSize: order[curIdx + 1] })}
                          className="px-2 py-0.5 rounded border text-xs font-mono font-bold disabled:opacity-40 cursor-pointer"
                          style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}
                          title={lbl("تكبير أكثر", "Zoom In")}
                        >
                          +
                        </button>
                      </>
                    );
                  })()}
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {[
                  { id: "xs", label_ar: "مصغّرة", label_en: "XS", w: "215px" },
                  { id: "sm", label_ar: "مدمجة ★", label_en: "SM ★", w: "248px" },
                  { id: "md", label_ar: "متوسطة", label_en: "MD", w: "290px" },
                  { id: "lg", label_ar: "كبيرة", label_en: "LG", w: "340px" },
                  { id: "xl", label_ar: "موسّعة", label_en: "XL", w: "390px" },
                ].map((s) => {
                  const isSel = (crewCardDraft.cardSize || "sm") === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => updateCrewCardConfig({ cardSize: s.id })}
                      className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                        isSel
                          ? "ring-2 ring-blue-500/50 bg-blue-500/10 border-blue-500/40"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      }`}
                      style={{
                        backgroundColor: isSel ? undefined : "var(--bg-app)",
                        borderColor: isSel ? undefined : "var(--border-default)",
                      }}
                    >
                      <div className="text-[11px] font-bold" style={{ color: isSel ? "var(--brand-primary)" : "var(--text-primary)" }}>
                        {lbl(s.label_ar, s.label_en)}
                      </div>
                      <div className="text-[9.5px] font-mono tabular-nums text-muted-foreground mt-0.5">
                        {s.w}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Trigger Mode Selector */}
            <div className="space-y-2">
              <label className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                <MousePointer className="w-3.5 h-3.5 text-blue-500" />
                <span>{lbl("طريقة الفتح والتفاعل (Trigger Mode)", "Trigger Mode")}</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  {
                    id: "both",
                    label_ar: "تمرير ونقر (Both)",
                    label_en: "Hover & Click",
                    desc_ar: "يفتح بالمرور أو الضغط",
                    desc_en: "Opens on hover or click",
                  },
                  {
                    id: "hover",
                    label_ar: "تمرير فقط (Hover)",
                    label_en: "Hover Only",
                    desc_ar: "يفتح عند الوقوف بالمؤشر",
                    desc_en: "Opens on mouse hover",
                  },
                  {
                    id: "click",
                    label_ar: "نقر فقط (Click)",
                    label_en: "Click Only",
                    desc_ar: "يفتح عند الضغط بالماوس",
                    desc_en: "Opens on mouse click",
                  },
                ].map((m) => {
                  const isSel = (crewCardDraft.triggerMode || "both") === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => updateCrewCardConfig({ triggerMode: m.id })}
                      className={`p-2.5 rounded-xl border text-start transition cursor-pointer ${
                        isSel
                          ? "ring-2 ring-blue-500/50 bg-blue-500/10 border-blue-500/40"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      }`}
                      style={{
                        backgroundColor: isSel ? undefined : "var(--bg-app)",
                        borderColor: isSel ? undefined : "var(--border-default)",
                      }}
                    >
                      <div className="text-xs font-bold" style={{ color: isSel ? "var(--brand-primary)" : "var(--text-primary)" }}>
                        {lbl(m.label_ar, m.label_en)}
                      </div>
                      <div className="text-[10px] text-muted-foreground mt-0.5">
                        {lbl(m.desc_ar, m.desc_en)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Display Field Toggles */}
            <div className="space-y-2.5">
              <label className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-500" />
                <span>{lbl("الحقول والمعلومات المعروضة (Visible Information)", "Visible Fields & Information")}</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[
                  {
                    key: "showAvatar",
                    label_ar: "صورة الطاقم / الرمز",
                    label_en: "Crew Photo / Avatar",
                    icon: User,
                  },
                  {
                    key: "showEmpNo",
                    label_ar: "كود الطاقم ورقم الموظف (#EMP)",
                    label_en: "Employee ID Code (#EMP)",
                    icon: Hash,
                  },
                  {
                    key: "showRole",
                    label_ar: "الرتبة والوظيفة (CP/FO/CC)",
                    label_en: "Role & Rank Badge",
                    icon: ShieldCheck,
                  },
                  {
                    key: "showBase",
                    label_ar: "مقر العمل والمحطة الرئيسية (Base)",
                    label_en: "Duty Station Base",
                    icon: MapPin,
                  },
                  {
                    key: "showPhone",
                    label_ar: "رقم الهاتف وزر الاتصال السريع",
                    label_en: "Phone & Quick Call Button",
                    icon: Phone,
                  },
                  {
                    key: "showWhatsApp",
                    label_ar: "زر مراسلة واتساب المباشرة",
                    label_en: "1-Click WhatsApp Button",
                    icon: MessageCircle,
                  },
                  {
                    key: "showEmail",
                    label_ar: "البريد الإلكتروني وزر المراسلة",
                    label_en: "Email & Send Mail Button",
                    icon: Mail,
                  },
                  {
                    key: "showNationality",
                    label_ar: "الجنسية ومقر الطاقم",
                    label_en: "Nationality & Origin",
                    icon: Globe,
                  },
                  {
                    key: "showQualifications",
                    label_ar: "طرازات الطائرات المصرح بها (Ratings)",
                    label_en: "Type Ratings & Aircraft",
                    icon: Plane,
                  },
                  {
                    key: "showDocuments",
                    label_ar: "سريان الجواز والرخصة والشهادة الطبية",
                    label_en: "Passport, License & Medical",
                    icon: FileText,
                  },
                  {
                    key: "showFtlStats",
                    label_ar: "ساعات الخدمة والقطاعات (FTL)",
                    label_en: "Daily FTL Stats & Progress",
                    icon: Clock,
                  },
                  {
                    key: "showFtlAlert",
                    label_ar: "تمييز الطاقم بالأحمر عند تجاوز الحد",
                    label_en: "Red Exceedance Alert & Shield",
                    icon: ShieldAlert,
                  },
                ].map((item) => {
                  const isChecked = crewCardDraft[item.key] !== false;
                  const IconComp = item.icon;
                  return (
                    <label
                      key={item.key}
                      className="flex items-center justify-between p-2.5 rounded-xl border cursor-pointer hover:opacity-90 transition"
                      style={{
                        backgroundColor: isChecked ? "rgba(37, 99, 235, 0.05)" : "var(--bg-app)",
                        borderColor: isChecked ? "rgba(37, 99, 235, 0.3)" : "var(--border-default)",
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <IconComp className="w-3.5 h-3.5 shrink-0 text-blue-500" />
                        <span className="text-xs font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                          {lbl(item.label_ar, item.label_en)}
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => updateCrewCardConfig({ [item.key]: e.target.checked })}
                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Interactive Preview (Cols 8-12) */}
          <div className="lg:col-span-5 flex flex-col">
            <div className="text-xs font-extrabold flex items-center justify-between mb-2" style={{ color: "var(--text-primary)" }}>
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>{lbl("معاينة حية ومباشرة (Live Preview)", "Live Interactive Preview")}</span>
              </span>
              <span className="text-[10px] text-muted-foreground">
                {lbl("تتغير فوراً مع خياراتك", "Updates dynamically")}
              </span>
            </div>

            <div
              className="p-4 rounded-xl border flex-1 flex flex-col items-center justify-center space-y-4"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                minHeight: "360px",
              }}
            >
              {/* Interactive badge test */}
              <div className="text-center space-y-1">
                <div className="text-[11px] text-muted-foreground font-medium">
                  {lbl("جرّب التفاعل مع كود الطاقم في الجدول:", "Test trigger badge as in Schedule:")}
                </div>
                <div className="inline-block p-2 rounded-lg bg-black/5 dark:bg-white/5 border border-black/10">
                  <CrewContactCard
                    member={{
                      id: "preview-pilot",
                      fullName: lbl("كابتن أحمد المنصوري", "Capt. Ahmed Al-Mansouri"),
                      role: "CP",
                      rank: "Captain",
                      empNo: "1042",
                      base: "TIP",
                      phone: "+218912345678",
                      email: "a.mansouri@airline.com",
                      avatar: null,
                    }}
                    flights={[
                      {
                        id: "pf-1",
                        std: new Date().toISOString().slice(0, 10) + "T06:00:00Z",
                        sta: new Date().toISOString().slice(0, 10) + "T09:30:00Z",
                        crewSlots: [{ crewId: "preview-pilot" }],
                      },
                      {
                        id: "pf-2",
                        std: new Date().toISOString().slice(0, 10) + "T11:00:00Z",
                        sta: new Date().toISOString().slice(0, 10) + "T15:00:00Z",
                        crewSlots: [{ crewId: "preview-pilot" }],
                      },
                      {
                        id: "pf-3",
                        std: new Date().toISOString().slice(0, 10) + "T16:00:00Z",
                        sta: new Date().toISOString().slice(0, 10) + "T20:30:00Z",
                        crewSlots: [{ crewId: "preview-pilot" }],
                      },
                      {
                        id: "pf-4",
                        std: new Date().toISOString().slice(0, 10) + "T21:00:00Z",
                        sta: new Date().toISOString().slice(0, 10) + "T23:30:00Z",
                        crewSlots: [{ crewId: "preview-pilot" }],
                      },
                    ]}
                    configOverride={crewCardDraft}
                  >
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-bold border cursor-pointer transition ${
                        crewCardDraft.showFtlAlert !== false
                          ? "bg-rose-500 text-white border-rose-600 font-black"
                          : "bg-blue-500/15 text-blue-600 border-blue-500/30"
                      }`}
                    >
                      1042
                    </span>
                  </CrewContactCard>
                </div>
                <div className="text-[10px] text-muted-foreground italic">
                  {crewCardDraft.triggerMode === "click"
                    ? lbl("(انقر بالماوس على الرقم 1042 لفتح البطاقة)", "(Click badge 1042 to open card)")
                    : lbl("(مرر الفأرة أو انقر على الرقم 1042 لفتح البطاقة)", "(Hover or click badge 1042 to open card)")}
                </div>
              </div>

              {/* Static Preview of Card Content */}
              <div
                className={`rounded-xl border shadow-xl space-y-2 text-xs transition-all max-w-full ${
                  crewCardDraft.cardSize === "xs" || crewCardDraft.cardSize === "sm" ? "p-2.5" : "p-3.5"
                }`}
                style={{
                  width: CREW_CARD_SIZE_MAP[crewCardDraft.cardSize || "sm"]?.width || 248,
                  backgroundColor: "var(--bg-card)",
                  borderColor:
                    crewCardDraft.showFtlAlert !== false ? "rgba(225, 29, 72, 0.45)" : "var(--border-default)",
                  color: "var(--text-primary)",
                  boxShadow:
                    crewCardDraft.showFtlAlert !== false
                      ? "0 10px 25px -5px rgba(225, 29, 72, 0.25)"
                      : "0 10px 25px -5px rgba(0, 0, 0, 0.15)",
                }}
              >
                {/* Header */}
                <div className="flex items-start gap-2 pb-1.5 border-b" style={{ borderColor: "var(--border-default)" }}>
                  {crewCardDraft.showAvatar !== false && (
                    <div
                      className={`${
                        crewCardDraft.cardSize === "xs"
                          ? "w-7 h-7"
                          : crewCardDraft.cardSize === "sm"
                            ? "w-8 h-8"
                            : crewCardDraft.cardSize === "lg" || crewCardDraft.cardSize === "xl"
                              ? "w-11 h-11"
                              : "w-9 h-9"
                      } rounded-lg bg-slate-100 dark:bg-slate-800 border shrink-0 flex items-center justify-center`}
                      style={{ borderColor: "var(--border-default)" }}
                    >
                      <User className="w-4 h-4 text-slate-400" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div
                      className={`font-bold truncate ${
                        crewCardDraft.cardSize === "xs" || crewCardDraft.cardSize === "sm"
                          ? "text-[11px]"
                          : crewCardDraft.cardSize === "lg" || crewCardDraft.cardSize === "xl"
                            ? "text-sm"
                            : "text-xs"
                      }`}
                    >
                      {lbl("كابتن أحمد المنصوري", "Capt. Ahmed Al-Mansouri")}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                      {crewCardDraft.showRole !== false && (
                        <span className="text-[10px] font-extrabold px-1.5 py-0.2 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30">
                          CP (Captain)
                        </span>
                      )}
                      {crewCardDraft.showEmpNo !== false && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-muted-foreground border border-black/5">
                          #1042
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Daily FTL stats */}
                {crewCardDraft.showFtlStats !== false && (
                  <div
                    className={`rounded-xl border p-2 text-[10px] ${
                      crewCardDraft.showFtlAlert !== false
                        ? "bg-rose-500/10 border-rose-500/40 text-rose-600 dark:text-rose-300"
                        : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold mb-1">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{lbl("ساعات الخدمة والقطاعات (FTL)", "Duty & Sectors (FTL)")}</span>
                      </span>
                      {crewCardDraft.showFtlAlert !== false ? (
                        <span className="font-black text-rose-600 dark:text-rose-400">
                          {lbl("متجاوز للحد", "Exceeded")}
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {lbl("ضمن الحدود ✓", "Within Limit ✓")}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[9px] mt-1">
                      <div className="p-1 rounded bg-white/60 dark:bg-slate-900/60 border border-black/5">
                        <span className="block opacity-75">{lbl("الحد الأقصى:", "Max:")}</span>
                        <span className="font-bold font-mono">11h 00m</span>
                      </div>
                      <div className="p-1 rounded bg-white/60 dark:bg-slate-900/60 border border-black/5">
                        <span className="block opacity-75">{lbl("الفعلي:", "Actual:")}</span>
                        <span className="font-bold font-mono text-rose-600 dark:text-rose-400">
                          17h 30m (4 Sct)
                        </span>
                      </div>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full mt-1.5 overflow-hidden">
                      <div className="h-full bg-rose-500 w-full" />
                    </div>
                  </div>
                )}

                {/* Contacts */}
                <div className="space-y-1.5 text-xs">
                  {crewCardDraft.showPhone !== false && (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-muted-foreground truncate text-[11px]">
                        <Phone className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        <span className="font-mono truncate">+218 91 234 5678</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="p-1 rounded-md bg-blue-500/15 text-blue-600">
                          <Phone className="w-3 h-3" />
                        </span>
                        {crewCardDraft.showWhatsApp !== false && (
                          <span className="p-1 rounded-md bg-emerald-500/15 text-emerald-600">
                            <MessageCircle className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {crewCardDraft.showEmail !== false && (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 text-muted-foreground truncate">
                        <Mail className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span className="font-mono truncate">a.mansouri@airline.com</span>
                      </div>
                      <span className="p-1 rounded-md bg-amber-500/15 text-amber-600 shrink-0">
                        <Mail className="w-3 h-3" />
                      </span>
                    </div>
                  )}

                  {crewCardDraft.showBase !== false && (
                    <div className="flex items-center gap-1.5 text-muted-foreground text-[10px] pt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      <span>
                        {lbl("مقر العمل (Base):", "Base:")} <strong className="text-foreground">TIP (Tripoli)</strong>
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ═══ AIRPORT HOVER CARD CUSTOMIZATION SUB-PANEL ═══ */}
        <div className="mt-6 pt-5 border-t space-y-4" style={{ borderColor: "var(--border-default)" }}>
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: "rgba(14, 165, 233, 0.12)",
                  color: "#0284c7",
                }}
              >
                <PlaneIcon className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>
                  {lbl("تخصيص بطاقة المطار التفاعلية (Airport Hover Card)", "Airport Card Size & Fields")}
                </h4>
                <p className="text-xs text-muted-foreground">
                  {lbl(
                    "تكبير وتصغير بطاقة معلومات المطار والشروق/الغروب والحقول الظاهرة عند المرور على كود المطار في الجدول",
                    "Adjust airport popover size, sunrise/sunset strip, and aerodrome spec tiles"
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => updateAirportCardConfig(DEFAULT_AIRPORT_CARD_CONFIG)}
              className="px-3 py-1 rounded-lg text-xs font-bold border hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              {lbl("الافتراضي", "Reset")}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
            <div className="lg:col-span-7 space-y-2.5">
              {/* Size + Zoom Controls */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                    <Sliders className="w-3.5 h-3.5 text-sky-500" />
                    <span>{lbl("حجم وتكبير بطاقة المطار (Zoom / Size)", "Airport Card Size")}</span>
                  </label>
                  <div className="flex items-center gap-1">
                    {(() => {
                      const order = ["xs", "sm", "md", "lg", "xl"];
                      const curIdx = Math.max(0, order.indexOf(airportCardDraft.cardSize || "sm"));
                      return (
                        <>
                          <button
                            type="button"
                            disabled={curIdx === 0}
                            onClick={() => updateAirportCardConfig({ cardSize: order[curIdx - 1] })}
                            className="px-2 py-0.5 rounded border text-xs font-mono font-bold disabled:opacity-40 cursor-pointer"
                            style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}
                          >
                            −
                          </button>
                          <span className="px-2 py-0.5 text-[11px] font-mono tabular-nums font-bold text-sky-600">
                            {AIRPORT_CARD_SIZE_MAP[order[curIdx]]?.width || 258}px
                          </span>
                          <button
                            type="button"
                            disabled={curIdx === order.length - 1}
                            onClick={() => updateAirportCardConfig({ cardSize: order[curIdx + 1] })}
                            className="px-2 py-0.5 rounded border text-xs font-mono font-bold disabled:opacity-40 cursor-pointer"
                            style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}
                          >
                            +
                          </button>
                        </>
                      );
                    })()}
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-1.5">
                  {[
                    { id: "xs", label_ar: "مصغّرة", label_en: "XS", w: "225px" },
                    { id: "sm", label_ar: "مدمجة ★", label_en: "SM ★", w: "258px" },
                    { id: "md", label_ar: "متوسطة", label_en: "MD", w: "298px" },
                    { id: "lg", label_ar: "كبيرة", label_en: "LG", w: "342px" },
                    { id: "xl", label_ar: "موسّعة", label_en: "XL", w: "390px" },
                  ].map((s) => {
                    const isSel = (airportCardDraft.cardSize || "sm") === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => updateAirportCardConfig({ cardSize: s.id })}
                        className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                          isSel
                            ? "ring-2 ring-sky-500/50 bg-sky-500/10 border-sky-500/40"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        }`}
                        style={{
                          backgroundColor: isSel ? undefined : "var(--bg-app)",
                          borderColor: isSel ? undefined : "var(--border-default)",
                        }}
                      >
                        <div className="text-[11px] font-bold" style={{ color: isSel ? "#0284c7" : "var(--text-primary)" }}>
                          {lbl(s.label_ar, s.label_en)}
                        </div>
                        <div className="text-[9.5px] font-mono tabular-nums text-muted-foreground mt-0.5">
                          {s.w}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Airport Field Toggles */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  { key: "showSunTimes", ar: "أوقات الشروق والغروب", en: "Sunrise & Sunset", icon: Sun },
                  { key: "showWeatherNotam", ar: "الطقس والنوتام (METAR/TAF/NOTAM)", en: "METAR / TAF / NOTAM", icon: Radio },
                  { key: "showCoordinates", ar: "الإحداثيات", en: "Coordinates", icon: Compass },
                  { key: "showElevation", ar: "الارتفاع (Elevation)", en: "Elevation", icon: Layers },
                  { key: "showTimezone", ar: "المنطقة الزمنية", en: "Timezone", icon: Clock },
                  { key: "showRunways", ar: "بيانات المدارج", en: "Runways", icon: PlaneIcon },
                ].map((item) => {
                  const isChecked = airportCardDraft[item.key] !== false;
                  const IconC = item.icon;
                  return (
                    <label
                      key={item.key}
                      className="flex items-center justify-between p-2 rounded-xl border cursor-pointer hover:opacity-90 transition"
                      style={{
                        backgroundColor: isChecked ? "rgba(14, 165, 233, 0.06)" : "var(--bg-app)",
                        borderColor: isChecked ? "rgba(14, 165, 233, 0.3)" : "var(--border-default)",
                      }}
                    >
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold truncate">
                        <IconC className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                        <span className="truncate">{lbl(item.ar, item.en)}</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => updateAirportCardConfig({ [item.key]: e.target.checked })}
                        className="w-3.5 h-3.5 rounded text-sky-600 cursor-pointer shrink-0"
                      />
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Airport Interactive Preview */}
            <div
              className="lg:col-span-5 p-4 rounded-xl border flex flex-col items-center justify-center space-y-2 min-h-[160px]"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
              }}
            >
              <div className="text-[11px] text-muted-foreground font-medium">
                {lbl("مرر الفأرة أو انقر لمعاينة بطاقة المطار:", "Hover or click to preview Airport Card:")}
              </div>
              <AirportHoverCard code="HLLM" configOverride={airportCardDraft}>
                <span className="px-3 py-1 rounded-lg font-mono font-black text-xs bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-500/30 cursor-pointer">
                  HLLM (MJI)
                </span>
              </AirportHoverCard>
              <div className="text-[10px] font-mono tabular-nums text-muted-foreground">
                {lbl("العرض الحالي:", "Current width:")} {AIRPORT_CARD_SIZE_MAP[airportCardDraft.cardSize || "sm"]?.width || 258}px
              </div>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* ═══ SECTION: SCHEDULE FLIGHT DROPDOWN MENU CUSTOMIZATION ═══ */}
      {(activeSubSection === "all" || activeSubSection === "flight_menu") && (
      <section className="p-3.5 rounded-xl space-y-3" style={cardStyle}>
        <div
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center gap-2">
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: "var(--bg-app)", color: "var(--brand-primary)" }}
            >
              <ListChecks className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                {lbl(
                  "تخصيص القائمة المنسدلة للرحلة في جدول العمليات (⋮ / Right-Click)",
                  "Customize Schedule Flight Dropdown Menu"
                )}
              </h4>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "اختر العناصر التي تظهر عند فتح قائمة خيارات الرحلة (بما فيها GenDec بالختم وبدونه والرحلة المكتملة JL) مع إمكانية ترتيبها",
                  "Enable, disable, and reorder items displayed in the Schedule row dropdown menu"
                )}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!canChangeTabPrefs}
              onClick={resetFlightMenuDefault}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold border transition disabled:opacity-50 cursor-pointer shrink-0"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-muted)",
              }}
            >
              {lbl("استعادة الافتراضي", "Reset Menu")}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {contextMenuDraft.map((item, idx) => {
            const isEnabled = item.enabled !== false;
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl border transition"
                style={{
                  backgroundColor: isEnabled ? "var(--bg-card)" : "var(--bg-app)",
                  borderColor: isEnabled ? "rgba(37, 99, 235, 0.35)" : "var(--border-default)",
                  opacity: isEnabled ? 1 : 0.65,
                }}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div className="flex flex-col gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={!canChangeTabPrefs || idx === 0}
                      onClick={() => moveFlightMenuItem(idx, "up")}
                      className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-25 cursor-pointer"
                      title={lbl("تحريك للأعلى", "Move Up")}
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={!canChangeTabPrefs || idx === contextMenuDraft.length - 1}
                      onClick={() => moveFlightMenuItem(idx, "down")}
                      className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-25 cursor-pointer"
                      title={lbl("تحريك للأسفل", "Move Down")}
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                      {lbl(item.label_ar, item.label_en)}
                    </div>
                    {item.desc_ar && (
                      <div className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                        {lbl(item.desc_ar, item.label_en)}
                      </div>
                    )}
                  </div>
                </div>

                <label className="flex items-center gap-1.5 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    disabled={!canChangeTabPrefs}
                    checked={isEnabled}
                    onChange={() => toggleFlightMenuItem(item.id)}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                </label>
              </div>
            );
          })}
        </div>

        {/* ── Full Permits & Operational Forms Popup Display Controls ── */}
        <div
          className="mt-3 pt-3 border-t space-y-2.5"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500" />
            <h5 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl(
                "التحكم الكامل بمحتوى القائمة المنبثقة (التصاريح، النماذج، نطاق الظهور، والبيانات)",
                "Full Permits & Popup Menu Content Controls"
              )}
            </h5>
          </div>
          <PopupMenuCustomizerPanel embedded />
        </div>

        {/* ── Operational Forms & AI-Recognized Forms Linked to Flight Context Menu ── */}
        <div
          className="mt-3 pt-3 border-t space-y-2.5"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h5
                className="text-xs font-bold flex items-center gap-1.5"
                style={{ color: "var(--text-primary)" }}
              >
                <FileText className="w-3.5 h-3.5 text-emerald-500" />
                {lbl(
                  `النماذج التشغيلية والنماذج المضافة بالذكاء الاصطناعي في القائمة المنسدلة (${opForms.filter((f) => f.showInContextMenu !== false).length}/${opForms.length})`,
                  `Operational & AI Forms in Flight Dropdown Menu (${opForms.filter((f) => f.showInContextMenu !== false).length}/${opForms.length})`
                )}
              </h5>
              <p className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "فعّل أو أوقف ظهور أي نموذج داخل القائمة المنسدلة للرحلة، أو أضف نموذجاً جديداً (صورة / PDF) للتعرف عليه بالذكاء الاصطناعي وإدراجه فوراً.",
                  "Toggle which operational or AI-scanned forms appear directly inside the flight right-click dropdown menu."
                )}
              </p>
            </div>
          </div>

          {/* Official Journey Log (LWA/FO/F03 REV 00) Activation Banner */}
          <div
            className="p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            style={{
              backgroundColor: isJourneyLogFormEnabled
                ? "rgba(14, 165, 233, 0.07)"
                : "var(--bg-app)",
              borderColor: isJourneyLogFormEnabled
                ? "rgba(14, 165, 233, 0.4)"
                : "var(--border-default)",
            }}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: isJourneyLogFormEnabled
                    ? "rgba(14, 165, 233, 0.15)"
                    : "var(--bg-card)",
                  color: isJourneyLogFormEnabled ? "#0284c7" : "var(--text-muted)",
                }}
              >
                <FileSignature className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold flex items-center gap-2 flex-wrap" style={{ color: "var(--text-primary)" }}>
                  <span>
                    {lbl(
                      "تفعيل نموذج سجل الرحلة الرسمي (Journey Log LWA/FO/F03 REV 00) في النماذج والقائمة المنسدلة للرحلة",
                      "Activate Official Journey Log (LWA/FO/F03 REV 00) in Forms & Flight Dropdown Menu"
                    )}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                      isJourneyLogFormEnabled
                        ? "bg-sky-500/15 text-sky-600 dark:text-sky-400"
                        : "bg-slate-500/15 text-slate-500"
                    }`}
                  >
                    {isJourneyLogFormEnabled ? lbl("مفعّل", "Active") : lbl("معطّل", "Inactive")}
                  </span>
                </div>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  {lbl(
                    "يربط حقول النموذج الرسمي تلقائياً بمعلومات الرحلة (نوع الطائرة، التسجيل، التاريخ، القطاعات 1-5، الأوقات الفعلية، الحمولة، الوقود، التأخير، وتشكيلة الطاقم) ويظهره في قائمة خيارات الرحلة بالجدول.",
                    "Automatically binds flight details, sectors 1-5, actual times, load/fuel, delays, and assigned crew to the official PDF template and exposes it in the flight dropdown menu."
                  )}
                </p>
              </div>
            </div>

            <label className="flex items-center gap-2 shrink-0 cursor-pointer select-none">
              <input
                type="checkbox"
                disabled={!canChangeTabPrefs}
                checked={isJourneyLogFormEnabled}
                onChange={(e) => handleToggleJourneyLogForm(e.target.checked)}
                className="w-4.5 h-4.5 rounded accent-sky-600 cursor-pointer disabled:opacity-50"
              />
              <span className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                {isJourneyLogFormEnabled ? lbl("مفعّل", "Active") : lbl("تفعيل", "Enable")}
              </span>
            </label>
          </div>

          {/* Flight Permit & PPR Request (RQST) Activation Banner */}
          <div
            className="p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            style={{
              backgroundColor: isPermitRqstFormEnabled
                ? "rgba(16, 185, 129, 0.07)"
                : "var(--bg-app)",
              borderColor: isPermitRqstFormEnabled
                ? "rgba(16, 185, 129, 0.4)"
                : "var(--border-default)",
            }}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: isPermitRqstFormEnabled
                    ? "rgba(16, 185, 129, 0.15)"
                    : "var(--bg-card)",
                  color: isPermitRqstFormEnabled ? "#059669" : "var(--text-muted)",
                }}
              >
                <FileText className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold flex items-center gap-2 flex-wrap" style={{ color: "var(--text-primary)" }}>
                  <span>
                    {lbl(
                      "تفعيل نموذج طلب تصريح الطيران و PPR (Flight Permit & PPR Request) في النماذج والقائمة المنسدلة للرحلة",
                      "Activate Flight Permit & PPR Request Form (RQST) in Forms & Flight Dropdown Menu"
                    )}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                      isPermitRqstFormEnabled
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : "bg-slate-500/15 text-slate-500"
                    }`}
                  >
                    {isPermitRqstFormEnabled ? lbl("مفعّل", "Active") : lbl("معطّل", "Inactive")}
                  </span>
                </div>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  {lbl(
                    "يربط النموذج الرسمي تلقائياً بطراز الطائرة، التسجيل، مطارات الإقلاع والوصول، مواعيد الذهاب والعودة (DTG UTC)، المسار، وطبيعة الرحلة ويظهره في القائمة المنسدلة للرحلة بالجدول.",
                    "Automatically populates aircraft type, registration, outbound & return airports, UTC DTG schedules, itinerary, and flight nature on the official Flight Permit & PPR Request PDF."
                  )}
                </p>
              </div>
            </div>

            <label className="flex items-center gap-2 shrink-0 cursor-pointer select-none">
              <input
                type="checkbox"
                disabled={!canChangeTabPrefs}
                checked={isPermitRqstFormEnabled}
                onChange={(e) => handleTogglePermitRqstForm(e.target.checked)}
                className="w-4.5 h-4.5 rounded accent-emerald-600 cursor-pointer disabled:opacity-50"
              />
              <span className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                {isPermitRqstFormEnabled ? lbl("مفعّل", "Active") : lbl("تفعيل", "Enable")}
              </span>
            </label>
          </div>

          {opForms.length === 0 ? (
            <div
              className="p-4 rounded-xl border border-dashed text-center space-y-2"
              style={{
                borderColor: "var(--border-default)",
                backgroundColor: "var(--bg-app)",
              }}
            >
              <div className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
                {lbl("لا توجد نماذج تشغيلية محفوظة حالياً.", "No operational forms saved yet.")}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {opForms.map((form) => {
                const isFormShown = form.showInContextMenu !== false;
                const fieldCount = Array.isArray(form.fields) ? form.fields.length : 0;
                return (
                  <label
                    key={form.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer transition"
                    style={{
                      backgroundColor: isFormShown
                        ? "rgba(16, 185, 129, 0.06)"
                        : "var(--bg-app)",
                      borderColor: isFormShown
                        ? "rgba(16, 185, 129, 0.35)"
                        : "var(--border-default)",
                      opacity: isFormShown ? 1 : 0.7,
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div
                        className="text-xs font-bold truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {form.name}
                      </div>
                      <div
                        className="text-[10px] font-mono tabular-nums flex items-center gap-1.5 mt-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <span className="text-sky-600 dark:text-sky-400 font-bold">
                          {form.format === "pdf" ? "PDF" : "HTML"}
                        </span>
                        <span>·</span>
                        <span>{form.category || "General"}</span>
                        <span>·</span>
                        <span>{fieldCount} {lbl("حقل", "fields")}</span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={isFormShown}
                      onChange={() => handleToggleOpFormContextMenu(form)}
                      disabled={!canChangeTabPrefs}
                      className="w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </section>
      )}

      {/* Master Save Button */}
      <button
        disabled={!editable || saving}
        onClick={save}
        className="w-full px-4 py-2.5 disabled:opacity-50 text-white rounded-xl text-xs flex items-center justify-center gap-2 font-bold transition shadow-md cursor-pointer"
        style={{
          background: "var(--brand-gradient)",
        }}
      >
        <Save className="w-4 h-4" />{" "}
        {saving ? "…" : lbl("حفظ وتثبيت إعدادات المظهر والأنماط", "Save & Sync Appearance Settings")}
      </button>

      {/* ═══ MODAL: ADD / EDIT CUSTOM MENU ═══ */}
      {menuModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div
            className="w-full max-w-lg rounded-2xl p-5 border shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
            }}
          >
            <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: "var(--border-default)" }}>
              <div className="flex items-center gap-2">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center"
                  style={{ backgroundColor: "rgba(37, 99, 235, 0.1)", color: "var(--brand-primary)" }}
                >
                  <Layers className="w-4 h-4" />
                </div>
                <h4 className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>
                  {editingMenu
                    ? lbl("تعديل القائمة المنسدلة والأقسام", "Edit Dropdown Menu & Modules")
                    : lbl("إضافة قائمة منسدلة جديدة", "Add New Dropdown Menu")}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setMenuModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700/60"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold mb-1" style={{ color: "var(--text-primary)" }}>
                    {lbl("اسم القائمة بالعربية *", "Menu Name (Arabic) *")}
                  </label>
                  <input
                    type="text"
                    value={menuDraft.label_ar}
                    onChange={(e) => setMenuDraft({ ...menuDraft, label_ar: e.target.value })}
                    placeholder={lbl("مثال: المبيعات والإدارة", "e.g. المبيعات والإدارة")}
                    dir="rtl"
                    className="w-full px-3 py-2 rounded-xl border text-sm font-medium"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1" style={{ color: "var(--text-primary)" }}>
                    {lbl("اسم القائمة بالإنجليزية *", "Menu Name (English) *")}
                  </label>
                  <input
                    type="text"
                    value={menuDraft.label_en}
                    onChange={(e) => setMenuDraft({ ...menuDraft, label_en: e.target.value })}
                    placeholder="e.g. Sales & Executive"
                    dir="ltr"
                    className="w-full px-3 py-2 rounded-xl border text-sm font-medium"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: "var(--text-primary)" }}>
                  {lbl("اختر أيقونة القائمة", "Pick Menu Icon")}
                </label>
                <div
                  className="grid grid-cols-5 sm:grid-cols-9 gap-1.5 p-2 rounded-xl border max-h-32 overflow-y-auto"
                  style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                >
                  {CUSTOM_MENU_ICON_OPTIONS.map((item) => {
                    const IconComp = getMenuIconComponent(item.id);
                    const isSelected = menuDraft.icon === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setMenuDraft({ ...menuDraft, icon: item.id })}
                        className={`p-2 rounded-lg flex flex-col items-center justify-center transition border ${
                          isSelected
                            ? "ring-2 ring-blue-500 shadow-sm"
                            : "hover:bg-slate-100 dark:hover:bg-slate-700/40"
                        }`}
                        style={{
                          backgroundColor: isSelected ? "var(--bg-card)" : "transparent",
                          borderColor: isSelected ? "var(--brand-primary)" : "transparent",
                          color: isSelected ? "var(--brand-primary)" : "var(--text-muted)",
                        }}
                        title={item.label}
                      >
                        <IconComp className="w-4.5 h-4.5" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: "var(--text-primary)" }}>
                  {lbl(
                    `الأقسام المندرجة داخل هذه القائمة (${(menuDraft.assignedTabs || []).length})`,
                    `Modules Inside This Dropdown Menu (${(menuDraft.assignedTabs || []).length})`
                  )}
                </label>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2 rounded-xl border max-h-48 overflow-y-auto"
                  style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                >
                  {ALL_TABS_CONFIG.map((tb) => {
                    const TbIcon = tb.icon;
                    const assignedList = Array.isArray(menuDraft.assignedTabs) ? menuDraft.assignedTabs : [];
                    const isChecked = assignedList.includes(tb.id);
                    return (
                      <label
                        key={tb.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer transition text-xs"
                        style={{
                          backgroundColor: isChecked ? "rgba(37, 99, 235, 0.1)" : "var(--bg-card)",
                          borderColor: isChecked ? "var(--brand-primary)" : "var(--border-default)",
                          color: "var(--text-primary)",
                        }}
                      >
                        <span className="flex items-center gap-1.5 min-w-0 font-semibold">
                          <TbIcon className="w-3.5 h-3.5 shrink-0" style={{ color: isChecked ? "var(--brand-primary)" : "var(--text-muted)" }} />
                          <span className="truncate">{lbl(tb.label_ar, tb.label_en)}</span>
                        </span>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const nextAssigned = e.target.checked
                              ? [...assignedList, tb.id]
                              : assignedList.filter((x) => x !== tb.id);
                            setMenuDraft({ ...menuDraft, assignedTabs: nextAssigned });
                          }}
                          className="w-3.5 h-3.5 rounded accent-blue-600 cursor-pointer shrink-0"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: "var(--text-primary)" }}>
                  {lbl("القسم الافتراضي عند الضغط على القائمة", "Default Tab on Menu Click")}
                </label>
                <select
                  value={menuDraft.defaultTab || ""}
                  onChange={(e) => setMenuDraft({ ...menuDraft, defaultTab: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border text-xs font-bold"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="">
                    {lbl("تلقائي (يفتح الجدول تلقائياً لقوائم OCC)", "Auto (Opens Schedule for OCC menus)")}
                  </option>
                  <option value="none">
                    {lbl("فتح القائمة المنسدلة فقط بدون انتقال", "Open Dropdown Only")}
                  </option>
                  {ALL_TABS_CONFIG.map((tb) => (
                    <option key={tb.id} value={tb.id}>
                      {lbl(tb.label_ar, tb.label_en)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t" style={{ borderColor: "var(--border-default)" }}>
              <button
                type="button"
                onClick={() => setMenuModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold border transition"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                {lbl("إلغاء", "Cancel")}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!menuDraft.label_ar.trim() && !menuDraft.label_en.trim()) {
                    showToast(lbl("يرجى كتابة اسم القائمة", "Please enter a menu name"));
                    return;
                  }
                  handleSaveMenu({
                    label_ar: menuDraft.label_ar.trim() || menuDraft.label_en.trim(),
                    label_en: menuDraft.label_en.trim() || menuDraft.label_ar.trim(),
                    icon: menuDraft.icon || "Layers",
                    defaultTab: menuDraft.defaultTab || "",
                    assignedTabs: Array.isArray(menuDraft.assignedTabs) ? menuDraft.assignedTabs : [],
                  });
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white transition shadow-sm cursor-pointer"
                style={{ background: "var(--brand-gradient)" }}
              >
                {lbl("حفظ وتطبيق", "Save Menu")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
 * SPECIAL DOCUMENTS TAB (المستندات الخاصة — النماذج والتصاريح)
 * ═══════════════════════════════════════════════════════════ */
function SpecialDocumentsTab({
  flights = [],
  fleet = [],
  camoList = [],
  crew = [],
  settings = {},
  user,
  langMode,
  setSyncStatus,
}) {
  const lbl = useCallback((ar, en) => biText(langMode, ar, en), [langMode]);
  const [subTab, setSubTab] = useState("forms");
  const [spareReg, setSpareReg] = useState("");
  const [spareType, setSpareType] = useState("");
  const [customSpares, setCustomSpares] = useState(() => getCustomSpareAircraftList());
  const [opForms, setOpForms] = useState(() => listOperationalFormsSync());

  useEffect(() => {
    const syncSpares = () => setCustomSpares(getCustomSpareAircraftList());
    const syncForms = () => setOpForms(listOperationalFormsSync());
    window.addEventListener("aeroops:spare-acft-updated", syncSpares);
    window.addEventListener("aeroops:forms-updated", syncForms);
    return () => {
      window.removeEventListener("aeroops:spare-acft-updated", syncSpares);
      window.removeEventListener("aeroops:forms-updated", syncForms);
    };
  }, []);

  const spareCatalog = useMemo(
    () => getSpareAircraftCatalog(fleet, settings),
    [fleet, settings, customSpares]
  );

  const jlForm = opForms.find((f) => String(f?.id) === JOURNEY_LOG_FORM_ID);
  const rqstForm = opForms.find((f) => String(f?.id) === PERMIT_RQST_FORM_ID);

  const tabs = [
    { id: "forms", labelAr: "النماذج التشغيلية (Forms)", labelEn: "Operational Forms" },
    { id: "popup-control", labelAr: "التحكم بالقائمة المنبثقة", labelEn: "Popup Menu Controls" },
    { id: "constants", labelAr: "الطائرات البديلة والنشر السريع", labelEn: "Spare Aircraft & Quick Publish" },
  ];

  const handleAddSpare = () => {
    if (!spareReg.trim()) return showToast("⚠️ أدخل تسجيل الطائرة البديلة", "warning");
    setCustomSpares(addCustomSpareAircraft(spareReg, spareType));
    setSpareReg("");
    setSpareType("");
    showToast("✅ تم حفظ الطائرة البديلة في القائمة", "success");
  };

  return (
    <div className="space-y-4">
      <div
        className="rounded-xl p-3 border flex flex-wrap items-center justify-between gap-2.5"
        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
      >
        <div>
          <h2 className="text-sm sm:text-base font-bold" style={{ color: "var(--text-primary)" }}>
            {lbl("المستندات الخاصة — النماذج التشغيلية", "Special Documents — Operational Forms")}
          </h2>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            {lbl(
              "إضافة وتعديل النماذج التشغيلية وتخصيص الحقول وربطها بالدول وتنسيقات التاريخ؛ وتظهر المصرح بنشرها تلقائياً في القائمة المنسدلة للرحلة.",
              "Create & configure Operational Forms, map system fields, set route countries, and publish to the flight dropdown menu."
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-1 p-1 rounded-xl" style={{ backgroundColor: "var(--bg-app)" }}>
          {tabs.map((tb) => {
            const active = subTab === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => setSubTab(tb.id)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0"
                style={
                  active
                    ? { background: "var(--brand-gradient)", color: "#ffffff" }
                    : { color: "var(--text-muted)" }
                }
              >
                {lbl(tb.labelAr, tb.labelEn)}
              </button>
            );
          })}
        </div>
      </div>

      {subTab === "forms" && (
        <FormsModule
          flights={flights}
          fleet={fleet}
          camoList={camoList}
          crew={crew}
          settings={settings}
          user={user}
          setSyncStatus={setSyncStatus}
          embedded
          filterDocType="form"
          defaultDocType="form"
        />
      )}

      {subTab === "popup-control" && (
        <div
          className="rounded-xl p-4 border"
          style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
        >
          <PopupMenuCustomizerPanel embedded />
        </div>
      )}

      {subTab === "constants" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Built-in Quick Publish Toggles */}
          <div
            className="rounded-xl p-4 border space-y-3"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
          >
            <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl("تفعيل المستندات المعتمدة في القائمة المنسدلة للجدول", "Built-in Schedule Context Menu Toggles")}
            </h3>
            <label
              className="flex items-center justify-between gap-2 p-2.5 rounded-lg border text-xs cursor-pointer"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div>
                <div className="font-bold" style={{ color: "var(--text-primary)" }}>
                  سجل الرحلة الرسمي (Journey Log LWA/FO/F03)
                </div>
                <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  فئة: نموذج تشغيلي (Form)
                </div>
              </div>
              <input
                type="checkbox"
                checked={jlForm ? jlForm.showInContextMenu !== false : true}
                onChange={async (e) => {
                  await setJourneyLogFormEnabledInSettings(e.target.checked);
                  setOpForms(listOperationalFormsSync());
                }}
                className="w-4 h-4 accent-emerald-600"
              />
            </label>

            <label
              className="flex items-center justify-between gap-2 p-2.5 rounded-lg border text-xs cursor-pointer"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div>
                <div className="font-bold" style={{ color: "var(--text-primary)" }}>
                  طلب تصريح الطيران و PPR (Flight Permit & PPR Request)
                </div>
                <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  فئة: نموذج تشغيلي (Form — يدعم اختيار الهبوط/العبور، الدولة، والطائرة البديلة)
                </div>
              </div>
              <input
                type="checkbox"
                checked={rqstForm ? rqstForm.showInContextMenu !== false : true}
                onChange={async (e) => {
                  await setPermitRqstFormEnabledInSettings(e.target.checked);
                  setOpForms(listOperationalFormsSync());
                }}
                className="w-4 h-4 accent-emerald-600"
              />
            </label>
          </div>

          {/* Spare Aircraft Catalog Manager */}
          <div
            className="rounded-xl p-4 border space-y-3"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
          >
            <div>
              <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                {lbl("قائمة الطائرات البديلة الثابتة لنماذج التصاريح", "Spare Aircraft Catalog for Permit Forms")}
              </h3>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "تُدمج مع طائرات الأسطول تلقائياً للاختيار منها في حقل الطائرة البديلة (Spare Aircraft) أثناء تعبئة التصاريح.",
                  "Combined with fleet aircraft for direct selection in Permit forms."
                )}
              </p>
            </div>

            <div className="flex gap-2">
              <Input
                value={spareReg}
                onChange={(e) => setSpareReg(e.target.value.toUpperCase())}
                placeholder="التسجيل (مثال: 5A-TWO)"
                className="font-mono text-xs flex-1"
              />
              <Input
                value={spareType}
                onChange={(e) => setSpareType(e.target.value.toUpperCase())}
                placeholder="الطراز (مثال: CRJ9)"
                className="font-mono text-xs w-32"
              />
              <button
                type="button"
                onClick={handleAddSpare}
                className="px-3.5 py-2 rounded-lg text-white text-xs font-bold whitespace-nowrap shrink-0"
                style={{ background: "var(--brand-gradient)" }}
              >
                + إضافة
              </button>
            </div>

            <div className="max-h-52 overflow-y-auto space-y-1.5">
              {spareCatalog.map((ac) => (
                <div
                  key={ac.reg}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border text-xs"
                  style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                >
                  <div className="flex items-center gap-2 font-mono">
                    <span className="font-bold" style={{ color: "var(--text-primary)" }}>
                      {ac.reg}
                    </span>
                    {ac.type && (
                      <span style={{ color: "var(--text-muted)" }}>({ac.type})</span>
                    )}
                    <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                      · {ac.source === "fleet" ? "الأسطول" : "مضافة يدوياً"}
                    </span>
                  </div>
                  {ac.source === "custom" && (
                    <button
                      type="button"
                      onClick={() => setCustomSpares(removeCustomSpareAircraft(ac.reg))}
                      className="p-1 rounded text-rose-500 hover:bg-rose-500/15"
                      title="حذف"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SettingsModule;

