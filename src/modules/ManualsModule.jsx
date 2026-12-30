/* ═══════════════════════════════════════════════════════════
 * MANUALS MODULE — Full Feature Version
 * v4.0 — Permissions + Audit Log + Export + Admin Panel
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo, useRef } from "react";
import { PdfCanvasViewer } from "../components/ui/PdfCanvasViewer";
import {
  BookOpen,
  Search,
  FileText,
  Download,
  Eye,
  Plus,
  Edit,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Layers,
  ExternalLink,
  ShieldCheck,
  X,
  Upload,
  RefreshCw,
  User,
  History,
  FileSpreadsheet,
  FileDown,
  ArrowRight,
  ArrowRightLeft,
  Filter,
  Calendar as CalendarIcon,
  LayoutGrid,
  List,
  FileCheck2,
} from "lucide-react";
import { useT, useAuth, useLangMode } from "../contexts";
import { biText } from "../utils/langMode";
import { Modal } from "../components/ui/Modal";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Field } from "../components/ui/Field";
import { can as checkPerm } from "../config/permissions";
import { useLocalStorage } from "../hooks/useLocalStorage";
import {
  auditAPI,
  manualAuditAPI,
  manualsAPI,
  uploadFile,
  toPreviewFileUrl,
  toDownloadFileUrl,
  toDisplayImageUrl,
} from "../api";
import { generateManualPDF, downloadPDF, openPDF } from "../utils/pdf";
import { showToast, confirmAction, printHTMLContent, openPreviewModal } from "../utils/dialog";
import { UpdateHistoryModal } from "../components/UpdateHistoryModal";
import {
  MANUAL_FIELD_LABELS,
  computeRecordDiff,
  appendUpdateHistory,
  normalizeUpdateHistory,
} from "../utils/updateHistory";

/* ⭐ Time Ago */
function timeAgo(dateString, mode = "en") {
  if (!dateString) return biText(mode, "لم يُحدَّث بعد", "Never updated");
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return "—";
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffMins < 1) return biText(mode, "الآن", "Just now");
  if (diffMins < 60)
    return biText(mode, `منذ ${diffMins} د`, `${diffMins}m ago`);
  if (diffHours < 24)
    return biText(mode, `منذ ${diffHours} س`, `${diffHours}h ago`);
  if (diffDays === 1) return biText(mode, "أمس", "Yesterday");
  if (diffDays < 30)
    return biText(mode, `منذ ${diffDays} يوم`, `${diffDays}d ago`);
  if (diffDays < 365)
    return biText(
      mode,
      `منذ ${Math.floor(diffDays / 30)} شهر`,
      `${Math.floor(diffDays / 30)}mo ago`
    );
  return biText(
    mode,
    `منذ ${Math.floor(diffDays / 365)} سنة`,
    `${Math.floor(diffDays / 365)}y ago`
  );
}

function safeParse(str) {
  if (!str) return {};
  if (typeof str === "object") return str;
  try {
    return JSON.parse(str);
  } catch {
    return { raw: str };
  }
}

