/* ═══════════════════════════════════════════════════════════
 * TOP MANAGEMENT & GENERAL MANAGER EXECUTIVE SUITE
 * الإدارة العليا والمدير العام — منظومة القرارات والرقابة التنفيذية
 * Features:
 * 1. GM Executive Command & Pending Approvals (Exec Decisions + Leave Bridge)
 * 2. General Manager Directives & Official Circulars (Broadcast & Ack)
 * 3. Strategic KPI Scorecard vs Live Actuals + Executive PDF Report
 * 4. Board Memos & Executive Meeting Resolutions
 * 5. Dedicated Executive Dashboard (Configured via Settings scope: "top_management")
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Crown,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  Target,
  TrendingUp,
  Plane,
  ShieldCheck,
  Users,
  Briefcase,
  Send,
  Plus,
  Trash2,
  Printer,
  LayoutDashboard,
  Megaphone,
  Award,
  AlertTriangle,
  Building2,
  Calendar,
  Edit3,
  Check,
  ArrowUpRight,
  Layers,
  X,
} from "lucide-react";
import { jsPDF } from "jspdf";

import { useBiText, useLangMode, useAuth } from "../contexts";
import { can as checkPerm } from "../config/permissions";
import {
  topManagementAPI,
  leaveAPI,
  salesAPI,
  qualityAuditsAPI,
  readSheetCache,
} from "../api";
import { showToast, confirmAction } from "../utils/dialog";
import { todayISO, safeArray, daysUntil } from "../utils/helpers";
import { EmbeddedSectionDashboard } from "../dashboard/EmbeddedSectionDashboard";

const PRIORITIES = [
  { id: "urgent", ar: "عاجل جداً", en: "Urgent", badge: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30" },
  { id: "high", ar: "أولوية عالية", en: "High", badge: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30" },
  { id: "normal", ar: "اعتيادي", en: "Normal", badge: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30" },
];

const APPROVAL_CATEGORIES = [
  { id: "Charter Commercial", ar: "تجاري ومبيعات", en: "Charter Commercial" },
  { id: "Fleet & CAMO", ar: "الأسطول والصلاحية (CAMO)", en: "Fleet & CAMO" },
  { id: "Crew & Operations", ar: "الطاقم والعمليات", en: "Crew & Operations" },
  { id: "Finance & Budget", ar: "المالية والميزانية", en: "Finance & Budget" },
  { id: "Policy & Safety", ar: "السياسات والسلامة", en: "Policy & Safety" },
];

const DEPARTMENTS_LIST = [
  { id: "All Departments", ar: "كافة الأقسام", en: "All Departments" },
  { id: "Flight Operations", ar: "العمليات الجوية", en: "Flight Operations" },
  { id: "Sales & Charter", ar: "المبيعات والرحلات العارضة", en: "Sales & Charter" },
  { id: "CAMO & Maintenance", ar: "الصلاحية والصيانة (CAMO)", en: "CAMO & Maintenance" },
  { id: "Crew & Training", ar: "الأطقم والتدريب", en: "Crew & Training" },
  { id: "Quality & Safety", ar: "الجودة والسلامة", en: "Quality & Safety" },
  { id: "Permits & Catering", ar: "التصاريح والتموين", en: "Permits & Catering" },
];

function pdfAscii(v) {
  return String(v ?? "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function TopManagementModule({
  flights = [],
  crew = [],
  fleet = [],
  camoList = [],
  melList = [],
  users = [],
  roles = [],
  leave = [],
  setLeave,
  roster = [],
  standby = [],
  training = [],
  auditLogs = [],
  loginHistory = [],
  settings = {},
  syncStatus,
  onRefresh,
  setTab,
  setSyncStatus,
  initialSubTab = "executive",
}) {
  const { user } = useAuth();
  const lbl = useBiText();
  const langMode = useLangMode();
  const isRtl = langMode !== "en";

  const canViewDash = checkPerm(user, "top_management.dashboard_view") || checkPerm(user, "top_management.view");
  const canManageApprovals = checkPerm(user, "top_management.approvals_manage");
  const canApproveLeave = canManageApprovals || checkPerm(user, "leave.approve");
  const canManageDirectives = checkPerm(user, "top_management.directives_manage");
  const canManageTargets = checkPerm(user, "top_management.targets_manage");

  const [subTab, setSubTab] = useState(
    ["executive", "directives", "targets", "memos", "dashboard"].includes(initialSubTab)
      ? initialSubTab
      : "executive"
  );

  const [topData, setTopData] = useState(() => {
    const c = readSheetCache("TopManagementData", null);
    return c && typeof c === "object" && Array.isArray(c.directives)
      ? c
      : { directives: [], approvals: [], strategicTargets: [], boardMemos: [] };
  });

  const [salesData, setSalesData] = useState(() => {
    const c = readSheetCache("SalesData", null);
    return c && typeof c === "object" ? c : { trips: [], contracts: [], quotes: [], clients: [], emptyLegs: [] };
  });

  const [auditsList, setAuditsList] = useState(() => readSheetCache("QualityAudits", []) || []);
  const [approvalFilter, setApprovalFilter] = useState("Pending");

  // Composers / Modals
  const [showApprovalForm, setShowApprovalForm] = useState(false);
  const [newApproval, setNewApproval] = useState({
    category: "Charter Commercial",
    title: "",
    titleAr: "",
    department: "Sales & Charter",
    impact: "",
    priority: "high",
  });

  const [showDirectiveForm, setShowDirectiveForm] = useState(false);
  const [newDirective, setNewDirective] = useState({
    title: "",
    titleAr: "",
    department: "All Departments",
    priority: "urgent",
    deadline: todayISO(),
    body: "",
  });

  const [showMemoForm, setShowMemoForm] = useState(false);
  const [newMemo, setNewMemo] = useState({
    title: "",
    titleAr: "",
    meetingDate: todayISO(),
    owner: user?.fullName || "General Manager",
    status: "Scheduled",
    summary: "",
  });

  const [editingTargetId, setEditingTargetId] = useState(null);
  const [targetEditVal, setTargetEditVal] = useState("");
  const [decisionNoteMap, setDecisionNoteMap] = useState({});

  const loadAllExecutiveData = useCallback(async () => {
    try {
      const [tm, sl, qa] = await Promise.all([
        topManagementAPI.getData().catch(() => null),
        salesAPI.getSalesData().catch(() => null),
        qualityAuditsAPI.list().catch(() => null),
      ]);
      if (tm && typeof tm === "object") setTopData(tm);
      if (sl && typeof sl === "object") setSalesData(sl);
      if (Array.isArray(qa)) setAuditsList(qa);
    } catch {}
  }, []);

  useEffect(() => {
    loadAllExecutiveData();
    const onTmUpdate = (e) => {
      if (e?.detail && typeof e.detail === "object") setTopData(e.detail);
    };
    window.addEventListener("aeroops:top-management-updated", onTmUpdate);
    return () => window.removeEventListener("aeroops:top-management-updated", onTmUpdate);
  }, [loadAllExecutiveData]);

  const persistTopData = async (nextData) => {
    setTopData(nextData);
    setSyncStatus?.("syncing");
    await topManagementAPI.saveData(nextData);
    setSyncStatus?.("synced");
  };

  /* ═══ Live Cross-Company Executive Metrics ═══ */
  const metrics = useMemo(() => {
    const today = todayISO();
    const safeFlights = safeArray(flights);
    const todayFlights = safeFlights.filter((f) => String(f.std || "").slice(0, 10) === today);
    const activeInFlight = safeFlights.filter((f) =>
      ["ENROUTE", "IN_FLIGHT", "DEPARTED", "BOARDING"].includes(String(f.status || "").toUpperCase())
    ).length;

    const completedWithActual = safeFlights.filter((f) => f.actual?.std && f.std);
    const onTimeFlights = completedWithActual.filter((f) => {
      const diffMin = (new Date(f.actual.std).getTime() - new Date(f.std).getTime()) / 60000;
      return diffMin <= 15;
    });
    const otpPct =
      completedWithActual.length > 0
        ? Math.round((onTimeFlights.length / completedWithActual.length) * 100)
        : 97;

    const safeFleet = safeArray(fleet);
    const airworthyFleet = safeFleet.filter(
      (f) => String(f.status || "AIRWORTHY").toUpperCase() === "AIRWORTHY"
    ).length;
    const fleetPct = safeFleet.length > 0 ? Math.round((airworthyFleet / safeFleet.length) * 100) : 100;
    const openMels = safeArray(melList).filter((m) =>
      ["OPEN", "DEFERRED"].includes(String(m.status || "OPEN").toUpperCase())
    ).length;

    const safeSalesTrips = safeArray(salesData.trips);
    const pipelineRev = safeSalesTrips
      .filter((tr) => tr.status !== "cancelled")
      .reduce((s, tr) => s + (Number(tr.price) || 0), 0);
    const collectedRev = safeArray(salesData.contracts)
      .filter((c) => c.status === "Paid")
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);

    const pendingLeaves = safeArray(leave).filter(
      (l) => String(l.status || "pending").toLowerCase() === "pending"
    );
    const pendingExecApprovals = safeArray(topData.approvals).filter((a) => a.status === "Pending");

    const safeAudits = safeArray(auditsList);
    const closedAudits = safeAudits.filter((a) =>
      ["CLOSED", "RESOLVED", "COMPLETED"].includes(String(a.status || "").toUpperCase())
    ).length;
    const capaPct =
      safeAudits.length > 0 ? Math.round((closedAudits / safeAudits.length) * 100) : 95;
    const openFindings = safeAudits.length - closedAudits;

    const expiringTraining = safeArray(training).filter((tr) => {
      if (!tr.expiryDate) return false;
      const d = daysUntil(tr.expiryDate);
      return d !== null && d <= 30;
    }).length;

    return {
      totalFlights: safeFlights.length,
      todayFlights: todayFlights.length,
      activeInFlight,
      otpPct,
      totalFleet: safeFleet.length,
      airworthyFleet,
      fleetPct,
      openMels,
      totalCrew: safeArray(crew).length,
      standbyCount: safeArray(standby).length,
      pipelineRev,
      collectedRev,
      confirmedCharters: safeSalesTrips.filter((x) =>
        ["confirmed", "contracted", "dispatched"].includes(x.status)
      ).length,
      pendingLeaves,
      pendingExecApprovals,
      totalPendingQueue: pendingLeaves.length + pendingExecApprovals.length,
      capaPct,
      openFindings,
      expiringTraining,
      activeDirectivesCount: safeArray(topData.directives).filter((d) => d.status === "Active").length,
    };
  }, [flights, fleet, melList, salesData, leave, topData, auditsList, crew, standby, training]);

  /* ═══ Handlers: Approvals ═══ */
  const handleCreateApproval = async (e) => {
    e.preventDefault();
    if (!newApproval.title.trim() && !newApproval.titleAr.trim()) {
      showToast(lbl("يرجى كتابة عنوان الطلب", "Please enter a request title"), "warning");
      return;
    }
    const item = {
      id: `APR-${Date.now().toString().slice(-6)}`,
      category: newApproval.category,
      title: newApproval.title.trim() || newApproval.titleAr.trim(),
      titleAr: newApproval.titleAr.trim() || newApproval.title.trim(),
      requestedBy: user?.fullName || user?.username || "Management",
      department: newApproval.department,
      impact: newApproval.impact.trim() || lbl("مراجعة تنفيذية", "Executive Review"),
      priority: newApproval.priority,
      status: "Pending",
      createdAt: todayISO(),
      decisionNotes: "",
      decidedBy: "",
      decidedAt: "",
    };
    await persistTopData({
      ...topData,
      approvals: [item, ...safeArray(topData.approvals)],
    });
    setNewApproval({
      category: "Charter Commercial",
      title: "",
      titleAr: "",
      department: "Sales & Charter",
      impact: "",
      priority: "high",
    });
    setShowApprovalForm(false);
    showToast(lbl("تمت إضافة طلب الاعتماد لقائمة المدير العام", "Request added to GM approvals queue"), "success");
  };

  const handleDecideApproval = async (item, nextStatus) => {
    if (!canManageApprovals) return;
    const note = decisionNoteMap[item.id] || "";
    const updated = safeArray(topData.approvals).map((a) =>
      a.id === item.id
        ? {
            ...a,
            status: nextStatus,
            decisionNotes: note || (nextStatus === "Approved" ? "Approved by Top Management" : "Declined by Top Management"),
            decidedBy: user?.fullName || user?.username || "General Manager",
            decidedAt: todayISO(),
          }
        : a
    );
    await persistTopData({ ...topData, approvals: updated });
    showToast(
      nextStatus === "Approved"
        ? lbl("تم اعتماد القرار التنفيذي", "Executive decision approved")
        : lbl("تم رفض الطلب", "Executive request rejected"),
      nextStatus === "Approved" ? "success" : "info"
    );
  };

  const handleDeleteApproval = async (id) => {
    if (!canManageApprovals) return;
    if (!(await confirmAction(lbl("حذف سجل الطلب التنفيذي؟", "Delete this executive request?")))) return;
    await persistTopData({
      ...topData,
      approvals: safeArray(topData.approvals).filter((a) => a.id !== id),
    });
  };

  const handleDecideLeave = async (leaveItem, nextStatus) => {
    if (!canApproveLeave || !leaveItem?.id) return;
    try {
      setSyncStatus?.("syncing");
      const updatedObj = {
        ...leaveItem,
        status: nextStatus,
        approvedBy: user?.fullName || user?.username || "General Manager",
        approvedAt: new Date().toISOString(),
      };
      await leaveAPI.update(leaveItem.id, updatedObj);
      if (typeof setLeave === "function") {
        setLeave((prev) =>
          safeArray(prev).map((l) => (String(l.id) === String(leaveItem.id) ? updatedObj : l))
        );
      }
      setSyncStatus?.("synced");
      showToast(
        nextStatus === "approved"
          ? lbl(`تمت الموافقة على إجازة ${leaveItem.crewName}`, `Approved leave for ${leaveItem.crewName}`)
          : lbl(`تم رفض إجازة ${leaveItem.crewName}`, `Rejected leave for ${leaveItem.crewName}`),
        nextStatus === "approved" ? "success" : "info"
      );
    } catch (e) {
      setSyncStatus?.("error");
      showToast(lbl("تعذر تحديث طلب الإجازة: ", "Failed to update leave: ") + (e?.message || ""), "error");
    }
  };

  /* ═══ Handlers: Directives ═══ */
  const handleCreateDirective = async (e) => {
    e.preventDefault();
    if (!canManageDirectives) return;
    if (!newDirective.titleAr.trim() && !newDirective.title.trim()) {
      showToast(lbl("يرجى إدخال عنوان التوجيه", "Please enter directive title"), "warning");
      return;
    }
    const item = {
      id: `DIR-${Date.now().toString().slice(-6)}`,
      title: newDirective.title.trim() || newDirective.titleAr.trim(),
      titleAr: newDirective.titleAr.trim() || newDirective.title.trim(),
      department: newDirective.department,
      priority: newDirective.priority,
      issuedBy: user?.fullName || "General Manager",
      issuedAt: todayISO(),
      deadline: newDirective.deadline || todayISO(),
      status: "Active",
      body: newDirective.body.trim(),
      acknowledgedBy: [],
    };
    await persistTopData({
      ...topData,
      directives: [item, ...safeArray(topData.directives)],
    });
    setNewDirective({
      title: "",
      titleAr: "",
      department: "All Departments",
      priority: "urgent",
      deadline: todayISO(),
      body: "",
    });
    setShowDirectiveForm(false);
    showToast(lbl("تم إصدار تعميم المدير العام بنجاح", "GM Directive issued successfully"), "success");
  };

  const handleAcknowledgeDirective = async (dir) => {
    const actor = user?.fullName || user?.username || "Executive";
    const existing = safeArray(dir.acknowledgedBy);
    if (existing.includes(actor)) return;
    const nextDirs = safeArray(topData.directives).map((d) =>
      d.id === dir.id ? { ...d, acknowledgedBy: [...existing, actor] } : d
    );
    await persistTopData({ ...topData, directives: nextDirs });
    showToast(lbl("تم تأكيد الاطلاع على التوجيه", "Directive acknowledged"), "success");
  };

  const handleToggleDirectiveStatus = async (dir) => {
    if (!canManageDirectives) return;
    const nextStatus = dir.status === "Active" ? "Completed" : "Active";
    const nextDirs = safeArray(topData.directives).map((d) =>
      d.id === dir.id ? { ...d, status: nextStatus } : d
    );
    await persistTopData({ ...topData, directives: nextDirs });
  };

  const handleDeleteDirective = async (id) => {
    if (!canManageDirectives) return;
    if (!(await confirmAction(lbl("حذف هذا التوجيه الإداري؟", "Delete this executive directive?")))) return;
    await persistTopData({
      ...topData,
      directives: safeArray(topData.directives).filter((d) => d.id !== id),
    });
  };

  /* ═══ Handlers: Strategic Targets & Memos ═══ */
  const handleSaveTargetValue = async (tgt) => {
    if (!canManageTargets) return;
    const num = Number(targetEditVal);
    if (isNaN(num) || num <= 0) {
      showToast(lbl("أدخل قيمة صحيحة أكبر من صفر", "Enter a valid positive number"), "warning");
      return;
    }
    const nextTargets = safeArray(topData.strategicTargets).map((item) =>
      item.id === tgt.id ? { ...item, targetValue: num } : item
    );
    await persistTopData({ ...topData, strategicTargets: nextTargets });
    setEditingTargetId(null);
    showToast(lbl("تم تحديث المستهدف الاستراتيجي", "Strategic target updated"), "success");
  };

  const handleCreateMemo = async (e) => {
    e.preventDefault();
    if (!canManageTargets) return;
    if (!newMemo.titleAr.trim() && !newMemo.title.trim()) {
      showToast(lbl("أدخل عنوان المذكرة", "Please enter memo title"), "warning");
      return;
    }
    const memo = {
      id: `MEM-${Date.now().toString().slice(-6)}`,
      title: newMemo.title.trim() || newMemo.titleAr.trim(),
      titleAr: newMemo.titleAr.trim() || newMemo.title.trim(),
      meetingDate: newMemo.meetingDate || todayISO(),
      owner: newMemo.owner.trim() || "General Manager",
      status: newMemo.status || "Scheduled",
      summary: newMemo.summary.trim(),
    };
    await persistTopData({
      ...topData,
      boardMemos: [memo, ...safeArray(topData.boardMemos)],
    });
    setNewMemo({
      title: "",
      titleAr: "",
      meetingDate: todayISO(),
      owner: user?.fullName || "General Manager",
      status: "Scheduled",
      summary: "",
    });
    setShowMemoForm(false);
    showToast(lbl("تمت إضافة مذكرة الإدارة بنجاح", "Board memo added"), "success");
  };

  const handleCycleMemoStatus = async (memo) => {
    if (!canManageTargets) return;
    const order = ["Scheduled", "In Progress", "Resolved"];
    const next = order[(order.indexOf(memo.status) + 1) % order.length];
    const nextMemos = safeArray(topData.boardMemos).map((m) =>
      m.id === memo.id ? { ...m, status: next } : m
    );
    await persistTopData({ ...topData, boardMemos: nextMemos });
  };

  const handleDeleteMemo = async (id) => {
    if (!canManageTargets) return;
    if (!(await confirmAction(lbl("حذف المذكرة؟", "Delete memo?")))) return;
    await persistTopData({
      ...topData,
      boardMemos: safeArray(topData.boardMemos).filter((m) => m.id !== id),
    });
  };

  /* ═══ Official Executive Board Report PDF ═══ */
  const handleExportExecutivePdf = () => {
    try {
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const opCode = pdfAscii(settings?.operatorCode || "AEROOPS");
      const companyName = pdfAscii(settings?.companyName || "Executive Aviation");

      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 210, 32, "F");
      doc.setTextColor(251, 191, 36);
      doc.setFontSize(16);
      doc.text(`${opCode} — TOP MANAGEMENT & GENERAL MANAGER BRIEF`, 14, 14);
      doc.setTextColor(226, 232, 240);
      doc.setFontSize(9.5);
      doc.text(
        `${companyName} | Generated: ${todayISO()} UTC | By: ${pdfAscii(user?.fullName || user?.username || "GM")}`,
        14,
        23
      );

      let y = 44;
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(12);
      doc.text("1. ENTERPRISE LIVE KPI SUMMARY", 14, y);
      y += 7;
      doc.setFontSize(10);
      const lines = [
        `Flight Operations: ${metrics.totalFlights} total sectors | ${metrics.todayFlights} today | OTP: ${metrics.otpPct}%`,
        `Fleet Airworthiness: ${metrics.airworthyFleet}/${metrics.totalFleet} airworthy (${metrics.fleetPct}%) | Open MEL: ${metrics.openMels}`,
        `Commercial Sales: Pipeline $${metrics.pipelineRev.toLocaleString()} | Collected $${metrics.collectedRev.toLocaleString()} | Charters: ${metrics.confirmedCharters}`,
        `Crew & Training: ${metrics.totalCrew} crew members | Standby: ${metrics.standbyCount} | Expiring Certs (30d): ${metrics.expiringTraining}`,
        `Quality & Approvals: CAPA Closure ${metrics.capaPct}% (${metrics.openFindings} open) | Pending GM Queue: ${metrics.totalPendingQueue}`,
      ];
      lines.forEach((ln) => {
        doc.text(ln, 16, y);
        y += 6;
      });

      y += 6;
      doc.setFontSize(12);
      doc.text("2. ACTIVE GM DIRECTIVES & CIRCULARS", 14, y);
      y += 7;
      doc.setFontSize(9.5);
      safeArray(topData.directives)
        .slice(0, 8)
        .forEach((d, idx) => {
          doc.text(
            `${idx + 1}. [${pdfAscii(d.priority).toUpperCase()}] ${pdfAscii(d.title)} (${pdfAscii(d.department)}) - ${pdfAscii(d.status)}`,
            16,
            y
          );
          y += 5.5;
          if (y > 265) {
            doc.addPage();
            y = 20;
          }
        });

      y += 6;
      doc.setFontSize(12);
      doc.text("3. EXECUTIVE APPROVALS LOG", 14, y);
      y += 7;
      doc.setFontSize(9.5);
      safeArray(topData.approvals)
        .slice(0, 10)
        .forEach((a, idx) => {
          doc.text(
            `${idx + 1}. [${pdfAscii(a.status).toUpperCase()}] ${pdfAscii(a.title)} | ${pdfAscii(a.impact)}`,
            16,
            y
          );
          y += 5.5;
        });

      doc.save(`Executive_GM_Report_${todayISO()}.pdf`);
      showToast(lbl("تم تصدير تقرير المدير العام PDF بنجاح", "Executive Brief PDF exported"), "success");
    } catch (err) {
      showToast(lbl("تعذر إنشاء PDF: ", "PDF error: ") + err.message, "error");
    }
  };

  const getActualForTarget = (metricKey) => {
    if (metricKey === "otp") return metrics.otpPct;
    if (metricKey === "fleetReady") return metrics.fleetPct;
    if (metricKey === "revenue") return metrics.pipelineRev;
    if (metricKey === "capaClosure") return metrics.capaPct;
    return 0;
  };

  const filteredApprovals = useMemo(() => {
    const list = safeArray(topData.approvals);
    if (approvalFilter === "All") return list;
    return list.filter((a) => a.status === approvalFilter);
  }, [topData.approvals, approvalFilter]);

  const TABS = [
    {
      id: "executive",
      icon: Crown,
      ar: `القيادة والاعتمادات (${metrics.totalPendingQueue})`,
      en: `GM Command & Approvals (${metrics.totalPendingQueue})`,
    },
    {
      id: "directives",
      icon: Megaphone,
      ar: `التوجيهات والتعاميم (${metrics.activeDirectivesCount})`,
      en: `GM Directives (${metrics.activeDirectivesCount})`,
    },
    {
      id: "targets",
      icon: Target,
      ar: "الأهداف والمؤشرات",
      en: "Strategic KPIs",
    },
    {
      id: "memos",
      icon: FileText,
      ar: "مذكرات مجلس الإدارة",
      en: "Board Memos",
    },
    ...(canViewDash
      ? [
          {
            id: "dashboard",
            icon: LayoutDashboard,
            ar: "لوحة الإدارة العليا",
            en: "Executive Board",
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4 pb-10" dir={isRtl ? "rtl" : "ltr"}>
      {/* ═══ Executive Header Banner ═══ */}
      <div
        className="rounded-2xl p-4 sm:p-5 border shadow-sm relative overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-md"
              style={{
                background: "linear-gradient(135deg, #b45309, #eab308)",
                color: "#ffffff",
              }}
            >
              <Crown className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black tracking-tight" style={{ color: "var(--text-primary)" }}>
                  {lbl("الإدارة العليا والمدير العام (Top Management)", "Top Management & General Manager Suite")}
                </h1>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                  {lbl("غرفة القيادة التنفيذية", "Executive Command")}
                </span>
              </div>
              <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "الرقابة الشاملة على العمليات الجوية، جاهزية الأسطول، الإيرادات التجارية، واعتمادات وتوجيهات المدير العام.",
                  "Enterprise command across Flight Operations, Fleet/CAMO readiness, Charter Revenue, and General Manager approvals."
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={handleExportExecutivePdf}
              className="px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition hover:opacity-90"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <Printer className="w-3.5 h-3.5 text-amber-500" />
              <span>{lbl("تقرير المدير العام PDF", "Executive PDF")}</span>
            </button>
            {canManageDirectives && (
              <button
                type="button"
                onClick={() => {
                  setSubTab("directives");
                  setShowDirectiveForm(true);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-white shadow-sm flex items-center gap-1.5 transition hover:opacity-95"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>{lbl("إصدار توجيه عام", "Issue Directive")}</span>
              </button>
            )}
          </div>
        </div>

        {/* Subtabs */}
        <div className="flex items-center gap-1.5 flex-wrap mt-4 pt-3 border-t" style={{ borderColor: "var(--border-default)" }}>
          {TABS.map((tb) => {
            const Icon = tb.icon;
            const active = subTab === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => setSubTab(tb.id)}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                  active ? "text-white shadow-sm" : "hover:bg-black/5 dark:hover:bg-white/5"
                }`}
                style={
                  active
                    ? { backgroundColor: "var(--brand-primary)" }
                    : { color: "var(--text-muted)" }
                }
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{lbl(tb.ar, tb.en)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ═══ TAB 1: EXECUTIVE COMMAND & APPROVALS ═══ */}
      {subTab === "executive" && (
        <div className="space-y-4">
          {/* 5 KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              {
                label: lbl("العمليات والانضباط (OTP)", "Operations & OTP"),
                value: `${metrics.otpPct}%`,
                sub: `${metrics.todayFlights} ${lbl("رحلة اليوم", "today")} · ${metrics.totalFlights} ${lbl("إجمالي", "total")}`,
                icon: Plane,
                tone: "text-sky-600 dark:text-sky-400",
                goTab: "schedule",
              },
              {
                label: lbl("جاهزية الأسطول", "Fleet Serviceability"),
                value: `${metrics.fleetPct}%`,
                sub: `${metrics.airworthyFleet}/${metrics.totalFleet} ${lbl("صالحة", "airworthy")} · ${metrics.openMels} MEL`,
                icon: ShieldCheck,
                tone: "text-emerald-600 dark:text-emerald-400",
                goTab: "camo",
              },
              {
                label: lbl("محفظة المبيعات التجارية", "Charter Revenue Pipeline"),
                value: `$${metrics.pipelineRev.toLocaleString()}`,
                sub: `${lbl("محصّل:", "Collected:")} $${metrics.collectedRev.toLocaleString()}`,
                icon: Briefcase,
                tone: "text-indigo-600 dark:text-indigo-400",
                goTab: "sales",
              },
              {
                label: lbl("اعتمادات بانتظار المدير", "Pending GM Queue"),
                value: metrics.totalPendingQueue,
                sub: `${metrics.pendingExecApprovals.length} ${lbl("قرارات", "exec")} · ${metrics.pendingLeaves.length} ${lbl("إجازات", "leave")}`,
                icon: Clock,
                tone: metrics.totalPendingQueue > 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600",
              },
              {
                label: lbl("الجودة والامتثال (CAPA)", "Quality & Safety"),
                value: `${metrics.capaPct}%`,
                sub: `${metrics.openFindings} ${lbl("ملاحظات مفتوحة", "open CAPA")} · ${metrics.expiringTraining} ${lbl("تدريب قريب", "trng due")}`,
                icon: Award,
                tone: "text-rose-600 dark:text-rose-400",
                goTab: "quality",
              },
            ].map((card, i) => {
              const Icon = card.icon;
              return (
                <div
                  key={i}
                  onClick={() => card.goTab && setTab?.(card.goTab)}
                  className={`rounded-2xl p-3.5 border transition ${card.goTab ? "cursor-pointer hover:border-amber-500/40" : ""}`}
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-default)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold" style={{ color: "var(--text-muted)" }}>
                      {card.label}
                    </span>
                    <Icon className={`w-4 h-4 shrink-0 ${card.tone}`} />
                  </div>
                  <div className={`text-2xl font-black font-mono tabular-nums my-1.5 ${card.tone}`}>
                    {card.value}
                  </div>
                  <div className="text-[11px] flex items-center justify-between gap-1" style={{ color: "var(--text-muted)" }}>
                    <span className="truncate">{card.sub}</span>
                    {card.goTab && <ArrowUpRight className="w-3 h-3 shrink-0 opacity-60" />}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            {/* Executive Approvals Queue (2 cols) */}
            <div
              className="xl:col-span-2 rounded-2xl border p-4 space-y-3"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-default)",
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-amber-500" />
                  <h2 className="text-sm font-black" style={{ color: "var(--text-primary)" }}>
                    {lbl("طلبات الاعتماد والقرارات التنفيذية للمدير العام", "General Manager Approvals & Decision Inbox")}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {["Pending", "Approved", "Rejected", "All"].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setApprovalFilter(st)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                        approvalFilter === st
                          ? "bg-amber-500 text-white border-amber-500"
                          : "border-transparent hover:bg-black/5 dark:hover:bg-white/5"
                      }`}
                      style={approvalFilter === st ? undefined : { color: "var(--text-muted)" }}
                    >
                      {st === "Pending"
                        ? lbl("قيد الاعتماد", "Pending")
                        : st === "Approved"
                        ? lbl("معتمدة", "Approved")
                        : st === "Rejected"
                        ? lbl("مرفوضة", "Rejected")
                        : lbl("الكل", "All")}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowApprovalForm((v) => !v)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-white flex items-center gap-1"
                    style={{ backgroundColor: "var(--brand-primary)" }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lbl("رفع طلب اعتماد", "Submit Request")}</span>
                  </button>
                </div>
              </div>

              {showApprovalForm && (
                <form
                  onSubmit={handleCreateApproval}
                  className="p-3.5 rounded-xl border space-y-2.5"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                  }}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={newApproval.category}
                      onChange={(e) => setNewApproval({ ...newApproval, category: e.target.value })}
                      className="px-2.5 py-1.5 rounded-lg border text-xs"
                      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                    >
                      {APPROVAL_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>{lbl(c.ar, c.en)}</option>
                      ))}
                    </select>
                    <select
                      value={newApproval.department}
                      onChange={(e) => setNewApproval({ ...newApproval, department: e.target.value })}
                      className="px-2.5 py-1.5 rounded-lg border text-xs"
                      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                    >
                      {DEPARTMENTS_LIST.filter((d) => d.id !== "All Departments").map((d) => (
                        <option key={d.id} value={d.id}>{lbl(d.ar, d.en)}</option>
                      ))}
                    </select>
                    <select
                      value={newApproval.priority}
                      onChange={(e) => setNewApproval({ ...newApproval, priority: e.target.value })}
                      className="px-2.5 py-1.5 rounded-lg border text-xs"
                      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                    >
                      {PRIORITIES.map((p) => (
                        <option key={p.id} value={p.id}>{lbl(p.ar, p.en)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newApproval.titleAr}
                      onChange={(e) => setNewApproval({ ...newApproval, titleAr: e.target.value })}
                      placeholder={lbl("عنوان القرار بالعربية...", "Title (Arabic)...")}
                      className="px-3 py-1.5 rounded-lg border text-xs"
                      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                    />
                    <input
                      type="text"
                      value={newApproval.title}
                      onChange={(e) => setNewApproval({ ...newApproval, title: e.target.value })}
                      placeholder={lbl("العنوان بالإنجليزية (اختياري)...", "Title (English)...")}
                      className="px-3 py-1.5 rounded-lg border text-xs"
                      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={newApproval.impact}
                      onChange={(e) => setNewApproval({ ...newApproval, impact: e.target.value })}
                      placeholder={lbl("الأثر المالي أو التشغيلي (مثال: 25,000$ أو طائرة 5A-GAB)...", "Financial / Ops impact...")}
                      className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border text-xs"
                      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700"
                    >
                      {lbl("إرسال للاعتماد", "Submit")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowApprovalForm(false)}
                      className="px-3 py-1.5 rounded-lg text-xs border"
                      style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                    >
                      {lbl("إلغاء", "Cancel")}
                    </button>
                  </div>
                </form>
              )}

              {filteredApprovals.length === 0 ? (
                <div className="py-10 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                  <CheckCircle2 className="w-8 h-8 mx-auto mb-2 opacity-30 text-emerald-500" />
                  {lbl("لا توجد طلبات اعتماد في هذا التصنيف حالياً", "No requests in this filter")}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredApprovals.map((item) => {
                    const pInfo = PRIORITIES.find((p) => p.id === item.priority) || PRIORITIES[2];
                    const isPending = item.status === "Pending";
                    return (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl border space-y-2"
                        style={{
                          backgroundColor: "var(--bg-app)",
                          borderColor: isPending ? "rgba(245, 158, 11, 0.4)" : "var(--border-default)",
                        }}
                      >
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap mb-1">
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-500/10" style={{ color: "var(--text-muted)" }}>
                                {item.id}
                              </span>
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${pInfo.badge}`}>
                                {lbl(pInfo.ar, pInfo.en)}
                              </span>
                              <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                                {item.department}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  item.status === "Approved"
                                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                    : item.status === "Rejected"
                                    ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                                    : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                }`}
                              >
                                {item.status}
                              </span>
                            </div>
                            <div className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                              {lbl(item.titleAr || item.title, item.title || item.titleAr)}
                            </div>
                            <div className="text-xs mt-0.5 flex items-center gap-3 flex-wrap" style={{ color: "var(--text-muted)" }}>
                              <span>{lbl("مقدّم الطلب:", "By:")} {item.requestedBy}</span>
                              <span>· {item.impact}</span>
                              <span>· {item.createdAt}</span>
                            </div>
                          </div>

                          {canManageApprovals && (
                            <button
                              type="button"
                              onClick={() => handleDeleteApproval(item.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 transition"
                              title={lbl("حذف", "Delete")}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {isPending && canManageApprovals ? (
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t" style={{ borderColor: "var(--border-default)" }}>
                            <input
                              type="text"
                              value={decisionNoteMap[item.id] || ""}
                              onChange={(e) =>
                                setDecisionNoteMap((prev) => ({ ...prev, [item.id]: e.target.value }))
                              }
                              placeholder={lbl("ملاحظة المدير العام (اختياري)...", "GM decision note (optional)...")}
                              className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border text-xs"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-default)",
                                color: "var(--text-primary)",
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => handleDecideApproval(item, "Approved")}
                              className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{lbl("اعتماد", "Approve")}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDecideApproval(item, "Rejected")}
                              className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 flex items-center gap-1"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>{lbl("رفض", "Reject")}</span>
                            </button>
                          </div>
                        ) : (
                          item.decisionNotes && (
                            <div className="text-[11px] pt-1.5 border-t flex items-center justify-between gap-2" style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}>
                              <span>📝 {item.decisionNotes}</span>
                              <span className="font-mono">{item.decidedBy} · {item.decidedAt}</span>
                            </div>
                          )
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Column: Live Crew Leave Approvals Bridge + Dept Quick Jump */}
            <div className="space-y-4">
              <div
                className="rounded-2xl border p-4 space-y-3"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-sky-500" />
                    <h3 className="text-sm font-black" style={{ color: "var(--text-primary)" }}>
                      {lbl("طلبات إجازات الكادر المعلقة", "Pending Crew Leave Requests")}
                    </h3>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 font-mono">
                    {metrics.pendingLeaves.length}
                  </span>
                </div>

                {metrics.pendingLeaves.length === 0 ? (
                  <div className="py-6 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                    {lbl("لا توجد طلبات إجازات معلقة", "No pending leave requests")}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[340px] overflow-y-auto">
                    {metrics.pendingLeaves.map((lv) => (
                      <div
                        key={lv.id}
                        className="p-2.5 rounded-xl border space-y-2"
                        style={{
                          backgroundColor: "var(--bg-app)",
                          borderColor: "var(--border-default)",
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                            {lv.crewName || "Crew Member"}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 font-bold">
                            {lv.type || "ANNUAL"} · {lv.days || 1}d
                          </span>
                        </div>
                        <div className="text-[11px] font-mono" style={{ color: "var(--text-muted)" }}>
                          {lv.fromDate} → {lv.toDate}
                        </div>
                        {lv.reason && (
                          <div className="text-[11px] line-clamp-2" style={{ color: "var(--text-muted)" }}>
                            {lv.reason}
                          </div>
                        )}
                        {canApproveLeave && (
                          <div className="flex items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => handleDecideLeave(lv, "approved")}
                              className="flex-1 py-1.5 rounded-lg text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 flex items-center justify-center gap-1"
                            >
                              <Check className="w-3 h-3" />
                              <span>{lbl("موافقة", "Approve")}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDecideLeave(lv, "rejected")}
                              className="flex-1 py-1.5 rounded-lg text-[11px] font-bold text-white bg-rose-600 hover:bg-rose-700 flex items-center justify-center gap-1"
                            >
                              <X className="w-3 h-3" />
                              <span>{lbl("رفض", "Reject")}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Department Navigation Card */}
              <div
                className="rounded-2xl border p-4 space-y-2.5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-indigo-500" />
                  <h3 className="text-sm font-black" style={{ color: "var(--text-primary)" }}>
                    {lbl("الوصول السريع للأقسام والتقارير", "Departmental Command Access")}
                  </h3>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "schedule", ar: "جدول الرحلات", en: "Flight Schedule", icon: Plane },
                    { id: "sales", ar: "المبيعات والعارضة", en: "Sales & Charter", icon: Briefcase },
                    { id: "camo", ar: "صلاحية الأسطول", en: "CAMO & Fleet", icon: ShieldCheck },
                    { id: "reports.systemReports", ar: "تقارير المنظومة", en: "System Reports", icon: Layers },
                    { id: "quality", ar: "إدارة الجودة", en: "Quality & CAPA", icon: Award },
                    { id: "ftl", ar: "حدود الطيران FTL", en: "Crew FTL", icon: Users },
                  ].map((nav) => {
                    const Icon = nav.icon;
                    return (
                      <button
                        key={nav.id}
                        type="button"
                        onClick={() => setTab?.(nav.id)}
                        className="p-2.5 rounded-xl border text-start flex items-center gap-2 text-xs font-bold transition hover:border-amber-500/40"
                        style={{
                          backgroundColor: "var(--bg-app)",
                          borderColor: "var(--border-default)",
                          color: "var(--text-primary)",
                        }}
                      >
                        <Icon className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span className="truncate">{lbl(nav.ar, nav.en)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══ TAB 2: GM DIRECTIVES & CIRCULARS ═══ */}
      {subTab === "directives" && (
        <div
          className="rounded-2xl border p-4 space-y-4"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-default)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black" style={{ color: "var(--text-primary)" }}>
                {lbl("توجيهات المدير العام والتعاميم الإدارية", "General Manager Directives & Executive Circulars")}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "تظهر هذه التوجيهات مباشرة في قسم الإدارة العليا وبوابة المدير العام داخل كرو بورتال.",
                  "Published directly to Senior Management and the General Manager view in Crew Portal."
                )}
              </p>
            </div>
            {canManageDirectives && (
              <button
                type="button"
                onClick={() => setShowDirectiveForm((v) => !v)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lbl("توجيه جديد", "New Directive")}</span>
              </button>
            )}
          </div>

          {showDirectiveForm && canManageDirectives && (
            <form
              onSubmit={handleCreateDirective}
              className="p-4 rounded-xl border space-y-3"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={newDirective.department}
                  onChange={(e) => setNewDirective({ ...newDirective, department: e.target.value })}
                  className="px-3 py-2 rounded-xl border text-xs"
                  style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                >
                  {DEPARTMENTS_LIST.map((d) => (
                    <option key={d.id} value={d.id}>{lbl(d.ar, d.en)}</option>
                  ))}
                </select>
                <select
                  value={newDirective.priority}
                  onChange={(e) => setNewDirective({ ...newDirective, priority: e.target.value })}
                  className="px-3 py-2 rounded-xl border text-xs"
                  style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                >
                  {PRIORITIES.map((p) => (
                    <option key={p.id} value={p.id}>{lbl(p.ar, p.en)}</option>
                  ))}
                </select>
                <input
                  type="date"
                  value={newDirective.deadline}
                  onChange={(e) => setNewDirective({ ...newDirective, deadline: e.target.value })}
                  className="px-3 py-2 rounded-xl border text-xs font-mono"
                  style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={newDirective.titleAr}
                  onChange={(e) => setNewDirective({ ...newDirective, titleAr: e.target.value })}
                  placeholder={lbl("عنوان التوجيه بالعربية...", "Title (Arabic)...")}
                  className="px-3 py-2 rounded-xl border text-xs"
                  style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
                <input
                  type="text"
                  value={newDirective.title}
                  onChange={(e) => setNewDirective({ ...newDirective, title: e.target.value })}
                  placeholder={lbl("العنوان بالإنجليزية...", "Title (English)...")}
                  className="px-3 py-2 rounded-xl border text-xs"
                  style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
              <textarea
                rows={3}
                value={newDirective.body}
                onChange={(e) => setNewDirective({ ...newDirective, body: e.target.value })}
                placeholder={lbl("نص التعليمات والتوجيهات التنفيذية الصادرة من الإدارة العليا...", "Executive instruction details...")}
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              />
              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowDirectiveForm(false)}
                  className="px-3 py-1.5 rounded-xl border text-xs"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                >
                  {lbl("إلغاء", "Cancel")}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{lbl("اعتماد ونشر التوجيه", "Publish Directive")}</span>
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {safeArray(topData.directives).map((dir) => {
              const pInfo = PRIORITIES.find((p) => p.id === dir.priority) || PRIORITIES[2];
              const actor = user?.fullName || user?.username || "Executive";
              const acked = safeArray(dir.acknowledgedBy).includes(actor);
              return (
                <div
                  key={dir.id}
                  className="p-4 rounded-xl border space-y-2"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: dir.status === "Active" ? "rgba(245, 158, 11, 0.35)" : "var(--border-default)",
                  }}
                >
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-500/10" style={{ color: "var(--text-muted)" }}>
                          {dir.id}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${pInfo.badge}`}>
                          {lbl(pInfo.ar, pInfo.en)}
                        </span>
                        <span className="text-[11px] font-bold text-sky-600 dark:text-sky-400">
                          {dir.department}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            dir.status === "Active"
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              : "bg-slate-500/15 text-slate-500"
                          }`}
                        >
                          {dir.status}
                        </span>
                      </div>
                      <h3 className="text-sm font-black" style={{ color: "var(--text-primary)" }}>
                        {lbl(dir.titleAr || dir.title, dir.title || dir.titleAr)}
                      </h3>
                      {dir.body && (
                        <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
                          {dir.body}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAcknowledgeDirective(dir)}
                        disabled={acked}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 border ${
                          acked
                            ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30"
                            : "hover:bg-black/5 dark:hover:bg-white/5"
                        }`}
                        style={acked ? undefined : { borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{acked ? lbl("تم الاطلاع", "Ack'd") : lbl("تأكيد الاطلاع", "Acknowledge")}</span>
                      </button>
                      {canManageDirectives && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleDirectiveStatus(dir)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border"
                            style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                          >
                            {dir.status === "Active" ? lbl("إغلاق", "Close") : lbl("إعادة فتح", "Reopen")}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDirective(dir.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] pt-2 border-t flex-wrap gap-2" style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}>
                    <span>
                      {lbl("صادر عن:", "Issued by:")} {dir.issuedBy} ({dir.issuedAt}) · {lbl("الموعد النهائي:", "Deadline:")} {dir.deadline}
                    </span>
                    <span>
                      {lbl("المطلعون:", "Acknowledged:")} {safeArray(dir.acknowledgedBy).join(", ") || "—"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ═══ TAB 3: STRATEGIC TARGETS & SCORECARD ═══ */}
      {subTab === "targets" && (
        <div
          className="rounded-2xl border p-4 space-y-4"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-default)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black" style={{ color: "var(--text-primary)" }}>
                {lbl("بطاقة الأهداف الاستراتيجية ومقارنة الأداء الفعلي", "Strategic Executive Scorecard vs Live Actuals")}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "مقارنة مستهدفات الإدارة العليا بالنتائج الفعلية الفورية عبر أقسام الشركة.",
                  "Real-time actual performance automatically benchmarked against executive targets."
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportExecutivePdf}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lbl("طباعة التقرير التنفيذي PDF", "Export Executive Brief PDF")}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {safeArray(topData.strategicTargets).map((tgt) => {
              const actual = getActualForTarget(tgt.metricKey);
              const pct = tgt.targetValue > 0 ? Math.min(100, Math.round((actual / tgt.targetValue) * 100)) : 0;
              const onTrack = actual >= tgt.targetValue * 0.9;
              const isEditing = editingTargetId === tgt.id;
              return (
                <div
                  key={tgt.id}
                  className="p-4 rounded-xl border space-y-2.5"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                        {tgt.department}
                      </span>
                      <h3 className="text-sm font-black mt-0.5" style={{ color: "var(--text-primary)" }}>
                        {lbl(tgt.labelAr, tgt.labelEn)}
                      </h3>
                    </div>
                    {canManageTargets && !isEditing && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTargetId(tgt.id);
                          setTargetEditVal(String(tgt.targetValue));
                        }}
                        className="p-1.5 rounded-lg border text-xs hover:opacity-80"
                        style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                        title={lbl("تعديل المستهدف", "Edit Target")}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-baseline justify-between gap-2 font-mono">
                    <div>
                      <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                        {lbl("الأداء الفعلي:", "Actual:")}{" "}
                      </span>
                      <span className={`text-xl font-black ${onTrack ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
                        {tgt.unit === "USD" ? `$${actual.toLocaleString()}` : `${actual}${tgt.unit}`}
                      </span>
                    </div>
                    <div>
                      <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                        {lbl("المستهدف:", "Target:")}{" "}
                      </span>
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            value={targetEditVal}
                            onChange={(e) => setTargetEditVal(e.target.value)}
                            className="w-24 px-2 py-0.5 rounded border text-xs font-mono"
                            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveTargetValue(tgt)}
                            className="p-1 rounded bg-emerald-600 text-white"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTargetId(null)}
                            className="p-1 rounded border"
                            style={{ borderColor: "var(--border-default)" }}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                          {tgt.unit === "USD" ? `$${Number(tgt.targetValue).toLocaleString()}` : `${tgt.targetValue}${tgt.unit}`}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="w-full h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--bg-surface)" }}>
                    <div
                      className={`h-full rounded-full transition-all ${onTrack ? "bg-emerald-500" : "bg-amber-500"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px]" style={{ color: "var(--text-muted)" }}>
                    <span>{lbl("نسبة الإنجاز", "Achievement")}: {pct}%</span>
                    <span className={onTrack ? "text-emerald-600 font-bold" : "text-amber-600 font-bold"}>
                      {onTrack ? lbl("ضمن المسار المستهدف", "On Target") : lbl("يتطلب متابعة", "Needs Focus")}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ═══ TAB 4: BOARD MEMOS & RESOLUTIONS ═══ */}
      {subTab === "memos" && (
        <div
          className="rounded-2xl border p-4 space-y-4"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-default)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black" style={{ color: "var(--text-primary)" }}>
                {lbl("مذكرات مجلس الإدارة واجتماعات القيادة", "Board Memos & Executive Meeting Resolutions")}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                {lbl("توثيق قرارات الاجتماعات العليا وتكليفات رؤساء الأقسام.", "Track executive board meeting resolutions and action owners.")}
              </p>
            </div>
            {canManageTargets && (
              <button
                type="button"
                onClick={() => setShowMemoForm((v) => !v)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5"
                style={{ backgroundColor: "var(--brand-primary)" }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lbl("مذكرة جديدة", "New Board Memo")}</span>
              </button>
            )}
          </div>

          {showMemoForm && canManageTargets && (
            <form
              onSubmit={handleCreateMemo}
              className="p-4 rounded-xl border space-y-2.5"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={newMemo.titleAr}
                  onChange={(e) => setNewMemo({ ...newMemo, titleAr: e.target.value })}
                  placeholder={lbl("عنوان المذكرة بالعربية...", "Title (Arabic)...")}
                  className="px-3 py-2 rounded-xl border text-xs"
                  style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
                <input
                  type="text"
                  value={newMemo.owner}
                  onChange={(e) => setNewMemo({ ...newMemo, owner: e.target.value })}
                  placeholder={lbl("المسؤول / الحضور...", "Owner / Attendees...")}
                  className="px-3 py-2 rounded-xl border text-xs"
                  style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
                <input
                  type="date"
                  value={newMemo.meetingDate}
                  onChange={(e) => setNewMemo({ ...newMemo, meetingDate: e.target.value })}
                  className="px-3 py-2 rounded-xl border text-xs font-mono"
                  style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>
              <textarea
                rows={2}
                value={newMemo.summary}
                onChange={(e) => setNewMemo({ ...newMemo, summary: e.target.value })}
                placeholder={lbl("ملخص القرارات والتكليفات...", "Resolution summary & action items...")}
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowMemoForm(false)}
                  className="px-3 py-1.5 rounded-xl border text-xs"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                >
                  {lbl("إلغاء", "Cancel")}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700"
                >
                  {lbl("حفظ المذكرة", "Save Memo")}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {safeArray(topData.boardMemos).map((m) => (
              <div
                key={m.id}
                className="p-4 rounded-xl border space-y-2"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold" style={{ color: "var(--text-muted)" }}>{m.id}</span>
                      <button
                        type="button"
                        onClick={() => handleCycleMemoStatus(m)}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          m.status === "Resolved"
                            ? "bg-emerald-500/15 text-emerald-600"
                            : m.status === "In Progress"
                            ? "bg-amber-500/15 text-amber-600"
                            : "bg-sky-500/15 text-sky-600"
                        }`}
                      >
                        {m.status}
                      </button>
                    </div>
                    <h3 className="text-sm font-black mt-1" style={{ color: "var(--text-primary)" }}>
                      {lbl(m.titleAr || m.title, m.title || m.titleAr)}
                    </h3>
                  </div>
                  {canManageTargets && (
                    <button
                      type="button"
                      onClick={() => handleDeleteMemo(m.id)}
                      className="p-1 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {m.summary && (
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>{m.summary}</p>
                )}
                <div className="text-[11px] font-mono pt-1.5 border-t flex justify-between" style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}>
                  <span>{m.owner}</span>
                  <span>{m.meetingDate}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ═══ TAB 5: SETTINGS-CONFIGURED EXECUTIVE DASHBOARD ═══ */}
      {subTab === "dashboard" && canViewDash && (
        <EmbeddedSectionDashboard
          scope="top_management"
          titleEn="Top Management Executive Board"
          titleAr="لوحة الإدارة العليا والمدير العام"
          subtitleEn="Configured from System Settings — read-only executive snapshot across all divisions"
          subtitleAr="لوحة قيادة عليا مخصصة من الإعدادات للعرض والمتابعة التنفيذية لكافة الأقسام"
          flights={flights}
          crew={crew}
          fleet={fleet}
          camoList={camoList}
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
          setTab={setTab}
          lang={langMode}
        />
      )}
    </div>
  );
}

export default TopManagementModule;
