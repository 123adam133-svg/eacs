/* ═══════════════════════════════════════════════════════════
 * DATA MANAGEMENT TAB — Export (All / By Section) + Primary Admin Wipe
 * Supports JSON (full lossless backup) & CSV (Excel UTF-8 BOM)
 * Double-confirmed wipe strictly restricted to the Primary Main Admin
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo, useCallback, useEffect } from "react";
import {
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  CheckSquare,
  Square,
  RefreshCw,
  Trash2,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Lock,
  Loader2,
  CheckCircle2,
  X,
  BookOpen,
  Eye,
  FileDown,
} from "lucide-react";
import { collection, getDocs, deleteDoc, doc, limit, query } from "firebase/firestore";
import {
  apiRead,
  apiCall,
  appConfigAPI,
  auditAPI,
  readSheetCache,
  invalidateClientSheetCache,
} from "../api";
import { can as checkPerm, getAllPermissionKeys } from "../config/permissions";
import { showToast } from "../utils/dialog";
import { normalizeLangMode, biText } from "../utils/langMode";
import { db, auth } from "../contexts/FirebaseProvider";
import { handleFirestoreError, OperationType } from "../utils/firebaseUtils";
import {
  generateSystemGuidePdf,
  SYSTEM_GUIDE_VERSION,
  SYSTEM_GUIDE_UPDATED_AT,
} from "../utils/systemGuidePdf";
import {
  generateRiskAssessmentPdf,
  exportRiskAssessmentCsv,
} from "../utils/riskAssessmentPdf";
import { GoogleStoragePanel } from "./GoogleStoragePanel";

export const BOOTSTRAPPED_ADMIN_EMAIL = "123adam133@gmail.com";

export function isPrimaryMainAdmin(user) {
  if (!user) return false;
  const email = String(user.email || "").trim().toLowerCase();
  const username = String(user.username || "").trim().toLowerCase();
  const id = String(user.id || "").trim();
  const role = String(user.role || "").trim();
  const isSuper =
    role === "superAdmin" ||
    (Array.isArray(user.perms) && user.perms.includes("*"));
  if (!isSuper) return false;
  return (
    email === BOOTSTRAPPED_ADMIN_EMAIL ||
    id === "admin-bootstrapped" ||
    id === "admin-root" ||
    username === "admin"
  );
}

const DATA_GROUPS = [
  {
    id: "operations",
    label_ar: "العمليات والرحلات",
    label_en: "Operations & Flights",
    items: [
      { id: "Flights", label_ar: "الرحلات (Flights)", label_en: "Flights", sheet: "Flights", cacheKey: "Flights", wipeable: true },
      { id: "FlightPermits", label_ar: "تصاريح الرحلات", label_en: "Flight Permits", sheet: "FlightPermits", cacheKey: "FlightPermits", wipeable: true },
      { id: "PermitTemplates", label_ar: "قوالب التصاريح", label_en: "Permit Templates", sheet: "PermitTemplates", cacheKey: "PermitTemplates", wipeable: true },
      { id: "HandlingCompanies", label_ar: "قاعدة بيانات شركات الهاندلينج", label_en: "Handling Companies Database", appConfigKey: "airportHandlingCompanies_v1", cacheKey: "HandlingCompanies", wipeable: true, isVirtual: true },
      { id: "GroundServicesLog", label_ar: "سجل الخدمات الأرضية", label_en: "Ground Services Log", appConfigKey: "ground_services_records_v1", cacheKey: "GroundServicesLog", wipeable: true, isVirtual: true },
      { id: "LeasedFlights", label_ar: "الرحلات المؤجرة", label_en: "Leased Flights", appConfigKey: "leased_flights_data_v1", cacheKey: "LeasedFlights", wipeable: true, isVirtual: true },
      { id: "LoadsheetRecords", label_ar: "سجلات اللودشيت", label_en: "Loadsheet Records", appConfigKey: "loadsheet_records_v1", cacheKey: "LoadsheetRecords", wipeable: true, isVirtual: true },
      { id: "LoadsheetConfigs", label_ar: "إعدادات اللودشيت", label_en: "Loadsheet Configs", appConfigKey: "loadsheet_configs_v1", cacheKey: "LoadsheetConfigs", wipeable: true, isVirtual: true },
    ],
  },
  {
    id: "fleet",
    label_ar: "الأسطول والصيانة (CAMO / MEL)",
    label_en: "Fleet, CAMO & MEL",
    items: [
      { id: "Fleet", label_ar: "الطائرات والأسطول", label_en: "Fleet Registry", sheet: "Fleet", cacheKey: "Fleet", wipeable: true },
      { id: "CAMO", label_ar: "الصيانة المستمرة CAMO", label_en: "CAMO Maintenance", sheet: "CAMO", cacheKey: "CAMO", wipeable: true },
      { id: "MEL", label_ar: "قائمة MEL", label_en: "MEL Deferrals", sheet: "MEL", cacheKey: "MEL", wipeable: true },
    ],
  },
  {
    id: "crew",
    label_ar: "الطواقم والتخطيط",
    label_en: "Crew & Workforce Planning",
    items: [
      { id: "Crew", label_ar: "ملفات الطواقم", label_en: "Crew Profiles", sheet: "Crew", cacheKey: "Crew", wipeable: true },
      { id: "Roster", label_ar: "جدول المناوبات (Roster)", label_en: "Roster", sheet: "Roster", cacheKey: "Roster", wipeable: true },
      { id: "RosterGroups", label_ar: "مجموعات المناوبة", label_en: "Roster Groups", sheet: "RosterGroups", cacheKey: "RosterGroups", wipeable: true },
      { id: "Standby", label_ar: "الاحتياط (Standby)", label_en: "Standby", sheet: "Standby", cacheKey: "Standby", wipeable: true },
      { id: "Leave", label_ar: "الإجازات (Leave)", label_en: "Leave Requests", sheet: "Leave", cacheKey: "Leave", wipeable: true },
      { id: "Training", label_ar: "التدريب (Training)", label_en: "Training Records", sheet: "Training", cacheKey: "Training", wipeable: true },
    ],
  },
  {
    id: "catering",
    label_ar: "التموين والمخزن الجاف",
    label_en: "Catering & Dry Store",
    items: [
      { id: "CateringItems", label_ar: "أصناف التموين", label_en: "Catering Items", sheet: "CateringItems", cacheKey: "CateringItems", wipeable: true },
      { id: "CateringTemplates", label_ar: "قوالب التموين", label_en: "Catering Templates", sheet: "CateringTemplates", cacheKey: "CateringTemplates", wipeable: true },
      { id: "CateringOrders", label_ar: "طلبات التموين", label_en: "Catering Orders", sheet: "CateringOrders", cacheKey: "CateringOrders", wipeable: true },
      { id: "DryStoreItems", label_ar: "مخزون Dry Store", label_en: "Dry Store Items", sheet: "DryStoreItems", cacheKey: "DryStoreItems", wipeable: true },
      { id: "DryStoreLedger", label_ar: "دفتر حركة المخزن", label_en: "Dry Store Ledger", sheet: "DryStoreLedger", cacheKey: "DryStoreLedger", wipeable: true },
    ],
  },
  {
    id: "docs",
    label_ar: "الوثائق والأدلة والنماذج",
    label_en: "Documents, Manuals & Forms",
    items: [
      { id: "Documents", label_ar: "الوثائق المركزية", label_en: "Central Documents", sheet: "Documents", cacheKey: "Documents", wipeable: true },
      { id: "DocumentDepartments", label_ar: "أقسام الوثائق", label_en: "Document Departments", sheet: "DocumentDepartments", cacheKey: "DocumentDepartments", wipeable: true },
      { id: "OperationalForms", label_ar: "النماذج التشغيلية", label_en: "Operational Forms", sheet: "OperationalForms", cacheKey: "OperationalForms", wipeable: true },
      { id: "Manuals", label_ar: "الأدلة والكتيبات", label_en: "Manuals", sheet: "Manuals", cacheKey: "Manuals", wipeable: true },
      { id: "ManualsAuditLog", label_ar: "سجل تدقيق الأدلة", label_en: "Manuals Audit Log", sheet: "ManualsAuditLog", cacheKey: "ManualsAuditLog", wipeable: true },
    ],
  },
  {
    id: "management",
    label_ar: "الجودة والمبيعات والإدارة",
    label_en: "Quality, Sales & Management",
    items: [
      { id: "QualityAudits", label_ar: "تدقيقات الجودة", label_en: "Quality Audits", sheet: "QualityAudits", cacheKey: "QualityAudits", wipeable: true },
      { id: "ComplianceCMS", label_ar: "نظام الجودة والامتثال (QMS/CMS)", label_en: "QMS/CMS Compliance", appConfigKey: "AeroOpsComplianceCMS", cacheKey: "ComplianceCMS", wipeable: true, isVirtual: true },
      { id: "IncidentReports", label_ar: "البلاغات والتبليغات", label_en: "Incident Reports", appConfigKey: "AeroOpsIncidentReports", cacheKey: "IncidentReports", wipeable: true, isVirtual: true },
      { id: "SystemMessages", label_ar: "الرسائل الداخلية", label_en: "Internal Messages", appConfigKey: "AeroOpsSystemMessages", cacheKey: "SystemMessages", wipeable: true, isVirtual: true },
      { id: "MessageGroups", label_ar: "مجموعات الرسائل المخصصة", label_en: "Custom Message Groups", appConfigKey: "AeroOpsMessageGroups", cacheKey: "MessageGroups", wipeable: true, isVirtual: true },
      { id: "SalesData", label_ar: "بيانات المبيعات والرحلات العارضة", label_en: "Sales & Charter Data", appConfigKey: "aeroops_sales_data_v1", cacheKey: "SalesData", wipeable: true, isVirtual: true },
      { id: "TopManagementData", label_ar: "بيانات الإدارة العليا", label_en: "Top Management Data", appConfigKey: "aeroops_top_management_v1", cacheKey: "TopManagementData", wipeable: true, isVirtual: true },
      { id: "NamedDashboards", label_ar: "اللوحات المسماة", label_en: "Named Dashboards", sheet: "NamedDashboards", cacheKey: "NamedDashboards", wipeable: true },
      { id: "DashboardLayouts", label_ar: "تخطيطات لوحة التحكم", label_en: "Dashboard Layouts", sheet: "DashboardLayouts", cacheKey: "DashboardLayouts", wipeable: true },
    ],
  },
  {
    id: "system",
    label_ar: "النظام والمستخدمون والأمان",
    label_en: "System, Accounts & Security",
    items: [
      { id: "Settings", label_ar: "إعدادات الشركة والنظام", label_en: "System Settings", sheet: "Settings", cacheKey: "Settings", wipeable: true, isSettings: true },
      { id: "Users", label_ar: "حسابات المستخدمين", label_en: "Users", sheet: "Users", cacheKey: "Users", wipeable: true, isUsers: true },
      { id: "Roles", label_ar: "الأدوار والصلاحيات", label_en: "Roles & Permissions", sheet: "Roles", cacheKey: "Roles", wipeable: true, isRoles: true },
      { id: "AppConfig", label_ar: "الإعدادات السحابية (AppConfig)", label_en: "AppConfig Keys", sheet: "AppConfig", cacheKey: "AppConfig", wipeable: true, isSettings: true },
      { id: "Notifications", label_ar: "الإشعارات", label_en: "Notifications", sheet: "Notifications", cacheKey: "Notifications", wipeable: true },
      { id: "DismissedAlerts", label_ar: "التنبيهات المخفية", label_en: "Dismissed Alerts", sheet: "DismissedAlerts", cacheKey: "DismissedAlerts", wipeable: true },
      { id: "AuditLog", label_ar: "سجل التدقيق والنشاطات", label_en: "Audit Log", sheet: "AuditLog", cacheKey: "AuditLog", wipeable: true },
      { id: "LoginHistory", label_ar: "سجل تسجيلات الدخول", label_en: "Login History", sheet: "LoginHistory", cacheKey: "LoginHistory", wipeable: true },
    ],
  },
];

const ALL_ITEMS = DATA_GROUPS.flatMap((g) => g.items);

function getCountFromValue(val) {
  if (!val) return 0;
  if (Array.isArray(val)) return val.length;
  if (typeof val === "object") {
    return Object.keys(val).length;
  }
  return 1;
}

function normalizeToRows(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === "object") {
    if (Array.isArray(val.trips)) return val.trips;
    if (Array.isArray(val.directives)) return val.directives;
    return Object.entries(val).map(([key, v]) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? { _key: key, ...v }
        : { _key: key, value: typeof v === "object" ? JSON.stringify(v) : v }
    );
  }
  return [{ value: val }];
}

function csvEscape(v) {
  if (v === null || v === undefined) return "";
  const str = typeof v === "object" ? JSON.stringify(v) : String(v);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function rowsToCsv(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return "";
  const keysSet = new Set();
  rows.forEach((r) => {
    if (r && typeof r === "object") {
      Object.keys(r).forEach((k) => keysSet.add(k));
    }
  });
  const headers = Array.from(keysSet);
  const lines = [headers.map(csvEscape).join(",")];
  rows.forEach((r) => {
    lines.push(headers.map((h) => csvEscape(r?.[h])).join(","));
  });
  return "\uFEFF" + lines.join("\r\n");
}

function triggerDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (a.parentNode) a.parentNode.removeChild(a);
    URL.revokeObjectURL(url);
  }, 150);
}

function isProtectedUserRow(row, currentUser) {
  if (!row || typeof row !== "object") return false;
  const email = String(row.email || "").trim().toLowerCase();
  const username = String(row.username || "").trim().toLowerCase();
  const id = String(row.id || "").trim();
  const curId = String(currentUser?.id || "").trim();
  const curEmail = String(currentUser?.email || "").trim().toLowerCase();
  const curUsername = String(currentUser?.username || "").trim().toLowerCase();
  return (
    email === BOOTSTRAPPED_ADMIN_EMAIL ||
    id === "admin-root" ||
    id === "admin-bootstrapped" ||
    username === "admin" ||
    (curId && id === curId) ||
    (curEmail && email === curEmail) ||
    (curUsername && username === curUsername)
  );
}

function isProtectedRoleRow(row) {
  if (!row || typeof row !== "object") return false;
  const name = String(row.name || "").trim().toLowerCase();
  const id = String(row.id || "").trim().toLowerCase();
  return name === "superadmin" || id === "superadmin";
}

export function DataManagementTab({
  user,
  settings = {},
  lang = "ar",
  setSyncStatus,
}) {
  const langMode = normalizeLangMode(lang);
  const effectiveLang = langMode === "en" ? "en" : "ar";
  const lbl = useCallback((ar, en) => biText(langMode, ar, en), [langMode]);

  const primaryAdmin = useMemo(() => isPrimaryMainAdmin(user), [user]);
  const canExport = useMemo(
    () =>
      primaryAdmin ||
      checkPerm(user, "security.data_export") ||
      checkPerm(user, "security.audit_log") ||
      checkPerm(user, "settings.edit"),
    [primaryAdmin, user]
  );

  // Export state
  const [exportMode, setExportMode] = useState("all"); // "all" | "selected"
  const [exportFormat, setExportFormat] = useState("json"); // "json" | "csv"
  const [selectedIds, setSelectedIds] = useState(() =>
    ALL_ITEMS.map((i) => i.id)
  );
  const [counts, setCounts] = useState({});
  const [refreshingCounts, setRefreshingCounts] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState({ current: 0, total: 0, label: "" });
  const [lastExportResult, setLastExportResult] = useState(null);

  // Wipe state (Primary Admin ONLY)
  const [keepPrimaryAdminAndRoles, setKeepPrimaryAdminAndRoles] = useState(true);
  const [keepSettingsAndBranding, setKeepSettingsAndBranding] = useState(true);
  const [wipeStep, setWipeStep] = useState(0); // 0 = closed, 1 = confirm 1, 2 = confirm 2
  const [confirmCheck1, setConfirmCheck1] = useState(false);
  const [confirmPhrase, setConfirmPhrase] = useState("");
  const [wiping, setWiping] = useState(false);
  const [wipeProgress, setWipeProgress] = useState({ current: 0, total: 0, label: "" });
  const [wipeSummary, setWipeSummary] = useState(null);
  const [guideBusy, setGuideBusy] = useState(false);

  const loadCachedCounts = useCallback(() => {
    const next = {};
    ALL_ITEMS.forEach((item) => {
      const cached = readSheetCache(item.cacheKey, null);
      if (cached !== null && cached !== undefined) {
        next[item.id] = getCountFromValue(cached);
      }
    });
    setCounts(next);
  }, []);

  useEffect(() => {
    loadCachedCounts();
  }, [loadCachedCounts]);

  const fetchSectionData = useCallback(async (item) => {
    if (item.appConfigKey) {
      try {
        const val = await appConfigAPI.get(item.appConfigKey, { force: true });
        if (val !== null && val !== undefined) return val;
      } catch {}
      return readSheetCache(item.cacheKey, null);
    }
    try {
      const rows = await apiRead(item.sheet, { force: true });
      return Array.isArray(rows) ? rows : [];
    } catch {
      return readSheetCache(item.cacheKey, []);
    }
  }, []);

  const refreshLiveCounts = useCallback(async () => {
    setRefreshingCounts(true);
    try {
      const next = { ...counts };
      const sheetsToRead = ALL_ITEMS.filter((i) => !i.isVirtual);
      for (let i = 0; i < sheetsToRead.length; i += 4) {
        const chunk = sheetsToRead.slice(i, i + 4);
        await Promise.allSettled(
          chunk.map(async (item) => {
            try {
              const rows = await apiRead(item.sheet, { force: true });
              next[item.id] = Array.isArray(rows) ? rows.length : 0;
            } catch {}
          })
        );
      }
      setCounts(next);
      showToast(
        lbl("تم تحديث أعداد السجلات من السحابة", "Live record counts refreshed"),
        "success"
      );
    } finally {
      setRefreshingCounts(false);
    }
  }, [counts, lbl]);

  const toggleItem = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleGroup = (group) => {
    const ids = group.items.map((i) => i.id);
    const allSelected = ids.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const targetExportItems = useMemo(() => {
    if (exportMode === "all") return ALL_ITEMS;
    return ALL_ITEMS.filter((item) => selectedIds.includes(item.id));
  }, [exportMode, selectedIds]);

  const handleExport = useCallback(async (overrideItems = null, overrideFormat = null) => {
    if (!canExport) {
      showToast(lbl("ليست لديك صلاحية التصدير", "You do not have export permission"), "error");
      return;
    }
    const items = overrideItems || targetExportItems;
    const format = overrideFormat || exportFormat;
    if (!items.length) {
      showToast(
        lbl("يرجى اختيار قسم واحد على الأقل", "Please select at least one section"),
        "warning"
      );
      return;
    }

    setExporting(true);
    setLastExportResult(null);
    setExportProgress({ current: 0, total: items.length, label: "" });

    const operatorCode = String(settings?.operatorCode || "AeroOps").toUpperCase();
    const dateStamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");

    try {
      const collected = {};
      const countsMap = {};
      const errors = [];

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        setExportProgress({
          current: i + 1,
          total: items.length,
          label: lbl(item.label_ar, item.label_en),
        });
        try {
          const data = await fetchSectionData(item);
          collected[item.id] = data ?? [];
          countsMap[item.id] = getCountFromValue(data);
        } catch (err) {
          errors.push({ id: item.id, error: String(err?.message || err) });
          collected[item.id] = [];
          countsMap[item.id] = 0;
        }
      }

      setCounts((prev) => ({ ...prev, ...countsMap }));

      if (format === "json") {
        const payload = {
          app: "AeroOps Flight Operations",
          schemaVersion: SYSTEM_GUIDE_VERSION,
          exportedAt: new Date().toISOString(),
          exportedBy: user?.fullName || user?.username || user?.email || "Admin",
          operatorCode,
          companyName: settings?.companyName || settings?.companyNameAr || "",
          exportScope: overrideItems ? "backup_before_wipe" : exportMode,
          sectionCounts: countsMap,
          sections: collected,
        };
        const fileName =
          items.length === 1
            ? `${operatorCode}_${items[0].id}_${dateStamp}.json`
            : `${operatorCode}_System_Backup_${dateStamp}.json`;
        triggerDownload(
          JSON.stringify(payload, null, 2),
          fileName,
          "application/json;charset=utf-8"
        );
        setLastExportResult({
          format: "json",
          sectionsCount: items.length,
          totalRecords: Object.values(countsMap).reduce((a, b) => a + b, 0),
          fileName,
          errors,
        });
      } else {
        let exportedFiles = 0;
        for (const item of items) {
          const rows = normalizeToRows(collected[item.id]);
          if (rows.length === 0 && items.length > 1) continue;
          const csv = rowsToCsv(rows);
          const fileName = `${operatorCode}_${item.id}_${dateStamp}.csv`;
          triggerDownload(csv || "\uFEFF", fileName, "text/csv;charset=utf-8");
          exportedFiles++;
          if (items.length > 1) {
            await new Promise((r) => setTimeout(r, 180));
          }
        }
        setLastExportResult({
          format: "csv",
          sectionsCount: exportedFiles,
          totalRecords: Object.values(countsMap).reduce((a, b) => a + b, 0),
          fileName: `${exportedFiles} CSV`,
          errors,
        });
      }

      try {
        auditAPI.create({
          action: "EXPORT_DATA",
          module: "Settings/DataManagement",
          user: user?.username || user?.email || "admin",
          details: {
            format,
            mode: exportMode,
            sections: items.map((x) => x.id),
            counts: countsMap,
          },
        }).catch(() => {});
      } catch {}

      showToast(
        lbl("تم تصدير البيانات بنجاح", "System data exported successfully"),
        "success"
      );
    } catch (err) {
      showToast(
        lbl("تعذر إتمام التصدير: ", "Export failed: ") + (err?.message || ""),
        "error"
      );
    } finally {
      setExporting(false);
    }
  }, [canExport, targetExportItems, exportFormat, settings, user, exportMode, fetchSectionData, lbl]);

  const handleDownloadSingleCsv = useCallback(
    async (item) => {
      await handleExport([item], "csv");
    },
    [handleExport]
  );

  const wipeTargets = useMemo(() => {
    return ALL_ITEMS.filter((item) => {
      if (item.isVirtual) return false; // covered by AppConfig wipe or selective skip
      if (keepSettingsAndBranding && item.isSettings) return false;
      return item.wipeable;
    });
  }, [keepSettingsAndBranding]);

  const isPhraseValid = useMemo(() => {
    const cleaned = confirmPhrase.trim().toUpperCase();
    return cleaned === "DELETE ALL" || confirmPhrase.trim() === "مسح الكل";
  }, [confirmPhrase]);

  const openWipeStep1 = () => {
    if (!primaryAdmin) return;
    setConfirmCheck1(false);
    setConfirmPhrase("");
    setWipeSummary(null);
    setWipeStep(1);
  };

  const executeWipeAll = useCallback(async () => {
    if (!primaryAdmin || !isPhraseValid) return;
    setWiping(true);
    setSyncStatus?.("syncing");
    const total = wipeTargets.length;
    setWipeProgress({ current: 0, total, label: "" });

    const clearedSheets = [];
    const failedSheets = [];
    let preservedUsersCount = 0;
    let preservedRolesCount = 0;

    try {
      for (let i = 0; i < wipeTargets.length; i++) {
        const item = wipeTargets[i];
        setWipeProgress({
          current: i + 1,
          total,
          label: lbl(item.label_ar, item.label_en),
        });

        try {
          if (item.isUsers && keepPrimaryAdminAndRoles) {
            const rows = await apiRead("Users", { force: true }).catch(() => []);
            for (const row of rows) {
              if (isProtectedUserRow(row, user)) {
                preservedUsersCount++;
                continue;
              }
              if (row.id) {
                await apiCall("delete", "Users", {}, row.id).catch(() => {});
              }
            }
            clearedSheets.push("Users (preserved primary admin)");
          } else if (item.isRoles && keepPrimaryAdminAndRoles) {
            const rows = await apiRead("Roles", { force: true }).catch(() => []);
            for (const row of rows) {
              if (isProtectedRoleRow(row)) {
                preservedRolesCount++;
                continue;
              }
              if (row.id) {
                await apiCall("delete", "Roles", {}, row.id).catch(() => {});
              }
            }
            clearedSheets.push("Roles (preserved superAdmin)");
          } else {
            // Try fast clearAll first, fall back to row-by-row deletion
            let cleared = false;
            try {
              await apiCall("clearAll", item.sheet, {});
              cleared = true;
            } catch {
              const rows = await apiRead(item.sheet, { force: true }).catch(() => []);
              for (const row of rows) {
                if (row?.id) {
                  await apiCall("delete", item.sheet, {}, row.id).catch(() => {});
                }
              }
              cleared = true;
            }
            if (cleared) clearedSheets.push(item.sheet);
          }
        } catch (err) {
          failedSheets.push({ sheet: item.sheet, error: String(err?.message || err) });
        }
      }

      // Optional Firestore cleanup (strictly for verified bootstrapped admin; never touches admins/roles)
      try {
        const fbUser = auth?.currentUser;
        if (
          fbUser &&
          fbUser.emailVerified &&
          String(fbUser.email || "").toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL
        ) {
          for (const colName of ["notifications", "permits"]) {
            try {
              const snap = await getDocs(query(collection(db, colName), limit(200)));
              for (const d of snap.docs) {
                await deleteDoc(doc(db, colName, d.id)).catch(() => {});
              }
            } catch (fsErr) {
              try {
                handleFirestoreError(fsErr, OperationType.DELETE, colName);
              } catch {}
            }
          }
        }
      } catch {}

      // Clear local sheet caches while keeping language, theme & active session if preserved
      invalidateClientSheetCache();
      if (typeof window !== "undefined") {
        const keysToRemove = [];
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (!k) continue;
          if (k.startsWith("aeroops.sheetCache.")) {
            if (keepSettingsAndBranding && (k.endsWith(".Settings") || k.endsWith(".AppConfig"))) {
              continue;
            }
            if (keepPrimaryAdminAndRoles && (k.endsWith(".Users") || k.endsWith(".Roles"))) {
              continue;
            }
            keysToRemove.push(k);
          }
        }
        keysToRemove.forEach((k) => {
          try {
            window.localStorage.removeItem(k);
          } catch {}
        });
      }

      // Record fresh wipe entry in AuditLog
      try {
        await auditAPI.create({
          action: "SYSTEM_DATA_WIPE",
          module: "Settings/DataManagement",
          user: user?.username || user?.email || "primary-admin",
          details: {
            clearedCount: clearedSheets.length,
            failedCount: failedSheets.length,
            keepPrimaryAdminAndRoles,
            keepSettingsAndBranding,
            timestamp: new Date().toISOString(),
          },
        });
      } catch {}

      setWipeSummary({
        clearedCount: clearedSheets.length,
        failedCount: failedSheets.length,
        failedSheets,
        preservedUsersCount,
        preservedRolesCount,
      });
      setWipeStep(0);
      setSyncStatus?.("synced");
      loadCachedCounts();
      showToast(
        lbl("تم مسح البيانات بنجاح", "Selected system data has been wiped"),
        "success"
      );
    } catch (err) {
      setSyncStatus?.("error");
      showToast(
        lbl("حدث خطأ أثناء المسح: ", "Wipe error: ") + (err?.message || ""),
        "error"
      );
    } finally {
      setWiping(false);
    }
  }, [
    primaryAdmin,
    isPhraseValid,
    wipeTargets,
    keepPrimaryAdminAndRoles,
    keepSettingsAndBranding,
    user,
    setSyncStatus,
    loadCachedCounts,
    lbl,
  ]);

  const handleGuide = async (guideLang, mode) => {
    setGuideBusy(true);
    try {
      await generateSystemGuidePdf({ settings, lang: guideLang, mode });
      if (mode === "download") {
        showToast(lbl("تم تنزيل دليل النظام", "System guide downloaded"), "success");
      }
    } catch (err) {
      showToast(lbl("تعذر إنشاء ملف الدليل", "Failed to generate guide PDF"), "error");
    } finally {
      setGuideBusy(false);
    }
  };

  const cardStyle = {
    backgroundColor: "var(--bg-card)",
    border: "1px solid var(--border-default)",
  };

  const softBoxStyle = {
    backgroundColor: "var(--bg-app)",
    border: "1px solid var(--border-default)",
  };

  return (
    <div className="space-y-4 pb-6">
      {/* ═══ Top Header ═══ */}
      <div className="rounded-xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3" style={cardStyle}>
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Database className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold truncate" style={{ color: "var(--text-primary)" }}>
              {lbl("إدارة البيانات والنسخ الاحتياطي", "Data Export, Backup & Reset")}
            </h2>
            <p className="text-[11px] sm:text-xs" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "تصدير كامل بيانات النظام أو أقسام مختارة بصيغة JSON / CSV، ومسح النظام للمسؤول الرئيسي فقط.",
                "Export all or selected system sections (JSON / CSV). Full wipe restricted strictly to Primary Admin."
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={refreshLiveCounts}
          disabled={refreshingCounts}
          className="h-9 px-3 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer hover:opacity-90 disabled:opacity-50"
          style={softBoxStyle}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshingCounts ? "animate-spin" : ""}`} />
          <span>{lbl("تحديث الأعداد", "Refresh Counts")}</span>
        </button>
      </div>

      {/* ═══ 0. GOOGLE ACCOUNT STORAGE & OFFLINE SYNC ═══ */}
      <GoogleStoragePanel lang={langMode} />

      {/* ═══ 1. EXPORT SYSTEM DATA ═══ */}
      <section className="rounded-xl p-3.5 sm:p-4 space-y-3.5" style={cardStyle}>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4" style={{ color: "var(--brand-primary)" }} />
            <h3 className="text-sm font-extrabold" style={{ color: "var(--text-primary)" }}>
              {lbl("تصدير معلومات النظام", "Export System Data")}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Scope Toggle */}
            <div className="inline-flex rounded-lg p-0.5" style={softBoxStyle}>
              <button
                type="button"
                onClick={() => setExportMode("all")}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer min-h-[34px] ${
                  exportMode === "all" ? "text-white shadow-2xs" : ""
                }`}
                style={
                  exportMode === "all"
                    ? { backgroundColor: "var(--brand-primary)" }
                    : { color: "var(--text-muted)" }
                }
              >
                {lbl("كل الأقسام", "All Sections")} ({ALL_ITEMS.length})
              </button>
              <button
                type="button"
                onClick={() => setExportMode("selected")}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer min-h-[34px] ${
                  exportMode === "selected" ? "text-white shadow-2xs" : ""
                }`}
                style={
                  exportMode === "selected"
                    ? { backgroundColor: "var(--brand-primary)" }
                    : { color: "var(--text-muted)" }
                }
              >
                {lbl("اختيار حسب القسم", "By Section")} ({selectedIds.length})
              </button>
            </div>

            {/* Format Toggle */}
            <div className="inline-flex rounded-lg p-0.5" style={softBoxStyle}>
              <button
                type="button"
                onClick={() => setExportFormat("json")}
                className={`px-2.5 py-1.5 rounded-md text-xs font-bold flex items-center gap-1 transition cursor-pointer min-h-[34px] ${
                  exportFormat === "json" ? "text-white shadow-2xs" : ""
                }`}
                style={
                  exportFormat === "json"
                    ? { backgroundColor: "#0f766e" }
                    : { color: "var(--text-muted)" }
                }
              >
                <FileJson className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>
              <button
                type="button"
                onClick={() => setExportFormat("csv")}
                className={`px-2.5 py-1.5 rounded-md text-xs font-bold flex items-center gap-1 transition cursor-pointer min-h-[34px] ${
                  exportFormat === "csv" ? "text-white shadow-2xs" : ""
                }`}
                style={
                  exportFormat === "csv"
                    ? { backgroundColor: "#047857" }
                    : { color: "var(--text-muted)" }
                }
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>CSV / Excel</span>
              </button>
            </div>
          </div>
        </div>

        {/* Section Selection Grid */}
        {exportMode === "selected" && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds(ALL_ITEMS.map((i) => i.id))}
                className="px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer hover:opacity-85"
                style={softBoxStyle}
              >
                {lbl("تحديد الكل", "Select All")}
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer hover:opacity-85"
                style={softBoxStyle}
              >
                {lbl("إلغاء التحديد", "Clear Selection")}
              </button>
              <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  `المختار: ${selectedIds.length} من ${ALL_ITEMS.length} قسماً`,
                  `Selected: ${selectedIds.length} of ${ALL_ITEMS.length} sections`
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {DATA_GROUPS.map((group) => {
                const groupIds = group.items.map((i) => i.id);
                const groupSelectedCount = groupIds.filter((id) =>
                  selectedIds.includes(id)
                ).length;
                const allGroupSelected = groupSelectedCount === groupIds.length;
                return (
                  <div key={group.id} className="rounded-lg p-2.5 space-y-2" style={softBoxStyle}>
                    <button
                      type="button"
                      onClick={() => toggleGroup(group)}
                      className="w-full flex items-center justify-between gap-2 text-start cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 text-xs font-extrabold" style={{ color: "var(--text-primary)" }}>
                        {allGroupSelected ? (
                          <CheckSquare className="w-4 h-4 shrink-0" style={{ color: "var(--brand-primary)" }} />
                        ) : (
                          <Square className="w-4 h-4 shrink-0" style={{ color: "var(--text-muted)" }} />
                        )}
                        <span>{lbl(group.label_ar, group.label_en)}</span>
                      </span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-500/10" style={{ color: "var(--text-muted)" }}>
                        {groupSelectedCount}/{groupIds.length}
                      </span>
                    </button>

                    <div className="space-y-1">
                      {group.items.map((item) => {
                        const checked = selectedIds.includes(item.id);
                        const cnt = counts[item.id];
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-1.5 rounded-md px-2 py-1.5 transition"
                            style={{
                              backgroundColor: checked ? "var(--bg-card)" : "transparent",
                              border: checked
                                ? "1px solid var(--brand-primary)"
                                : "1px solid transparent",
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => toggleItem(item.id)}
                              className="flex items-center gap-2 flex-1 min-w-0 text-start cursor-pointer min-h-[28px]"
                            >
                              {checked ? (
                                <CheckSquare className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--brand-primary)" }} />
                              ) : (
                                <Square className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
                              )}
                              <span className="text-[11.5px] font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                                {lbl(item.label_ar, item.label_en)}
                              </span>
                            </button>

                            <div className="flex items-center gap-1 shrink-0">
                              {cnt !== undefined && (
                                <span
                                  className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-500/10"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {cnt}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDownloadSingleCsv(item)}
                                disabled={exporting || !canExport}
                                className="p-1 rounded hover:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 cursor-pointer disabled:opacity-40"
                                title={lbl("تصدير CSV لهذا القسم", "Export this section as CSV")}
                              >
                                <FileSpreadsheet className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Export Progress */}
        {exporting && (
          <div className="rounded-lg p-3 space-y-1.5" style={softBoxStyle}>
            <div className="flex items-center justify-between text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              <span className="flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: "var(--brand-primary)" }} />
                {lbl("جاري تصدير: ", "Exporting: ")} {exportProgress.label}
              </span>
              <span className="font-mono">
                {exportProgress.current}/{exportProgress.total}
              </span>
            </div>
            <div className="w-full h-2 rounded-full overflow-hidden bg-slate-500/15">
              <div
                className="h-full transition-all duration-200"
                style={{
                  width: `${exportProgress.total ? (exportProgress.current / exportProgress.total) * 100 : 0}%`,
                  background: "var(--brand-gradient)",
                }}
              />
            </div>
          </div>
        )}

        {/* Export Result */}
        {lastExportResult && !exporting && (
          <div className="rounded-lg p-3 border border-emerald-500/35 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {lbl(
                  `تم تصدير ${lastExportResult.sectionsCount} قسم (${lastExportResult.totalRecords} سجل) — ${lastExportResult.fileName}`,
                  `Exported ${lastExportResult.sectionsCount} section(s) (${lastExportResult.totalRecords} records) — ${lastExportResult.fileName}`
                )}
              </span>
            </div>
            {lastExportResult.errors?.length > 0 && (
              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                {lbl(
                  `${lastExportResult.errors.length} تعذر قراءتها`,
                  `${lastExportResult.errors.length} skipped`
                )}
              </span>
            )}
          </div>
        )}

        {/* Primary Export Button */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            {exportFormat === "json"
              ? lbl(
                  "صيغة JSON تحفظ النسخة الكاملة لجميع الحقول والإعدادات في ملف واحد.",
                  "JSON saves a single complete lossless backup with all fields and configs."
                )
              : lbl(
                  "صيغة CSV متوافقة مع Microsoft Excel وتدعم اللغة العربية (UTF-8).",
                  "CSV opens directly in Microsoft Excel with full Arabic UTF-8 support."
                )}
          </span>

          <button
            type="button"
            onClick={() => handleExport()}
            disabled={exporting || !canExport || targetExportItems.length === 0}
            className="h-10 px-5 rounded-xl text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-sm transition hover:opacity-95 cursor-pointer disabled:opacity-45"
            style={{ background: "var(--brand-gradient)" }}
          >
            {exporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>
              {exportMode === "all"
                ? lbl("تصدير جميع معلومات النظام", "Export All System Data")
                : lbl(
                    `تصدير الأقسام المختارة (${targetExportItems.length})`,
                    `Export Selected (${targetExportItems.length})`
                  )}
            </span>
          </button>
        </div>
      </section>

      {/* ═══ 2. SYSTEM GUIDE (BILINGUAL PDF) ═══ */}
      <section className="rounded-xl p-3.5 sm:p-4 space-y-3" style={cardStyle}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: "var(--bg-app)", color: "var(--brand-primary)" }}
            >
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold" style={{ color: "var(--text-primary)" }}>
                {lbl("دليل النظام المحدّث (العربية والإنجليزية)", "Updated Bilingual System Guide")}
              </h3>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  `الإصدار ${SYSTEM_GUIDE_VERSION} · آخر تحديث ${SYSTEM_GUIDE_UPDATED_AT} · ${getAllPermissionKeys().length} صلاحية محدثة تلقائياً`,
                  `Version ${SYSTEM_GUIDE_VERSION} · Updated ${SYSTEM_GUIDE_UPDATED_AT} · ${getAllPermissionKeys().length} auto-synced permissions`
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <button
            type="button"
            disabled={guideBusy}
            onClick={() => handleGuide("ar", "download")}
            className="h-9 px-3 rounded-lg text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95 disabled:opacity-50"
            style={{ background: "var(--brand-gradient)" }}
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{lbl("تنزيل عربي (AR)", "Download Arabic")}</span>
          </button>
          <button
            type="button"
            disabled={guideBusy}
            onClick={() => handleGuide("en", "download")}
            className="h-9 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
            style={softBoxStyle}
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{lbl("تنزيل إنجليزي (EN)", "Download English")}</span>
          </button>
          <button
            type="button"
            disabled={guideBusy}
            onClick={() => handleGuide("bi", "download")}
            className="h-9 px-3 rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{lbl("تنزيل باللغتين (AR+EN)", "Download Bilingual")}</span>
          </button>
          <button
            type="button"
            disabled={guideBusy}
            onClick={() => handleGuide(effectiveLang, "preview")}
            className="h-9 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
            style={softBoxStyle}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{lbl("معاينة مباشرة", "Preview PDF")}</span>
          </button>
        </div>
      </section>

      {/* ═══ 2B. SYSTEM RISK ASSESSMENT (SMS / ICAO ANNEX 19) ═══ */}
      <section className="rounded-xl p-3.5 sm:p-4 space-y-3 border border-rose-500/35 bg-rose-500/5" style={cardStyle}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-rose-600/15 text-rose-600 dark:text-rose-400">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold" style={{ color: "var(--text-primary)" }}>
                {lbl("تقييم مخاطر المنظومة (System Risk Assessment · SMS)", "System Risk Assessment (SMS / ICAO Annex 19)")}
              </h3>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  `محدّث تلقائياً (${SYSTEM_GUIDE_VERSION} · ${SYSTEM_GUIDE_UPDATED_AT}) — مصفوفة 5×5 + 12 خطر مرتبط بمعيار FTL النشط`,
                  `Auto-synced (${SYSTEM_GUIDE_VERSION} · ${SYSTEM_GUIDE_UPDATED_AT}) — 5×5 Matrix + 12 Hazards linked to active FTL`
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <button
            type="button"
            onClick={() => generateRiskAssessmentPdf({ settings, lang: "ar", mode: "download" })}
            className="h-9 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{lbl("تنزيل عربي (AR)", "AR PDF")}</span>
          </button>
          <button
            type="button"
            onClick={() => generateRiskAssessmentPdf({ settings, lang: "en", mode: "download" })}
            className="h-9 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
            style={softBoxStyle}
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{lbl("تنزيل إنجليزي (EN)", "EN PDF")}</span>
          </button>
          <button
            type="button"
            onClick={() => generateRiskAssessmentPdf({ settings, lang: "bi", mode: "download" })}
            className="h-9 px-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{lbl("باللغتين (AR+EN)", "AR + EN")}</span>
          </button>
          <button
            type="button"
            onClick={() => exportRiskAssessmentCsv({ settings })}
            className="h-9 px-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>CSV / Excel</span>
          </button>
          <button
            type="button"
            onClick={() => generateRiskAssessmentPdf({ settings, lang: effectiveLang, mode: "preview" })}
            className="h-9 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
            style={softBoxStyle}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{lbl("معاينة مباشرة", "Preview PDF")}</span>
          </button>
        </div>
      </section>

      {/* ═══ 3. DANGER ZONE — WIPE ALL DATA (PRIMARY ADMIN ONLY) ═══ */}
      <section className="rounded-xl border-2 border-rose-500/35 bg-rose-500/5 p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-rose-600/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              {primaryAdmin ? <ShieldAlert className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-rose-700 dark:text-rose-400">
                {lbl(
                  "منطقة الخطر: مسح جميع بيانات النظام (للمدير الرئيسي فقط)",
                  "Danger Zone: Wipe All System Data (Primary Admin Only)"
                )}
              </h3>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "يتطلب هذا الإجراء تأكيدين مستقلين ولا يمكن التراجع عنه بعد التنفيذ.",
                  "Requires double confirmation and cannot be undone once executed."
                )}
              </p>
            </div>
          </div>
        </div>

        {!primaryAdmin ? (
          <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-3 flex items-center gap-2.5 text-xs font-bold text-rose-700 dark:text-rose-300">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              {lbl(
                "هذا الخيار مقفول ومتاح حصرياً لحساب المدير الرئيسي للمنظومة فقط.",
                "This action is locked and strictly restricted to the Primary Main Admin account."
              )}
            </span>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <label
                className="flex items-start gap-2.5 rounded-lg p-3 cursor-pointer"
                style={cardStyle}
              >
                <input
                  type="checkbox"
                  checked={keepPrimaryAdminAndRoles}
                  onChange={(e) => setKeepPrimaryAdminAndRoles(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-emerald-600 shrink-0"
                />
                <div className="text-xs">
                  <div className="font-bold" style={{ color: "var(--text-primary)" }}>
                    {lbl(
                      "الاحتفاظ بحساب المدير الرئيسي ودور superAdmin",
                      "Keep Primary Admin & superAdmin Role"
                    )}
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                    {lbl(
                      "موصى به لمنع فقدان الدخول للنظام بعد المسح.",
                      "Recommended to prevent lockout after wiping data."
                    )}
                  </div>
                </div>
              </label>

              <label
                className="flex items-start gap-2.5 rounded-lg p-3 cursor-pointer"
                style={cardStyle}
              >
                <input
                  type="checkbox"
                  checked={keepSettingsAndBranding}
                  onChange={(e) => setKeepSettingsAndBranding(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-emerald-600 shrink-0"
                />
                <div className="text-xs">
                  <div className="font-bold" style={{ color: "var(--text-primary)" }}>
                    {lbl(
                      "الاحتفاظ بإعدادات الشركة والشعار والمظهر",
                      "Keep Company Settings, Logo & Themes"
                    )}
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                    {lbl(
                      "يحفظ جداول Settings و AppConfig بينما يمسح كافة السجلات التشغيلية.",
                      "Keeps Settings & AppConfig while wiping all operational records."
                    )}
                  </div>
                </div>
              </label>
            </div>

            {wiping && (
              <div className="rounded-lg p-3 space-y-1.5 border border-rose-500/40 bg-rose-500/10">
                <div className="flex items-center justify-between text-xs font-bold text-rose-700 dark:text-rose-300">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {lbl("جاري مسح: ", "Wiping: ")} {wipeProgress.label}
                  </span>
                  <span className="font-mono">
                    {wipeProgress.current}/{wipeProgress.total}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full overflow-hidden bg-rose-500/20">
                  <div
                    className="h-full bg-rose-600 transition-all duration-200"
                    style={{
                      width: `${wipeProgress.total ? (wipeProgress.current / wipeProgress.total) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {wipeSummary && !wiping && (
              <div className="rounded-lg p-3 border border-emerald-500/35 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    {lbl(
                      `تم مسح ${wipeSummary.clearedCount} قسم بنجاح${wipeSummary.failedCount ? ` (${wipeSummary.failedCount} تعذر مسحها)` : ""}.`,
                      `Wiped ${wipeSummary.clearedCount} section(s)${wipeSummary.failedCount ? ` (${wipeSummary.failedCount} failed)` : ""}.`
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer hover:bg-emerald-700"
                >
                  {lbl("إعادة تحميل النظام", "Reload System")}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={exporting || wiping}
                onClick={() => handleExport(ALL_ITEMS, "json")}
                className="h-10 px-4 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer hover:opacity-90 disabled:opacity-45"
                style={cardStyle}
              >
                <Download className="w-4 h-4" />
                <span>{lbl("تحميل نسخة احتياطية أولاً", "Backup First (JSON)")}</span>
              </button>

              <button
                type="button"
                disabled={wiping}
                onClick={openWipeStep1}
                className="h-10 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-sm transition cursor-pointer disabled:opacity-45"
              >
                <Trash2 className="w-4 h-4" />
                <span>{lbl("مسح جميع البيانات", "Wipe All Data")}</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ═══ CONFIRMATION MODAL — STEP 1 OF 2 ═══ */}
      {wipeStep === 1 && (
        <div className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="w-full max-w-md rounded-2xl p-5 space-y-4 shadow-2xl border-2 border-amber-500/50"
            style={{ backgroundColor: "var(--bg-card)" }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-amber-600 uppercase">
                    {lbl("التأكيد الأول (1 / 2)", "First Confirmation (1 / 2)")}
                  </div>
                  <h4 className="text-sm font-extrabold" style={{ color: "var(--text-primary)" }}>
                    {lbl("تحذير قبل مسح بيانات النظام", "Warning Before Wiping Data")}
                  </h4>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWipeStep(0)}
                className="p-1.5 rounded-lg hover:bg-slate-500/10 cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-lg p-3 space-y-1.5 text-xs" style={softBoxStyle}>
              <div className="font-bold" style={{ color: "var(--text-primary)" }}>
                {lbl(
                  `سيتم مسح ${wipeTargets.length} جدولاً تشغيلياً نهائياً.`,
                  `${wipeTargets.length} system sections will be permanently wiped.`
                )}
              </div>
              <div style={{ color: "var(--text-muted)" }}>
                {keepPrimaryAdminAndRoles
                  ? lbl("• سيتم الاحتفاظ بحساب المدير الرئيسي ودور superAdmin.", "• Primary Admin & superAdmin role will be preserved.")
                  : lbl("• تحذير: سيتم مسح المستخدمين والأدوار أيضاً!", "• Warning: Users and Roles will also be wiped!")}
              </div>
              <div style={{ color: "var(--text-muted)" }}>
                {keepSettingsAndBranding
                  ? lbl("• سيتم الاحتفاظ بإعدادات الشركة والشعار.", "• Company settings & branding will be preserved.")
                  : lbl("• تحذير: سيتم مسح إعدادات الشركة و AppConfig أيضاً!", "• Warning: Company Settings & AppConfig will also be wiped!")}
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={confirmCheck1}
                onChange={(e) => setConfirmCheck1(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-rose-600 shrink-0"
              />
              <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                {lbl(
                  "أفهم أن هذا الإجراء سيحذف البيانات نهائياً ولا يمكن التراجع عنه، وأؤكد رغبتي في المتابعة.",
                  "I understand this permanently deletes data and cannot be undone. I want to continue."
                )}
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setWipeStep(0)}
                className="h-9 px-4 rounded-lg border text-xs font-bold cursor-pointer"
                style={softBoxStyle}
              >
                {lbl("إلغاء", "Cancel")}
              </button>
              <button
                type="button"
                disabled={!confirmCheck1}
                onClick={() => {
                  setConfirmPhrase("");
                  setWipeStep(2);
                }}
                className="h-9 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
              >
                {lbl("متابعة للتأكيد الثاني", "Continue to Final Confirmation")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══ CONFIRMATION MODAL — STEP 2 OF 2 ═══ */}
      {wipeStep === 2 && (
        <div className="fixed inset-0 z-[125] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="w-full max-w-md rounded-2xl p-5 space-y-4 shadow-2xl border-2 border-rose-600"
            style={{ backgroundColor: "var(--bg-card)" }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-rose-600 uppercase">
                    {lbl("التأكيد النهائي (2 / 2)", "Final Confirmation (2 / 2)")}
                  </div>
                  <h4 className="text-sm font-extrabold text-rose-600 dark:text-rose-400">
                    {lbl("تأكيد المسح النهائي للنظام", "Confirm Final System Wipe")}
                  </h4>
                </div>
              </div>
              <button
                type="button"
                disabled={wiping}
                onClick={() => setWipeStep(0)}
                className="p-1.5 rounded-lg hover:bg-slate-500/10 cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <p className="font-semibold" style={{ color: "var(--text-primary)" }}>
                {lbl(
                  "لتأكيد الحذف النهائي، اكتب العبارة التالية في الحقل أدناه:",
                  "To confirm permanent deletion, type the exact phrase below:"
                )}
              </p>
              <div className="rounded-lg px-3 py-2 text-center font-mono font-extrabold text-sm tracking-wider bg-rose-600/10 text-rose-700 dark:text-rose-300 border border-rose-500/35">
                {effectiveLang === "ar" ? "مسح الكل" : "DELETE ALL"}
              </div>
              <input
                type="text"
                value={confirmPhrase}
                onChange={(e) => setConfirmPhrase(e.target.value)}
                disabled={wiping}
                autoFocus
                placeholder={
                  effectiveLang === "ar"
                    ? "اكتب: مسح الكل أو DELETE ALL"
                    : "Type: DELETE ALL"
                }
                className="w-full h-11 px-3 rounded-xl border-2 text-center font-bold text-sm focus:outline-none focus:border-rose-600"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: isPhraseValid ? "#059669" : "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={wiping}
                onClick={() => setWipeStep(1)}
                className="h-10 px-4 rounded-lg border text-xs font-bold cursor-pointer"
                style={softBoxStyle}
              >
                {lbl("رجوع", "Back")}
              </button>
              <button
                type="button"
                disabled={!isPhraseValid || wiping}
                onClick={executeWipeAll}
                className="h-10 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 cursor-pointer disabled:opacity-40"
              >
                {wiping ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>{lbl("تأكيد المسح النهائي", "Confirm Final Wipe")}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default DataManagementTab;