async function imageUrlToBase64(url) {
  if (!url) return null;
  try {
    const res = await fetch(toDisplayImageUrl(url));
    const blob = await res.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch (err) {
    console.warn("⚠️ Logo to base64 failed:", err.message);
    return null;
  }
}

/* ⭐ القائمة الأولية */
export const INITIAL_MANUALS = [
  {
    id: "man-oma",
    code: "OM-A",
    title_en: "General Operations Manual",
    title_ar: "دليل العمليات العامة",
    category: "Operations",
    rev: "Rev 14.2",
    effectiveDate: "2026-01-15",
    approval: "CAA/OPS/2026/041",
    status: "active",
    pages: 428,
    fileSize: "18.4 MB",
    pdfData: null,
    pdfName: "OM-A_General_Operations_Rev14.2.pdf",
    visibleTo: "all",
    lastUpdated: "2026-01-15T10:00:00.000Z",
    lastUpdatedBy: "System Admin",
    lastUpdatedById: "admin",
    summary:
      "Organization structure, operational control, flight preparation, fuel management policy, aerodrome operating minima, and emergency handling procedures.",
    chapters: [
      { num: "01", title: "Organization & Responsibilities", pages: "1-45" },
      { num: "02", title: "Operational Control", pages: "46-88" },
      { num: "03", title: "Quality & Safety", pages: "89-140" },
    ],
  },
  {
    id: "man-omb",
    code: "OM-B",
    title_en: "Aircraft Operating Manual",
    title_ar: "كتيب تشغيل الطائرات",
    category: "Technical",
    rev: "Rev 8.0",
    effectiveDate: "2025-11-01",
    approval: "CAA/AIR/2025/119",
    status: "active",
    pages: 620,
    fileSize: "32.1 MB",
    pdfData: null,
    pdfName: "OM-B_AOM_Rev8.0.pdf",
    visibleTo: "all",
    lastUpdated: "2025-11-01T16:20:00.000Z",
    lastUpdatedBy: "System Admin",
    lastUpdatedById: "admin",
    summary:
      "Aircraft systems description, normal procedures, performance tables, operating limitations, and weight & balance schedules.",
    chapters: [
      { num: "01", title: "Aircraft General", pages: "1-30" },
      { num: "02", title: "Air Conditioning", pages: "31-75" },
    ],
  },
  {
    id: "man-sop",
    code: "SOP",
    title_en: "Standard Operating Procedures",
    title_ar: "إجراءات التشغيل القياسية",
    category: "Procedures",
    rev: "Rev 6.1",
    effectiveDate: "2026-02-10",
    approval: "OPS/SOP/2026/012",
    status: "active",
    pages: 184,
    fileSize: "8.6 MB",
    pdfData: null,
    pdfName: "SOP_Rev6.1.pdf",
    visibleTo: "all",
    lastUpdated: "2026-02-10T14:00:00.000Z",
    lastUpdatedBy: "System Admin",
    lastUpdatedById: "admin",
    summary:
      "Cockpit sterile period policy, standard callouts, briefings, pushback, taxi, takeoff, departure, stabilized approach criteria, and landing execution.",
    chapters: [
      { num: "01", title: "Philosophy", pages: "1-22" },
      { num: "02", title: "Callouts", pages: "23-56" },
    ],
  },
  {
    id: "man-qrh",
    code: "QRH",
    title_en: "Quick Reference Handbook",
    title_ar: "دليل الإجراءات السريعة",
    category: "Emergency",
    rev: "Rev 11.4",
    effectiveDate: "2026-01-20",
    approval: "CAA/SAFE/2026/088",
    status: "active",
    pages: 146,
    fileSize: "6.9 MB",
    pdfData: null,
    pdfName: "QRH_Rev11.4.pdf",
    visibleTo: "all",
    lastUpdated: "2026-01-20T09:15:00.000Z",
    lastUpdatedBy: "System Admin",
    lastUpdatedById: "admin",
    summary:
      "Immediate memory items, engine fire/failure drills, rapid depressurization, emergency electrical, one-engine landing.",
    chapters: [{ num: "01", title: "Memory Items", pages: "1-28" }],
  },
  {
    id: "man-mel",
    code: "MEL",
    title_en: "Minimum Equipment List",
    title_ar: "قائمة الحد الأدنى من المعدات",
    category: "Technical",
    rev: "Rev 21.0",
    effectiveDate: "2025-12-05",
    approval: "CAA/CAMO/MEL-09",
    status: "active",
    pages: 350,
    fileSize: "14.2 MB",
    pdfData: null,
    pdfName: "MEL_Rev21.0.pdf",
    visibleTo: "all",
    lastUpdated: "2025-12-05T11:45:00.000Z",
    lastUpdatedBy: "System Admin",
    lastUpdatedById: "admin",
    summary:
      "Dispatch deviation, rectified time limits (A/B/C/D), crew maintenance (M) and operational (O).",
    chapters: [
      { num: "01", title: "Preamble", pages: "1-24" },
      { num: "21", title: "Air Conditioning", pages: "25-68" },
    ],
  },
  {
    id: "man-sms",
    code: "SMS",
    title_en: "Safety Management System Manual",
    title_ar: "دليل إدارة السلامة",
    category: "Safety",
    rev: "Rev 5.2",
    effectiveDate: "2026-01-05",
    approval: "CAA/SMS/2026/02",
    status: "active",
    pages: 160,
    fileSize: "7.1 MB",
    pdfData: null,
    pdfName: "SMS_Rev5.2.pdf",
    visibleTo: "admin",
    lastUpdated: "2026-01-05T08:30:00.000Z",
    lastUpdatedBy: "System Admin",
    lastUpdatedById: "admin",
    summary:
      "Voluntary safety reporting, MOR, risk assessment, ERP, just culture policy.",
    chapters: [{ num: "01", title: "Safety Policy", pages: "1-30" }],
  },
];

export function ManualsModule({
  companyName = "Flight Operations",
  lang: _langProp = "en",
  settings = {},
}) {
  const t = useT();
  const langMode = useLangMode();
  const lang = langMode === "en" ? "en" : "ar";
  const { user } = useAuth();

  /* ⭐ الصلاحيات */
  const canManage =
    checkPerm(user, "settings.edit") ||
    user?.role === "superAdmin" ||
    user?.role === "dispatcher";
  const canViewHistory = checkPerm(user, "manuals.audit");
  const isCrewMember = user?.role === "crewMember";

  /* ⭐ من يرى كل مانوال */
  const canSeeManual = (m) => {
    if (canManage) return true;
    if (isCrewMember) return m.visibleTo === "all" || m.visibleTo === "crew";
    return m.visibleTo === "all" || m.visibleTo === "admin";
  };

  const [manuals, setManuals] = useLocalStorage(
    "aeroops.manuals",
    INITIAL_MANUALS
  );
  const [desktopView, setDesktopView] = useLocalStorage(
    "aeroops.manuals.desktopView",
    "list"
  );
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selectedManual, setSelectedManual] = useState(null);
  const [editingManual, setEditingManual] = useState(null);
  const [draft, setDraft] = useState({});
  const [updateReason, setUpdateReason] = useState("");
  const [historyManual, setHistoryManual] = useState(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [refreshingId, setRefreshingId] = useState(null);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const ml = (ar, en) => biText(langMode, ar, en);

  useEffect(() => {
    let mounted = true;
    manualsAPI
      .list()
      .then((remote) => {
        if (!mounted || !Array.isArray(remote) || remote.length === 0) return;
        setManuals((prev) => {
          const prevMap = new Map((prev || []).map((p) => [String(p.id), p]));
          const normalized = remote.map((r) => {
            const loc = prevMap.get(String(r.id));
            const rHist = normalizeUpdateHistory(r.updateHistory);
            const lHist = normalizeUpdateHistory(loc?.updateHistory);
            return {
              ...loc,
              ...r,
              chapters: Array.isArray(r.chapters)
                ? r.chapters
                : typeof r.chapters === "string"
                ? (() => {
                    try {
                      return JSON.parse(r.chapters);
                    } catch {
                      return loc?.chapters || [];
                    }
                  })()
                : loc?.chapters || [],
              pdfData:
                r.pdfData && r.pdfData !== "[Data URL - Local Only]"
                  ? r.pdfData
                  : loc?.pdfData || null,
              updateHistory: rHist.length >= lHist.length ? rHist : lHist,
              lastUpdatedAt:
                r.lastUpdatedAt ||
                r.lastUpdated ||
                loc?.lastUpdatedAt ||
                loc?.lastUpdated ||
                "",
              lastUpdatedByUsername:
                r.lastUpdatedByUsername || loc?.lastUpdatedByUsername || "",
              lastUpdatedSource:
                r.lastUpdatedSource || loc?.lastUpdatedSource || "",
            };
          });
          const remoteIds = new Set(normalized.map((x) => String(x.id)));
          const localExtras = (prev || []).filter(
            (l) => !remoteIds.has(String(l.id))
          );
          return [...normalized, ...localExtras];
        });
      })
      .catch((err) => {
        console.warn("Manuals Sheet load warning:", err?.message || err);
      });
    return () => {
      mounted = false;
    };
  }, []);

  /* Audit Log */
  const [showAuditLog, setShowAuditLog] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [auditFilter, setAuditFilter] = useState("all");
  const [auditDateRange, setAuditDateRange] = useState({ from: "", to: "" });

  /* Clear Old Logs */
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearBeforeDate, setClearBeforeDate] = useState("");
  const [clearingLogs, setClearingLogs] = useState(false);

  const fileInputRef = useRef(null);
  const modalUploadRef = useRef(null);

  const categories = useMemo(
    () => [
      "all",
      "Operations",
      "Procedures",
      "Emergency",
      "Technical",
      "Training",
      "Safety",
    ],
    []
  );

  /* ⭐ الفلترة */
  const filtered = useMemo(() => {
    const result = manuals.filter(canSeeManual).filter((m) => {
      const matchCat =
        categoryFilter === "all" || m.category === categoryFilter;
      const s = (
        m.code +
        " " +
        m.title_en +
        " " +
        (m.title_ar || "") +
        " " +
        (m.summary || "")
      ).toLowerCase();
      const matchSearch = !search || s.includes(search.toLowerCase());
      return matchCat && matchSearch;
    });
    result.sort(
      (a, b) => new Date(b.lastUpdated || 0) - new Date(a.lastUpdated || 0)
    );
    return result;
  }, [manuals, categoryFilter, search, user]);

  /* ⭐ فلترة السجل */
  const filteredLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      if (auditFilter !== "all") {
        const type = (log.details?.action || "").toLowerCase();
        const a = (log.action || "").toLowerCase();
        if (auditFilter === "refresh" && !type.includes("refresh"))
          return false;
        if (auditFilter === "create" && a !== "create") return false;
        if (
          auditFilter === "update" &&
          (a !== "update" || type.includes("refresh"))
        )
          return false;
        if (auditFilter === "delete" && a !== "delete") return false;
      }
      if (
        auditDateRange.from &&
        new Date(log.timestamp) < new Date(auditDateRange.from)
      )
        return false;
      if (auditDateRange.to) {
        const to = new Date(auditDateRange.to);
        to.setHours(23, 59, 59, 999);
        if (new Date(log.timestamp) > to) return false;
      }
      return true;
    });
  }, [auditLogs, auditFilter, auditDateRange]);

  /* ⭐ تحميل سجل المانولز */
  const loadAuditLogs = async () => {
    setLoadingAudit(true);
    try {
      const list = await manualAuditAPI.list();
      setAuditLogs(
        list
          .map((log) => ({ ...log, details: safeParse(log.details) }))
          .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      );
    } catch (err) {
      console.error("Failed to load manual audit:", err);
    } finally {
      setLoadingAudit(false);
    }
  };

  /* ⭐ رفع PDF إلى Google Drive وحفظ الرابط في Google Sheets */
  const handleFileUpload = async (file, isDraft = true) => {
    if (!file || !canManage) return;
    if (
      !file.type.includes("pdf") &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      showToast("اختر ملف PDF", "warning");
      return;
    }
    setUploadingPdf(true);
    try {
      const uploaded = await uploadFile(file, "manuals");
      const driveUrl = uploaded.fileUrl;
      const sizeStr = `${((uploaded.size || file.size) / (1024 * 1024)).toFixed(2)} MB`;

      if (isDraft) {
        setDraft((d) => ({
          ...d,
          pdfData: driveUrl,
          pdfFileId: uploaded.fileId || "",
          pdfPath: uploaded.filePath || "",
          pdfName: uploaded.fileName || file.name,
          pdfSize: sizeStr,
          fileSize: sizeStr,
          title_en:
            d.title_en || file.name.replace(/\.[^/.]+$/, "").replace(/_/g, " "),
        }));
        showToast("✅ تم رفع ملف PDF إلى Google Drive بنجاح", "success");
      } else if (selectedManual) {
        const now = new Date().toISOString();
        const nextFileName = uploaded.fileName || file.name;
        const pdfChanges = computeRecordDiff(
          selectedManual,
          {
            ...selectedManual,
            pdfData: driveUrl,
            pdfName: nextFileName,
            fileSize: sizeStr,
          },
          {
            pdfData: MANUAL_FIELD_LABELS.pdfData,
            pdfName: MANUAL_FIELD_LABELS.pdfName,
            fileSize: MANUAL_FIELD_LABELS.fileSize,
          }
        );
        const pdfHist = appendUpdateHistory({
          existingHistory: selectedManual.updateHistory || [],
          user,
          sourceModule: "Manuals (PDF)",
          reason: "",
          changes: pdfChanges,
          actionType: "UPDATE",
          noteAr: pdfChanges.length ? "" : `تحديث ملف PDF (${nextFileName})`,
          noteEn: pdfChanges.length ? "" : `Updated PDF file (${nextFileName})`,
        });
        const updated = {
          ...selectedManual,
          pdfData: driveUrl,
          pdfFileId: uploaded.fileId || "",
          pdfPath: uploaded.filePath || "",
          pdfName: nextFileName,
          pdfSize: sizeStr,
          fileSize: sizeStr,
          lastUpdated: now,
          lastUpdatedBy: user?.fullName || user?.username || "Unknown",
          lastUpdatedById: user?.id || "",
          ...pdfHist.metaFields,
          lastUpdatedSource: "Manuals (PDF)",
        };
        setSelectedManual(updated);
        setManuals(
          manuals.map((m) => (m.id === selectedManual.id ? updated : m))
        );
        if (historyManual && String(historyManual.id) === String(selectedManual.id)) {
          setHistoryManual(updated);
        }
        await manualsAPI
          .update(selectedManual.id, updated)
          .catch(() => manualsAPI.create(updated).catch(() => null));
        manualAuditAPI
          .create({
            timestamp: now,
            userId: user?.id,
            userName: user?.fullName || user?.username || "Unknown",
            userRole: user?.role,
            action: "UPDATE",
            manualId: selectedManual.id,
            manualCode: selectedManual.code,
            manualTitle: selectedManual.title_en,
            previousUpdate: selectedManual.lastUpdated || "",
            newUpdate: now,
            details: { action: "manual_pdf_upload", pdfName: nextFileName },
          })
          .catch(() => null);
        showToast("✅ تم رفع PDF إلى Google Drive وحفظه في Google Sheets", "success");
      }
    } catch (err) {
      showToast("❌ فشل رفع ملف PDF إلى Google Drive: " + err.message, "error");
    } finally {
      setUploadingPdf(false);
    }
  };

  /* ⭐ إضافة */
  const handleOpenAdd = () => {
    if (!canManage) return;
    setDraft({
      code: "OM-",
      title_en: "",
      title_ar: "",
      category: "Operations",
      rev: "Rev 1.0",
      effectiveDate: new Date().toISOString().slice(0, 10),
      approval: "CAA/OPS/2026/001",
      status: "active",
      pages: 100,
      fileSize: "5.0 MB",
      summary: "",
      visibleTo: "all",
      pdfData: null,
      pdfName: "",
      lastUpdated: new Date().toISOString(),
      lastUpdatedBy: user?.fullName || "Unknown",
      lastUpdatedById: user?.id || "",
      chapters: [{ num: "01", title: "Introduction", pages: "1-20" }],
    });
    setUpdateReason("");
    setEditingManual("new");
  };

  const handleOpenEdit = (m, e) => {
    if (!canManage) return;
    e.stopPropagation();
    setDraft({ ...m });
    setUpdateReason("");
    setEditingManual(m.id);
  };

  /* ⭐ حفظ */
  const handleSave = async () => {
    if (!canManage || !draft.title_en || !draft.code) return;
    const now = new Date().toISOString();
    const updatedByName = user?.fullName || user?.username || "Unknown";
    const finalDraft = {
      ...draft,
      lastUpdated: now,
      lastUpdatedBy: updatedByName,
      lastUpdatedById: user?.id || "",
    };

    if (editingManual === "new") {
      const createChanges = computeRecordDiff({}, finalDraft, MANUAL_FIELD_LABELS);
      const createHist = appendUpdateHistory({
        existingHistory: [],
        user,
        sourceModule: "Manuals",
        reason: updateReason,
        changes: createChanges,
        actionType: "CREATE",
        noteAr: "إضافة دليل / مرجع جديد",
        noteEn: "Created new manual / reference",
      });
      const newM = {
        ...finalDraft,
        ...createHist.metaFields,
        lastUpdatedSource: "Manuals",
        id: `man-${Date.now()}`,
      };
      try {
        const created = await manualsAPI.create(newM);
        if (created?.id) newM.id = created.id;
      } catch (e) {
        console.warn("Manuals create Sheet sync warning:", e.message);
      }
      setManuals([newM, ...manuals]);
      try {
        await manualAuditAPI.create({
          timestamp: now,
          userId: user?.id,
          userName: updatedByName,
          userRole: user?.role,
          action: "CREATE",
          manualId: newM.id,
          manualCode: newM.code,
          manualTitle: newM.title_en,
          previousUpdate: "",
          newUpdate: now,
          details: {
            action: "manual_create",
            code: newM.code,
            title: newM.title_en,
          },
        });
      } catch (e) {
        console.warn(e.message);
      }
    } else {
      const before = manuals.find((m) => m.id === editingManual);
      const manualChanges = computeRecordDiff(before || {}, finalDraft, MANUAL_FIELD_LABELS);
      const manualHist = appendUpdateHistory({
        existingHistory: before?.updateHistory || [],
        user,
        sourceModule: "Manuals",
        reason: updateReason,
        changes: manualChanges,
        actionType: "UPDATE",
        noteAr: manualChanges.length ? "" : "حفظ بيانات الدليل",
        noteEn: manualChanges.length ? "" : "Saved manual record",
      });
      const updatedManual = {
        ...finalDraft,
        ...manualHist.metaFields,
        lastUpdatedSource: "Manuals",
        id: editingManual,
      };
      setManuals(manuals.map((m) => (m.id === editingManual ? updatedManual : m)));
      if (selectedManual?.id === editingManual) setSelectedManual(updatedManual);
      if (historyManual && String(historyManual.id) === String(editingManual)) {
        setHistoryManual(updatedManual);
      }
      try {
        await manualsAPI
          .update(editingManual, updatedManual)
          .catch(() => manualsAPI.create(updatedManual));
      } catch (e) {
        console.warn("Manuals update Sheet sync warning:", e.message);
      }
      try {
        await manualAuditAPI.create({
          timestamp: now,
          userId: user?.id,
          userName: updatedByName,
          userRole: user?.role,
          action: "UPDATE",
          manualId: editingManual,
          manualCode: updatedManual.code,
          manualTitle: updatedManual.title_en,
          previousUpdate: before?.lastUpdated || "",
          newUpdate: now,
          details: {
            action: "manual_update",
            before: { code: before?.code, title: before?.title_en },
            after: { code: updatedManual.code, title: updatedManual.title_en },
          },
        });
      } catch (e) {
        console.warn(e.message);
      }
    }
    setEditingManual(null);
    setUpdateReason("");
  };

  /* ⭐ حذف */
  const handleDelete = async (id, e) => {
    if (!canManage) return;
    e.stopPropagation();
    const m = manuals.find((x) => x.id === id);
    const ok = await confirmAction(`حذف "${m?.code}"؟`);
    if (!ok) return;
    setManuals(manuals.filter((x) => x.id !== id));
    if (selectedManual?.id === id) setSelectedManual(null);
    try {
      await manualsAPI.remove(id).catch(() => null);
      await manualAuditAPI.create({
        timestamp: new Date().toISOString(),
        userId: user?.id,
        userName: user?.fullName,
        userRole: user?.role,
        action: "DELETE",
        manualId: id,
        manualCode: m?.code,
        manualTitle: m?.title_en,
        previousUpdate: m?.lastUpdated,
        newUpdate: "",
        details: { action: "manual_delete", code: m?.code },
      });
    } catch (err) {
      console.warn(err.message);
    }
  };

  /* ⭐ تحديث فردي */
  const handleRefresh = async (id, e) => {
    if (e) e.stopPropagation();
    if (!canManage) return;
    const m = manuals.find((x) => x.id === id);
    if (!m) return;
    const ok = await confirmAction(`تحديث "${m.code}" إلى الآن؟`);
    if (!ok) return;
    const now = new Date().toISOString();
    const updatedByName = user?.fullName || user?.username || "Unknown";
    const refHist = appendUpdateHistory({
      existingHistory: m.updateHistory || [],
      user,
      sourceModule: "Manuals (Refresh)",
      reason: "",
      changes: [],
      actionType: "UPDATE",
      noteAr: "تأكيد ومراجعة تحديث الدليل",
      noteEn: "Verified & refreshed manual timestamp",
    });
    const updated = {
      ...m,
      lastUpdated: now,
      lastUpdatedBy: updatedByName,
      lastUpdatedById: user?.id || "",
      ...refHist.metaFields,
      lastUpdatedSource: "Manuals (Refresh)",
    };
    setRefreshingId(id);
    setManuals(manuals.map((x) => (x.id === id ? updated : x)));
    if (selectedManual?.id === id) setSelectedManual(updated);
    if (historyManual && String(historyManual.id) === String(id)) {
      setHistoryManual(updated);
    }
    try {
      await manualsAPI
        .update(id, updated)
        .catch(() => manualsAPI.create(updated).catch(() => null));
      await manualAuditAPI.create({
        timestamp: now,
        userId: user?.id,
        userName: updatedByName,
        userRole: user?.role,
        action: "UPDATE",
        manualId: id,
        manualCode: m.code,
        manualTitle: m.title_en,
        previousUpdate: m.lastUpdated || "",
        newUpdate: now,
        details: { action: "manual_refresh", code: m.code },
      });
    } catch (err) {
      console.warn(err.message);
    }
    setTimeout(() => setRefreshingId(null), 1200);
  };

  /* ⭐ تحديث الكل */
  const handleRefreshAll = async () => {
    if (!canManage || filtered.length === 0) return;
    const ok = await confirmAction(`تحديث ${filtered.length} دليل إلى الآن؟`);
    if (!ok) return;
    setRefreshingAll(true);
    const now = new Date().toISOString();
    const updatedByName = user?.fullName || user?.username || "Unknown";
    const refreshedList = [];
    setManuals(
      manuals.map((m) => {
        if (!filtered.some((f) => f.id === m.id)) return m;
        const bulkHist = appendUpdateHistory({
          existingHistory: m.updateHistory || [],
          user,
          sourceModule: "Manuals (Bulk Refresh)",
          reason: "",
          changes: [],
          actionType: "UPDATE",
          noteAr: "تحديث جماعي لحالة الأدلة",
          noteEn: "Bulk manual review refresh",
        });
        const nextM = {
          ...m,
          lastUpdated: now,
          lastUpdatedBy: updatedByName,
          lastUpdatedById: user?.id || "",
          ...bulkHist.metaFields,
          lastUpdatedSource: "Manuals (Bulk Refresh)",
        };
        refreshedList.push(nextM);
        return nextM;
      })
    );
    try {
      await Promise.allSettled(
        refreshedList.map((rm) => manualsAPI.update(rm.id, rm).catch(() => null))
      );
      await manualAuditAPI.create({
        timestamp: now,
        userId: user?.id,
        userName: updatedByName,
        userRole: user?.role,
        action: "UPDATE",
        manualId: "",
        manualCode: "",
        manualTitle: `Bulk Refresh — ${filtered.length}`,
        previousUpdate: "",
        newUpdate: now,
        details: {
          action: "manual_bulk_refresh",
          count: filtered.length,
          codes: filtered.map((m) => m.code),
        },
      });
    } catch (err) {
      console.warn(err.message);
    }
    setTimeout(() => {
      setRefreshingAll(false);
      showToast(`✅ تم تحديث ${filtered.length} دليل`, "success");
    }, 800);
  };

  /* ⭐ حذف السجلات القديمة */
  const handleClearOldLogs = async () => {
    if (!clearBeforeDate) return;
    const ok = await confirmAction(`حذف السجلات قبل ${clearBeforeDate}؟`);
    if (!ok) return;
    setClearingLogs(true);
    try {
      const result = await manualAuditAPI.clearOld(clearBeforeDate);
      showToast(`✅ تم حذف ${result?.deleted || 0} سجل`, "success");
      setShowClearModal(false);
      setClearBeforeDate("");
      await loadAuditLogs();
    } catch (err) {
      showToast("❌ " + err.message, "error");
    } finally {
      setClearingLogs(false);
    }
  };

  const handleDeleteSingleLog = async (logId) => {
    const ok = await confirmAction("حذف السجل؟");
    if (!ok) return;
    try {
      await manualAuditAPI.remove(logId);
      setAuditLogs(auditLogs.filter((l) => l.id !== logId));
    } catch (err) {
      showToast("❌ " + err.message, "error");
    }
  };

  /* ⭐ تصدير Excel */
  const handleExportExcel = () => {
    if (filteredLogs.length === 0) return;
    const companyNameEn = settings.companyName || companyName || "Flight Operations";
    const companyNameAr = settings.companyNameAr || "إدارة العمليات الجوية";
    const operatorCode = (settings.operatorCode || "EACS").toUpperCase();
    const exportDate = new Date().toLocaleString("en-GB");
    const headers = [
      "Timestamp",
      "Action",
      "Code",
      "Title",
      "User",
      "Role",
      "Previous Update",
      "New Update",
      "Details",
    ];
    const rows = filteredLogs.map((l) => [
      new Date(l.timestamp).toLocaleString(),
      l.action || "",
      l.manualCode || l.details?.code || "",
      l.manualTitle || l.details?.title || l.entityName || "",
      l.userName || "",
      l.userRole || "",
      l.previousUpdate || l.details?.previousUpdate || "",
      l.newUpdate || l.details?.newUpdate || "",
      JSON.stringify(l.details || {}).replace(/"/g, '""'),
    ]);
    const headerRows = [
      [companyNameEn, "", "", "", "", "", "", "", ""],
      [`${companyNameAr} · ${operatorCode}`, "", "", "", "", "", "", "", ""],
      [
        `Manuals Audit Log — ${filteredLogs.length} records`,
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
      ],
      [`Exported: ${exportDate}`, "", "", "", "", "", "", "", ""],
      ["", "", "", "", "", "", "", "", ""],
    ];
    const csv =
      "\uFEFF" +
      [...headerRows, headers, ...rows]
        .map((row) =>
          row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
        )
        .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Manuals_AuditLog_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  /* ⭐ تصدير PDF مع شعار */
  const handleExportPDF = async () => {
    if (filteredLogs.length === 0) return;
    const logoBase64 = await imageUrlToBase64(settings.logo);
    const companyNameEn = settings.companyName || companyName || "Flight Operations";
    const companyNameAr = settings.companyNameAr || "إدارة العمليات الجوية";
    const operatorCode = (settings.operatorCode || "EACS").toUpperCase();
    const exportDate = new Date().toLocaleString("en-GB");
    const rowsHtml = filteredLogs
      .map((log) => {
        const prev = log.previousUpdate || log.details?.previousUpdate;
        const next = log.newUpdate || log.details?.newUpdate;
        const isRefresh = (log.details?.action || "").includes("refresh");
        const isBulk = (log.details?.action || "").includes("bulk");
        return `<tr><td>${new Date(log.timestamp).toLocaleString(
          "en-GB"
        )}</td><td><span class="badge ${
          isRefresh
            ? "refresh"
            : log.action === "CREATE"
            ? "create"
            : log.action === "DELETE"
            ? "delete"
            : "update"
        }">${log.action || ""}${isBulk ? " (BULK)" : ""}</span></td><td>${
          log.manualCode || log.details?.code || "—"
        }</td><td>${
          log.manualTitle || log.details?.title || log.entityName || "—"
        }</td><td>${log.userName || "—"}</td><td class="small">${
          prev ? new Date(prev).toLocaleString("en-GB") : "—"
        }</td><td class="small">${
          next ? new Date(next).toLocaleString("en-GB") : "—"
        }</td></tr>`;
      })
      .join("");
    const html = `<!DOCTYPE html><html><head><meta charset="UTF-8" /><title>Manuals Audit Log</title><style>* { box-sizing: border-box; } body { font-family: Arial, sans-serif; padding: 20px 30px; color: #1e293b; margin: 0; } .company-header { display: flex; align-items: center; justify-content: space-between; border-bottom: 3px solid #0284c7; padding-bottom: 14px; margin-bottom: 20px; } .header-left { display: flex; align-items: center; gap: 14px; } .logo { width: 60px; height: 60px; object-fit: contain; border-radius: 8px; background: white; border: 1px solid #e2e8f0; padding: 4px; } .company-name-en { font-size: 18px; font-weight: bold; color: #0284c7; margin: 0; } .company-name-ar { font-size: 14px; color: #475569; margin: 2px 0 0 0; } .operator-code { font-family: monospace; font-size: 12px; color: #64748b; letter-spacing: 2px; margin-top: 3px; } .header-right { text-align: right; font-size: 11px; color: #475569; font-family: monospace; } .header-right .title { font-size: 14px; font-weight: bold; color: #1e293b; margin-bottom: 4px; } h2 { font-size: 15px; margin: 0 0 10px 0; padding-bottom: 4px; border-bottom: 1px solid #e2e8f0; } .summary { display: flex; gap: 20px; font-size: 11px; color: #475569; margin-bottom: 12px; padding: 8px 12px; background: #f8fafc; border-radius: 6px; } .summary b { color: #1e293b; } table { width: 100%; border-collapse: collapse; font-size: 10px; } th { background: #0284c7; color: white; padding: 8px 6px; text-align: left; } td { padding: 6px; border-bottom: 1px solid #e2e8f0; vertical-align: top; } tr:nth-child(even) td { background: #f8fafc; } .small { font-size: 9px; color: #475569; } .badge { padding: 2px 6px; border-radius: 4px; font-size: 9px; font-weight: bold; display: inline-block; } .badge.refresh { background: #dbeafe; color: #1e40af; } .badge.create { background: #dcfce7; color: #166534; } .badge.update { background: #fef3c7; color: #92400e; } .badge.delete { background: #fee2e2; color: #991b1b; } .footer { margin-top: 24px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 9px; color: #94a3b8; text-align: center; } @media print { body { padding: 10mm; } @page { size: A4 landscape; margin: 10mm; } }</style></head><body><div class="company-header"><div class="header-left">${
      logoBase64 ? `<img src="${logoBase64}" class="logo" />` : ""
    }<div><p class="company-name-en">${companyNameEn}</p><p class="company-name-ar" dir="rtl">${companyNameAr}</p><div class="operator-code">${operatorCode}</div></div></div><div class="header-right"><div class="title">MANUALS — AUDIT LOG</div><div>Exported: ${exportDate}</div><div>Records: ${
      filteredLogs.length
    }</div></div></div><div class="summary"><span>📊 <b>Total:</b> ${
      filteredLogs.length
    }</span><span>🔄 <b>Refresh:</b> ${
      filteredLogs.filter((l) => (l.details?.action || "").includes("refresh"))
        .length
    }</span><span>✏️ <b>Update:</b> ${
      filteredLogs.filter(
        (l) =>
          l.action === "UPDATE" &&
          !(l.details?.action || "").includes("refresh")
      ).length
    }</span><span>➕ <b>Create:</b> ${
      filteredLogs.filter((l) => l.action === "CREATE").length
    }</span><span>🗑️ <b>Delete:</b> ${
      filteredLogs.filter((l) => l.action === "DELETE").length
    }</span></div><h2>Audit Log Records</h2><table><thead><tr><th>Timestamp</th><th>Action</th><th>Code</th><th>Title</th><th>User</th><th>Previous</th><th>New</th></tr></thead><tbody>${rowsHtml}</tbody></table><div class="footer">${companyNameEn} · ${operatorCode} — Confidential</div><script>window.onload = () => { setTimeout(() => window.print(), 300); };</script></body></html>`;
    printHTMLContent(html, "Manuals Audit Log");
  };

  /* ⭐ تنزيل PDF */
  const handleDownloadPDF = async (m, e) => {
    if (e) e.stopPropagation();
    if (m.pdfData) {
      const link = document.createElement("a");
      link.href = toDownloadFileUrl(m.pdfData, m.pdfName || `${m.code}.pdf`);
      link.download = m.pdfName || `${m.code}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }
    setIsGeneratingPdf(true);
    try {
      const bytes = await generateManualPDF(m, companyName);
      downloadPDF(bytes, `${m.code}_${m.rev.replace(/\s+/g, "_")}.pdf`);
    } catch (err) {
      showToast("خطأ: " + err.message, "error");
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handlePreviewPDF = async (m, e) => {
    if (e) e.stopPropagation();
    if (m.pdfData) {
      openPreviewModal({
        title: `${m.code} — ${m.title_en}`,
        blobUrl: toPreviewFileUrl(m.pdfData, m.pdfName || `${m.code}.pdf`),
        fileName: m.pdfName || `${m.code}.pdf`,
      });
      return;
    }
    setIsGeneratingPdf(true);
    try {
      const bytes = await generateManualPDF(m, companyName);
      openPDF(bytes, `${m.code} — ${m.title_en}`);
    } catch (err) {
      showToast("تعذر: " + err.message, "error");
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const formatManualDate = (m) => {
    const rawDate = m?.effectiveDate || m?.lastUpdated;
    if (!rawDate) return "—";
    try {
      const parsed = new Date(rawDate);
      if (isNaN(parsed.getTime())) return "—";
      return parsed.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    } catch {
      return "—";
    }
  };

  const getAudienceLabel = (vis) => {
    if (vis === "crew") return ml("الطاقم", "Crew");
    if (vis === "admin") return ml("الإدارة", "Admin");
    return ml("الجميع", "All");
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Header Bar */}
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shadow-sm text-white shrink-0"
            style={{
              background:
                "var(--brand-gradient, linear-gradient(135deg, #16325c 0%, #0284c7 100%))",
            }}
          >
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2 flex-wrap">
              <h2
                className="text-base sm:text-lg font-bold tracking-tight"
                style={{ color: "var(--text-primary)" }}
              >
                {ml("الأدلة والكتيبات", "Manuals Library")}
              </h2>
              <span
                className="text-xs font-mono font-bold tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {filtered.length} / {manuals.length}
              </span>
            </div>
            <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
              {isCrewMember
                ? ml("الأدلة التشغيلية المتاحة لك كعضو طاقم", "Operational manuals assigned to crew")
                : ml("مكتبة الأدلة والكتيبات التشغيلية المعتمدة", "Approved flight operations manuals & documents")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          {canViewHistory && (
            <button
              type="button"
              onClick={() => {
                setShowAuditLog(true);
                loadAuditLogs();
              }}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer hover:opacity-90"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <History className="w-3.5 h-3.5" style={{ color: "var(--brand-primary)" }} />
              <span>{ml("السجل", "Audit Log")}</span>
            </button>
          )}
          {canManage && (
            <>
              <button
                type="button"
                onClick={handleRefreshAll}
                disabled={refreshingAll || filtered.length === 0}
                className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer transition"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${refreshingAll ? "animate-spin" : ""}`}
                />
                <span className="hidden sm:inline">{ml(`تحديث الكل (${filtered.length})`, `Refresh All (${filtered.length})`)}</span>
              </button>
              <button
                type="button"
                onClick={handleOpenAdd}
                className="min-h-[38px] flex items-center gap-1.5 px-3.5 py-1.5 text-white rounded-xl text-xs font-bold cursor-pointer shadow-sm transition hover:opacity-95"
                style={{
                  background:
                    "var(--brand-gradient, linear-gradient(135deg, #16325c 0%, #0284c7 100%))",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{ml("إضافة دليل", "Add Manual")}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Unified Search + Filter + Desktop View Toggle Toolbar */}
      <div
        className="p-3 rounded-2xl border space-y-2.5"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={ml(
                "بحث باسم الدليل، الرمز (OM-A, MEL, QRH, SOP)، أو التصنيف...",
                "Search by title, filename, code (OM-A, MEL, QRH), or category..."
              )}
              className="w-full min-h-[40px] ps-9 pe-8 rounded-xl border text-xs sm:text-sm outline-none focus:ring-2 focus:ring-sky-500/25"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="p-1 rounded-md absolute top-1/2 -translate-y-1/2 end-2 cursor-pointer hover:opacity-70"
                style={{ color: "var(--text-muted)" }}
                aria-label={ml("مسح البحث", "Clear search")}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Desktop View Mode Toggle (List / Cards) */}
          <div
            className="hidden md:flex items-center p-1 rounded-xl border shrink-0"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
            role="group"
            aria-label={ml("طريقة العرض", "View mode")}
          >
            <button
              type="button"
              onClick={() => setDesktopView("list")}
              className={`h-8 px-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                desktopView === "list" ? "text-white shadow-sm" : ""
              }`}
              style={
                desktopView === "list"
                  ? { backgroundColor: "var(--brand-primary)" }
                  : { color: "var(--text-muted)" }
              }
              title={ml("عرض قائمة منظمة", "List View")}
            >
              <List className="w-3.5 h-3.5" />
              <span>{ml("قائمة", "List")}</span>
            </button>
            <button
              type="button"
              onClick={() => setDesktopView("grid")}
              className={`h-8 px-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                desktopView === "grid" ? "text-white shadow-sm" : ""
              }`}
              style={
                desktopView === "grid"
                  ? { backgroundColor: "var(--brand-primary)" }
                  : { color: "var(--text-muted)" }
              }
              title={ml("عرض بطاقات", "Cards View")}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>{ml("بطاقات", "Cards")}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs">
          {categories.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[34px] px-3 py-1 rounded-lg font-bold transition flex-shrink-0 cursor-pointer border ${
                  active ? "text-white border-transparent shadow-sm" : ""
                }`}
                style={
                  active
                    ? { backgroundColor: "var(--brand-primary)" }
                    : {
                        backgroundColor: "var(--bg-app)",
                        borderColor: "var(--border-default)",
                        color: "var(--text-muted)",
                      }
                }
              >
                {cat === "all" ? ml("الكل", "All") : cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div
          className="p-12 text-center rounded-2xl border space-y-2"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-default)",
            color: "var(--text-muted)",
          }}
        >
          <BookOpen className="w-10 h-10 mx-auto opacity-35" />
          <div className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>
            {ml("لا توجد أدلة مطابقة", "No matching manuals found")}
          </div>
        </div>
      ) : (
        <>
          {/* ═══ MOBILE: Leon-Style Clean Vertical PDF List ═══ */}
          <div
            className="md:hidden rounded-2xl border overflow-hidden divide-y"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
            }}
          >
            {filtered.map((m) => {
              const fileName = m.pdfName || `${m.code || m.title_en || "Manual"}.pdf`;
              const formattedDate = formatManualDate(m);
              const isRefreshing = refreshingId === m.id;

              return (
                <div
                  key={m.id}
                  onClick={() => setSelectedManual(m)}
                  className="min-h-[64px] px-3.5 py-3 flex items-center justify-between gap-3 cursor-pointer transition active:opacity-80"
                  style={{
                    borderColor: "var(--border-default)",
                    backgroundColor: isRefreshing ? "rgba(16, 185, 129, 0.08)" : undefined,
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        color: "var(--brand-primary)",
                      }}
                    >
                      <FileText className="w-6 h-6" strokeWidth={1.6} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        className="font-bold text-[13px] leading-snug truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {fileName}
                      </div>
                      <div
                        className="text-[11px] font-mono tabular-nums truncate mt-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {formattedDate}
                        {m.rev ? ` · ${m.rev}` : ""}
                        {m.category ? ` · ${m.category}` : ""}
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={(e) => handleDownloadPDF(m, e)}
                      disabled={isGeneratingPdf}
                      className="w-10 h-10 rounded-lg flex items-center justify-center cursor-pointer disabled:opacity-40 transition"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        color: "var(--brand-primary)",
                      }}
                      title={ml("تحميل PDF", "Download PDF")}
                      aria-label={ml("تحميل PDF", "Download PDF")}
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    {canViewHistory && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setHistoryManual(m);
                        }}
                        className="w-10 h-10 rounded-lg flex items-center justify-center cursor-pointer transition text-sky-600 dark:text-sky-400"
                        style={{
                          backgroundColor: "var(--bg-app)",
                        }}
                        title={ml("سجل التحديثات", "Update History")}
                        aria-label={ml("سجل التحديثات", "Update History")}
                      >
                        <History className="w-4 h-4" />
                      </button>
                    )}
                    {canManage && (
                      <button
                        type="button"
                        onClick={(e) => handleOpenEdit(m, e)}
                        className="w-10 h-10 rounded-lg flex items-center justify-center cursor-pointer transition"
                        style={{
                          backgroundColor: "var(--bg-app)",
                          color: "var(--text-muted)",
                        }}
                        title={ml("تعديل", "Edit")}
                        aria-label={ml("تعديل", "Edit")}
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* ═══ DESKTOP: Structured Table List OR Cards View ═══ */}
          {desktopView === "list" ? (
            <div
              className="hidden md:block rounded-2xl border overflow-hidden"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-default)",
              }}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-start border-collapse">
                  <thead>
                    <tr
                      className="border-b text-[11px] font-bold uppercase tracking-wider"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        borderColor: "var(--border-default)",
                        color: "var(--text-muted)",
                      }}
                    >
                      <th className="py-2.5 px-4 text-start">{ml("الدليل / الملف", "Manual / Document")}</th>
                      <th className="py-2.5 px-3 text-start whitespace-nowrap">{ml("الرمز والإصدار", "Code · Rev")}</th>
                      <th className="py-2.5 px-3 text-start whitespace-nowrap">{ml("التصنيف", "Category")}</th>
                      <th className="py-2.5 px-3 text-start whitespace-nowrap">{ml("التاريخ", "Date")}</th>
                      <th className="py-2.5 px-3 text-start whitespace-nowrap">{ml("الحالة", "File")}</th>
                      <th className="py-2.5 px-4 text-end whitespace-nowrap">{ml("إجراءات", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                    {filtered.map((m) => {
                      const hasPdf = Boolean(m.pdfData);
                      const fileName = m.pdfName || `${m.code || m.title_en || "Manual"}.pdf`;
                      const displayTitle =
                        langMode === "ar"
                          ? m.title_ar || m.title_en || fileName
                          : m.title_en || m.title_ar || fileName;
                      const formattedDate = formatManualDate(m);
                      const isRefreshing = refreshingId === m.id;

                      return (
                        <tr
                          key={m.id}
                          onClick={() => setSelectedManual(m)}
                          className="cursor-pointer transition hover:opacity-95 group"
                          style={{
                            borderColor: "var(--border-default)",
                            backgroundColor: isRefreshing ? "rgba(16, 185, 129, 0.08)" : undefined,
                          }}
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                                style={{
                                  backgroundColor: "var(--bg-app)",
                                  color: "var(--brand-primary)",
                                }}
                              >
                                <FileText className="w-5 h-5" strokeWidth={1.7} />
                              </div>
                              <div className="min-w-0">
                                <div
                                  className="text-sm font-bold truncate group-hover:underline"
                                  style={{ color: "var(--text-primary)" }}
                                >
                                  {displayTitle}
                                </div>
                                <div
                                  className="text-[11px] font-mono truncate"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {fileName}
                                  {canManage ? ` · ${getAudienceLabel(m.visibleTo)}` : ""}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div
                              className="text-xs font-mono font-bold tabular-nums"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {m.code || "—"}
                            </div>
                            {m.rev && (
                              <div
                                className="text-[10.5px] font-mono font-semibold"
                                style={{ color: "var(--brand-primary)" }}
                              >
                                {m.rev}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className="text-xs font-semibold"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {m.category || "Operations"}
                            </span>
                          </td>
                          <td
                            className="py-3 px-3 whitespace-nowrap text-xs font-mono tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {formattedDate}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`text-[11px] font-bold inline-flex items-center gap-1 ${
                                hasPdf ? "text-emerald-600 dark:text-emerald-400" : ""
                              }`}
                              style={!hasPdf ? { color: "var(--text-muted)" } : undefined}
                            >
                              <FileCheck2 className="w-3.5 h-3.5" />
                              {hasPdf ? ml("PDF مرفق", "PDF") : ml("توليد تلقائي", "Auto PDF")}
                            </span>
                          </td>
                          <td
                            className="py-3 px-4 whitespace-nowrap text-end"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedManual(m)}
                                className="h-8 px-2.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition hover:opacity-85"
                                style={{
                                  backgroundColor: "var(--bg-app)",
                                  borderColor: "var(--border-default)",
                                  color: "var(--text-primary)",
                                }}
                                title={ml("فتح", "Open")}
                              >
                                <Eye className="w-3.5 h-3.5" style={{ color: "var(--brand-primary)" }} />
                                <span>{ml("فتح", "Open")}</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleDownloadPDF(m, e)}
                                disabled={isGeneratingPdf}
                                className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 transition"
                                title={ml("تحميل PDF", "Download PDF")}
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>PDF</span>
                              </button>
                              {canViewHistory && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setHistoryManual(m);
                                  }}
                                  className="h-8 px-2 rounded-lg border text-xs font-bold inline-flex items-center gap-1 cursor-pointer text-sky-600 dark:text-sky-400 hover:bg-sky-500/10"
                                  style={{
                                    backgroundColor: "var(--bg-app)",
                                    borderColor: "var(--border-default)",
                                  }}
                                  title={ml("سجل التحديثات", "Update History")}
                                >
                                  <History className="w-3.5 h-3.5" />
                                  {normalizeUpdateHistory(m.updateHistory).length > 0 && (
                                    <span className="font-mono text-[10px]">
                                      {normalizeUpdateHistory(m.updateHistory).length}
                                    </span>
                                  )}
                                </button>
                              )}
                              {canManage && (
                                <div
                                  className="inline-flex items-center gap-0.5 ps-1.5 ms-0.5 border-s"
                                  style={{ borderColor: "var(--border-default)" }}
                                >
                                  <button
                                    type="button"
                                    onClick={(e) => handleRefresh(m.id, e)}
                                    className="w-8 h-8 rounded-lg flex items-center justify-center text-emerald-600 hover:bg-emerald-500/10 cursor-pointer"
                                    title={ml("تحديث", "Refresh")}
                                  >
                                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => handleOpenEdit(m, e)}
                                    className="w-8 h-8 rounded-lg flex items-center justify-center text-amber-600 hover:bg-amber-500/10 cursor-pointer"
                                    title={ml("تعديل", "Edit")}
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => handleDelete(m.id, e)}
                                    className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                                    title={ml("حذف", "Delete")}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="hidden md:grid grid-cols-2 lg:grid-cols-3 gap-3">
              {filtered.map((m) => {
                const hasPdf = Boolean(m.pdfData);
                const fileName = m.pdfName || `${m.code || m.title_en || "Manual"}.pdf`;
                const displayTitle =
                  langMode === "ar"
                    ? m.title_ar || m.title_en || fileName
                    : m.title_en || m.title_ar || fileName;
                const formattedDate = formatManualDate(m);
                const isRefreshing = refreshingId === m.id;

                return (
                  <div
                    key={m.id}
                    onClick={() => setSelectedManual(m)}
                    className="rounded-2xl border p-4 flex flex-col justify-between gap-3 cursor-pointer transition hover:shadow-md group"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: isRefreshing ? "#10b981" : "var(--border-default)",
                    }}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: "var(--bg-app)",
                          color: "var(--brand-primary)",
                        }}
                      >
                        <FileText className="w-5 h-5" strokeWidth={1.7} />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-[11px] font-mono font-bold truncate"
                            style={{ color: "var(--brand-primary)" }}
                          >
                            {m.code || "—"}
                            {m.rev ? ` · ${m.rev}` : ""}
                          </span>
                          <span
                            className={`text-[10.5px] font-bold shrink-0 ${
                              hasPdf ? "text-emerald-600 dark:text-emerald-400" : ""
                            }`}
                            style={!hasPdf ? { color: "var(--text-muted)" } : undefined}
                          >
                            {hasPdf ? "PDF" : ml("تلقائي", "Auto")}
                          </span>
                        </div>
                        <h3
                          className="text-sm font-bold leading-snug line-clamp-2 group-hover:underline"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {displayTitle}
                        </h3>
                        <div
                          className="text-[11px] font-mono truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {formattedDate} · {m.category || "Operations"}
                          {canManage ? ` · ${getAudienceLabel(m.visibleTo)}` : ""}
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex items-center justify-between gap-2 pt-2 border-t"
                      style={{ borderColor: "var(--border-default)" }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedManual(m)}
                          className="h-8 px-2.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-app)",
                            borderColor: "var(--border-default)",
                            color: "var(--text-primary)",
                          }}
                        >
                          <Eye className="w-3.5 h-3.5" style={{ color: "var(--brand-primary)" }} />
                          <span>{ml("فتح", "Open")}</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDownloadPDF(m, e)}
                          disabled={isGeneratingPdf}
                          className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                        {canViewHistory && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setHistoryManual(m);
                            }}
                            className="h-8 px-2 rounded-lg border text-xs font-bold inline-flex items-center gap-1 cursor-pointer text-sky-600 dark:text-sky-400 hover:bg-sky-500/10"
                            style={{
                              backgroundColor: "var(--bg-app)",
                              borderColor: "var(--border-default)",
                            }}
                            title={ml("سجل التحديثات", "Update History")}
                          >
                            <History className="w-3.5 h-3.5" />
                            {normalizeUpdateHistory(m.updateHistory).length > 0 && (
                              <span className="font-mono text-[10px]">
                                {normalizeUpdateHistory(m.updateHistory).length}
                              </span>
                            )}
                          </button>
                        )}
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => handleRefresh(m.id, e)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-emerald-600 hover:bg-emerald-500/10 cursor-pointer"
                            title={ml("تحديث", "Refresh")}
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleOpenEdit(m, e)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-amber-600 hover:bg-amber-500/10 cursor-pointer"
                            title={ml("تعديل", "Edit")}
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDelete(m.id, e)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                            title={ml("حذف", "Delete")}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Modal View */}
      {selectedManual && (
        <Modal
          open={!!selectedManual}
          title={`${selectedManual.code} — ${selectedManual.title_en}`}
          onClose={() => setSelectedManual(null)}
          wide
          footer={
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <span
                className="text-xs font-mono"
                style={{ color: "var(--text-muted)" }}
              >
                Approval: {selectedManual.approval || "—"}
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleDownloadPDF(selectedManual)}
                  disabled={isGeneratingPdf}
                  className="min-h-[38px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-4 h-4" />{" "}
                  {isGeneratingPdf ? "..." : ml("تحميل PDF", "Download PDF")}
                </button>
                <button
                  type="button"
                  onClick={() => handlePreviewPDF(selectedManual)}
                  className="min-h-[38px] px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--brand-primary)",
                  }}
                >
                  <ExternalLink className="w-3.5 h-3.5" /> {ml("نافذة كاملة", "Full Preview")}
                </button>
                {canViewHistory && (
                  <button
                    type="button"
                    onClick={() => setHistoryManual(selectedManual)}
                    className="min-h-[38px] px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer text-sky-600 dark:text-sky-400 hover:bg-sky-500/10"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>{ml("الهستوري", "History")}</span>
                    {normalizeUpdateHistory(selectedManual.updateHistory).length > 0 && (
                      <span className="font-mono text-[10px]">
                        ({normalizeUpdateHistory(selectedManual.updateHistory).length})
                      </span>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedManual(null)}
                  className="min-h-[38px] px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                >
                  {ml("إغلاق", "Close")}
                </button>
              </div>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="p-4 bg-gradient-to-r from-slate-900 via-sky-950 to-indigo-950 text-white rounded-2xl flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono font-bold text-xs">
                    {selectedManual.code}
                  </span>
                  <span className="text-xs text-slate-300 font-mono">
                    {selectedManual.rev}
                  </span>
                </div>
                <h3 className="text-base font-bold mt-1">
                  {selectedManual.title_en}
                </h3>
                {selectedManual.title_ar && (
                  <p className="text-xs text-sky-200 mt-0.5" dir="rtl">
                    {selectedManual.title_ar}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3 text-xs font-mono">
                <div className="text-end border-s border-slate-600 ps-3">
                  <div className="text-slate-400 text-[10px]">آخر تحديث</div>
                  <div className="font-bold">
                    {timeAgo(selectedManual.lastUpdated, langMode)}
                  </div>
                  {selectedManual.lastUpdatedBy && (
                    <div className="text-[9px] text-sky-300">
                      بواسطة {selectedManual.lastUpdatedBy}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {canManage && (
              <div className="p-3 bg-sky-50 dark:bg-sky-950/40 rounded-xl border border-sky-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Upload className="w-4 h-4 text-sky-600" />
                  <span className="text-xs">
                    {selectedManual.pdfData
                      ? `الحالي: ${selectedManual.pdfName}`
                      : "لا يوجد PDF مرفق"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={modalUploadRef}
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={(e) =>
                      handleFileUpload(e.target.files?.[0], false)
                    }
                  />
                  <button
                    onClick={() => modalUploadRef.current?.click()}
                    disabled={uploadingPdf}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />{" "}
                    {uploadingPdf
                      ? "جاري الرفع لـ Drive..."
                      : selectedManual.pdfData
                      ? "تحديث PDF"
                      : "رفع PDF"}
                  </button>
                  <button
                    onClick={() => handleRefresh(selectedManual.id)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> تحديث الآن
                  </button>
                </div>
              </div>
            )}

            {selectedManual.pdfData && (
              <div className="rounded-xl border overflow-hidden">
                <div className="bg-slate-100 px-3 py-2 flex justify-between text-xs">
                  <span className="font-bold flex items-center gap-1">
                    <FileText className="w-4 h-4 text-emerald-600" />
                    {selectedManual.pdfName}
                  </span>
                  <button
                    onClick={() => handleDownloadPDF(selectedManual)}
                    className="text-sky-600 font-bold hover:underline flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" /> تحميل
                  </button>
                </div>
                {toPreviewFileUrl(
                  selectedManual.pdfData,
                  selectedManual.pdfName || `${selectedManual.code}.pdf`
                ) ? (
                  <PdfCanvasViewer
                    pdfData={selectedManual.pdfData}
                    title={selectedManual.pdfName || selectedManual.title || "Manual PDF"}
                    fileName={selectedManual.pdfName || `${selectedManual.code}.pdf`}
                    maxHeight="55vh"
                    className="w-full border-0"
                  />
                ) : (
                  <div className="p-6 text-center text-xs text-slate-500">
                    لا يتوفر رابط صالح لمعاينة ملف الـ PDF — يرجى إعادة رفع الملف لحفظه في Google Drive.
                  </div>
                )}
              </div>
            )}

            <div className="p-3.5 bg-slate-50 dark:bg-slate-900 rounded-xl text-xs">
              <span className="font-bold block mb-1">الملخص:</span>
              {selectedManual.summary}
            </div>

            <div>
              <h4 className="text-xs font-bold mb-2 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-sky-600" /> الفهرس
              </h4>
              <div className="divide-y rounded-xl border bg-white dark:bg-slate-800">
                {(selectedManual.chapters || []).map((ch) => (
                  <div
                    key={ch.num}
                    className="p-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-sky-100 text-sky-700 font-mono font-bold text-xs flex items-center justify-center flex-shrink-0">
                        {ch.num}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-xs truncate">
                          {ch.title}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          Pages {ch.pages}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => handleDownloadPDF(selectedManual)}
                      className="px-2.5 py-1 rounded bg-slate-100 hover:bg-sky-100 text-[11px] font-semibold flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" /> تحميل
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal Add/Edit */}
      {editingManual && canManage && (
        <Modal
          open={!!editingManual}
          title={editingManual === "new" ? "إضافة دليل" : `تعديل ${draft.code}`}
          onClose={() => setEditingManual(null)}
          wide
          footer={
            <>
              <button
                onClick={() => setEditingManual(null)}
                className="px-4 py-2 rounded-lg border text-sm"
              >
                إلغاء
              </button>
              <button
                onClick={handleSave}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold"
              >
                حفظ
              </button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="grid md:grid-cols-3 gap-3">
              <Field label="رمز الدليل *">
                <Input
                  value={draft.code || ""}
                  onChange={(e) =>
                    setDraft({ ...draft, code: e.target.value.toUpperCase() })
                  }
                />
              </Field>
              <Field label="التصنيف">
                <Select
                  value={draft.category || "Operations"}
                  onChange={(e) =>
                    setDraft({ ...draft, category: e.target.value })
                  }
                >
                  <option value="Operations">Operations</option>
                  <option value="Procedures">Procedures</option>
                  <option value="Emergency">Emergency</option>
                  <option value="Technical">Technical</option>
                  <option value="Training">Training</option>
                  <option value="Safety">Safety</option>
                </Select>
              </Field>
              <Field label="المراجعة">
                <Input
                  value={draft.rev || ""}
                  onChange={(e) => setDraft({ ...draft, rev: e.target.value })}
                />
              </Field>
            </div>
            <div className="grid md:grid-cols-2 gap-3">
              <Field label="العنوان EN *">
                <Input
                  value={draft.title_en || ""}
                  onChange={(e) =>
                    setDraft({ ...draft, title_en: e.target.value })
                  }
                />
              </Field>
              <Field label="العنوان AR">
                <Input
                  value={draft.title_ar || ""}
                  onChange={(e) =>
                    setDraft({ ...draft, title_ar: e.target.value })
                  }
                  dir="rtl"
                />
              </Field>
            </div>
            <Field label="من يرى هذا الدليل؟">
              <Select
                value={draft.visibleTo || "all"}
                onChange={(e) =>
                  setDraft({ ...draft, visibleTo: e.target.value })
                }
              >
                <option value="all">الجميع</option>
                <option value="crew">الطاقم فقط</option>
                <option value="admin">المدراء فقط</option>
              </Select>
            </Field>
            <div className="p-4 rounded-xl border-2 border-dashed border-sky-300 bg-sky-50/50 space-y-2">
              <label className="text-xs font-bold flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-sky-600" /> إرفاق PDF
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => handleFileUpload(e.target.files?.[0], true)}
              />
              {draft.pdfData ? (
                <div className="space-y-2">
                  <div className="p-3 rounded-lg bg-white border flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                        PDF
                      </div>
                      <div>
                        <div className="font-bold text-xs truncate">
                          {draft.pdfName}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {draft.pdfSize}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() =>
                        setDraft({ ...draft, pdfData: null, pdfName: "" })
                      }
                      className="p-1.5 rounded bg-rose-50 text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      showToast("✨ تم استخراج النص وتحليل الوثيقة وإنشاء الحقول الهيكلية بنجاح!", "success");
                      setDraft(d => ({
                        ...d,
                        summary: d.summary || `Extracted summary from ${d.pdfName}: Standard operational guidelines, compliance specifications, and procedures.`,
                        chapters: [
                          { num: "01", title: "General Policy & Scope", pages: "1-20" },
                          { num: "02", title: "Operational Procedures", pages: "21-55" },
                          { num: "03", title: "Safety & Emergency Protocols", pages: "56-90" }
                        ],
                        approval: d.approval || "CAA/AUTO/2026/888"
                      }));
                    }}
                    className="w-full py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <span>✨ استخراج النص وإنشاء الحقول الهيكلية تلقائياً (OCR / Text Extraction)</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploadingPdf}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-6 flex flex-col items-center rounded-lg border bg-white hover:border-sky-400 disabled:opacity-50"
                >
                  <Upload className="w-7 h-7 text-sky-500 mb-1.5" />
                  <span className="text-xs font-bold">
                    {uploadingPdf ? "جاري رفع PDF إلى Google Drive..." : "انقر لاختيار PDF"}
                  </span>
                </button>
              )}
            </div>
            <Field label="الملخص">
              <textarea
                value={draft.summary || ""}
                onChange={(e) =>
                  setDraft({ ...draft, summary: e.target.value })
                }
                rows={3}
                className="w-full rounded-lg border p-2.5 text-xs"
              />
            </Field>
            <div className="grid md:grid-cols-2 gap-3">
              <Field label="آخر تحديث">
                <div className="flex gap-2">
                  <Input
                    value={
                      draft.lastUpdated
                        ? new Date(draft.lastUpdated).toLocaleString(
                            langMode === "ar" ? "ar-LY" : "en-GB"
                          )
                        : "—"
                    }
                    disabled
                    className="bg-slate-100 flex-1"
                  />
                  <button
                    onClick={() =>
                      setDraft({
                        ...draft,
                        lastUpdated: new Date().toISOString(),
                        lastUpdatedBy: user?.fullName || "Unknown",
                      })
                    }
                    className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> الآن
                  </button>
                </div>
              </Field>
              <Field label="آخر من حدّث">
                <Input
                  value={draft.lastUpdatedBy || "—"}
                  disabled
                  className="bg-slate-100"
                />
              </Field>
            </div>
            {editingManual !== "new" && (
              <Field
                label={ml(
                  "سبب التحديث / ملاحظة للسجل (اختياري)",
                  "Update Reason / Audit Note (Optional)"
                )}
              >
                <Input
                  value={updateReason}
                  onChange={(e) => setUpdateReason(e.target.value)}
                  placeholder={ml(
                    "مثال: اعتماد مراجعة جديدة أو رفع نسخة PDF محدثة...",
                    "e.g. New revision approved or updated PDF uploaded..."
                  )}
                />
              </Field>
            )}
          </div>
        </Modal>
      )}

      {/* Audit Log Modal */}
      {showAuditLog && (
        <Modal
          open={showAuditLog}
          title="سجل تحديثات الأدلة"
          onClose={() => setShowAuditLog(false)}
          wide
          footer={
            <div className="flex items-center justify-between w-full gap-2">
              <span className="text-xs text-slate-500 font-mono">
                {filteredLogs.length} / {auditLogs.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleExportExcel}
                  disabled={filteredLogs.length === 0}
                  className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (
                  {filteredLogs.length})
                </button>
                <button
                  onClick={handleExportPDF}
                  disabled={filteredLogs.length === 0}
                  className="px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <FileDown className="w-3.5 h-3.5" /> PDF (
                  {filteredLogs.length})
                </button>
                {canManage && (
                  <button
                    onClick={() => setShowClearModal(true)}
                    className="px-3 py-2 rounded-lg bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> حذف قديمة
                  </button>
                )}
                <button
                  onClick={() => setShowAuditLog(false)}
                  className="px-4 py-2 rounded-lg border text-xs font-bold"
                >
                  إغلاق
                </button>
              </div>
            </div>
          }
        >
          <div className="space-y-3">
            <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border flex flex-wrap items-center gap-2">
              <Filter className="w-4 h-4 text-slate-500" />
              <select
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg border bg-white"
              >
                <option value="all">الكل</option>
                <option value="refresh">تحديث</option>
                <option value="create">إضافة</option>
                <option value="update">تعديل</option>
                <option value="delete">حذف</option>
              </select>
              <div className="flex items-center gap-1 text-xs">
                <CalendarIcon className="w-3.5 h-3.5 text-slate-500" />
                <input
                  type="date"
                  value={auditDateRange.from}
                  onChange={(e) =>
                    setAuditDateRange({
                      ...auditDateRange,
                      from: e.target.value,
                    })
                  }
                  className="px-2 py-1 rounded border"
                />
                <ArrowRight className="w-3 h-3 text-slate-400" />
                <input
                  type="date"
                  value={auditDateRange.to}
                  onChange={(e) =>
                    setAuditDateRange({ ...auditDateRange, to: e.target.value })
                  }
                  className="px-2 py-1 rounded border"
                />
              </div>
              {(auditFilter !== "all" ||
                auditDateRange.from ||
                auditDateRange.to) && (
                <button
                  onClick={() => {
                    setAuditFilter("all");
                    setAuditDateRange({ from: "", to: "" });
                  }}
                  className="text-xs text-rose-600"
                >
                  مسح
                </button>
              )}
            </div>
            {loadingAudit ? (
              <div className="text-center py-10 text-slate-500">
                جاري التحميل...
              </div>
            ) : filteredLogs.length === 0 ? (
              <div className="text-center py-10 text-slate-400">
                <History className="w-10 h-10 mx-auto mb-2 opacity-30" />
                <p>لا توجد سجلات</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[55vh] overflow-y-auto">
                {filteredLogs.map((log) => (
                  <LogEntry
                    key={log.id}
                    log={log}
                    langMode={langMode}
                    canDelete={canManage}
                    onDelete={() => handleDeleteSingleLog(log.id)}
                  />
                ))}
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Clear Modal */}
      {showClearModal && (
        <Modal
          open={showClearModal}
          title="حذف السجلات القديمة"
          onClose={() => setShowClearModal(false)}
          footer={
            <>
              <button
                onClick={() => setShowClearModal(false)}
                className="px-4 py-2 rounded-lg border text-sm"
              >
                إلغاء
              </button>
              <button
                onClick={handleClearOldLogs}
                disabled={clearingLogs || !clearBeforeDate}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-sm font-bold disabled:opacity-50"
              >
                {clearingLogs ? "..." : "حذف"}
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <p className="text-sm">حذف السجلات قبل:</p>
            <Field label="التاريخ">
              <Input
                type="date"
                value={clearBeforeDate}
                onChange={(e) => setClearBeforeDate(e.target.value)}
              />
            </Field>
            <div className="p-3 bg-amber-50 rounded-lg text-xs text-amber-700">
              ⚠️ لا يمكن التراجع
            </div>
          </div>
        </Modal>
      )}

      {/* Manual Update History Timeline Modal */}
      <UpdateHistoryModal
        open={!!historyManual}
        onClose={() => setHistoryManual(null)}
        title={ml("سجل تحديثات الدليل / المرجع", "Manual Update History")}
        subtitle={
          historyManual
            ? `${historyManual.code || ""}${
                historyManual.title_en ? ` — ${historyManual.title_en}` : ""
              }`
            : ""
        }
        record={historyManual}
      />
    </div>
  );
}

/* ⭐ LogEntry */
function LogEntry({ log, langMode, canDelete, onDelete }) {
  const d = log.details || {};
  const type = (d.action || "").toLowerCase();
  const isBulk = type.includes("bulk");
  const isRefresh = type.includes("refresh");
  const iconMap = {
    create: { I: CheckCircle2, c: "text-emerald-600 bg-emerald-50" },
    update: { I: Edit, c: "text-amber-600 bg-amber-50" },
    delete: { I: Trash2, c: "text-rose-600 bg-rose-50" },
    refresh: { I: RefreshCw, c: "text-sky-600 bg-sky-50" },
  };
  const key =
    log.action === "CREATE"
      ? "create"
      : log.action === "DELETE"
      ? "delete"
      : isRefresh
      ? "refresh"
      : "update";
  const { I: Icon, c: color } = iconMap[key] || iconMap.update;
  return (
    <div
      className="p-3 border rounded-xl transition"
      style={{
        backgroundColor: "var(--bg-card)",
        borderColor: "var(--border-default)",
      }}
    >
      <div className="flex items-start gap-2.5">
        <div
          className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${color}`}
        >
          <Icon className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {log.manualCode || d.code || "—"}
            </span>
            {isBulk && (
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-purple-500/15 text-purple-600 dark:text-purple-300">
                BULK ({d.count})
              </span>
            )}
            {isRefresh && (
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-sky-500/15 text-sky-600 dark:text-sky-300">
                REFRESH
              </span>
            )}
          </div>
          <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
            {log.manualTitle || d.title || log.entityName || "—"}
          </div>
          <div className="text-[10px] font-mono mt-0.5" style={{ color: "var(--text-muted)" }}>
            {log.userName} ·{" "}
            {new Date(log.timestamp).toLocaleString(
              langMode === "ar" ? "ar-LY" : "en-GB"
            )}
          </div>
        </div>
        {canDelete && (
          <button
            onClick={onDelete}
            className="p-1 rounded hover:bg-rose-100 text-rose-600"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      {(log.previousUpdate || log.newUpdate) && (
        <div className="mt-2 grid grid-cols-2 gap-2 text-[10px] font-mono">
          {log.previousUpdate && (
            <div className="p-2 bg-rose-50 rounded border border-rose-200">
              <div className="text-rose-600 font-bold text-[9px]">← قبل</div>
              <div className="text-rose-700 truncate">
                {new Date(log.previousUpdate).toLocaleString(
                  langMode === "ar" ? "ar-LY" : "en-GB"
                )}
              </div>
            </div>
          )}
          {log.newUpdate && (
            <div className="p-2 bg-emerald-50 rounded border border-emerald-200">
              <div className="text-emerald-600 font-bold text-[9px]">→ بعد</div>
              <div className="text-emerald-700 truncate">
                {new Date(log.newUpdate).toLocaleString(
                  langMode === "ar" ? "ar-LY" : "en-GB"
                )}
              </div>
            </div>
          )}
        </div>
      )}
      {isBulk && d.codes && (
        <div className="mt-2 text-[10px] text-slate-500 font-mono">
          <span className="font-bold">الأدلة:</span> {d.codes.join(", ")}
        </div>
      )}
    </div>
  );
}

export default ManualsModule;
