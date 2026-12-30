/* ═══════════════════════════════════════════════════════════
 * AVIATION QUALITY & COMPLIANCE MONITORING (QMS/CMS) MODULE
 * 4 Screens:
 * 1. Dashboard (/compliance) — KPIs, Dept Distribution, Deadlines
 * 2. Audit Plan (/compliance/audits) — Table/Calendar + Conflict Check
 * 3. Checklists & Execution (/compliance/audits/:id) — Tablet-friendly
 * 4. Findings & CAPA (/compliance/findings) — Filters + 3-Tab Drawer
 * Supports Arabic/English (RTL/LTR), UTC/Local toggle, and 4 RBAC roles.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  ShieldCheck,
  LayoutDashboard,
  CalendarDays,
  ClipboardCheck,
  AlertTriangle,
  Plus,
  Search,
  Download,
  Clock,
  Globe,
  CheckCircle2,
  XCircle,
  Eye,
  MinusCircle,
  Table2,
  X,
  Upload,
  ArrowLeft,
  Calendar as CalIcon,
} from "lucide-react";
import { useBiText, useLangMode, useAuth } from "../../contexts";
import { can as checkPerm } from "../../config/permissions";
import { showToast } from "../../utils/dialog";
import {
  AUDIT_STATUS_LABELS,
  AUDIT_TYPE_LABELS,
  COMPLIANCE_DEPARTMENTS,
  DEPARTMENT_LABELS,
  FINDING_SEVERITY_LABELS,
  FINDING_STATUS_LABELS,
  ROLE_LABELS,
} from "../../types/compliance";
import type {
  AuditRecord,
  AuditStatus,
  AuditType,
  ChecklistItem,
  ChecklistStatus,
  ComplianceActor,
  ComplianceDepartment,
  ComplianceRole,
  ComplianceSnapshot,
  EvidenceAttachment,
  FindingSeverity,
} from "../../types/compliance";
import {
  checkAuditConflict,
  complianceService,
  formatDateOnly,
  formatTimestamp,
  getEffectiveFindingStatus,
  isFindingOverdue,
  resolveComplianceRole,
  uploadComplianceEvidence,
} from "../../services/complianceService";
import { FindingDetailDrawer } from "./FindingDetailDrawer";

type Screen = "dashboard" | "audits" | "execute" | "findings";

const AUDIT_STATUS_CLS: Record<AuditStatus, string> = {
  planned: "bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/25",
  in_progress: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30",
  pending_review: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  closed: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
  cancelled: "bg-rose-500/12 text-rose-500 border-rose-500/25",
};

const SEV_CLS: Record<FindingSeverity, string> = {
  level_1: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
  level_2: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  observation: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30",
  ofi: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
};

const FND_STATUS_CLS: Record<string, string> = {
  open: "bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/25",
  overdue: "bg-rose-600 text-white border-rose-700",
  rca_submitted: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  capa_in_progress: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30",
  pending_verification: "bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30",
  closed: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
};

interface Props {
  users?: any[];
  currentUser?: any;
  compact?: boolean;
}

export function ComplianceModule({ users = [], currentUser }: Props) {
  const lbl = useBiText();
  const langMode = useLangMode();
  const isRtl = langMode !== "en";
  const auth = useAuth() as any;
  const activeUser = currentUser || auth?.user;

  const baseRole = useMemo(
    () => resolveComplianceRole(activeUser, checkPerm),
    [activeUser]
  );
  const [roleOverride, setRoleOverride] = useState<ComplianceRole | null>(null);
  const effectiveRole: ComplianceRole = baseRole === "quality_manager" && roleOverride ? roleOverride : baseRole;

  const actor: ComplianceActor = useMemo(
    () => ({
      name: activeUser?.name || activeUser?.fullName || activeUser?.username || "Quality User",
      email: String(activeUser?.email || ""),
      department: String(activeUser?.department || "Quality"),
      role: effectiveRole,
    }),
    [activeUser, effectiveRole]
  );

  const [snapshot, setSnapshot] = useState<ComplianceSnapshot>(() => complianceService.getCached());
  const [useUtc, setUseUtc] = useState(true);
  const [screen, setScreen] = useState<Screen>("dashboard");
  const [activeAuditId, setActiveAuditId] = useState<string>("");
  const [auditViewMode, setAuditViewMode] = useState<"table" | "calendar">("table");
  const [selectedFindingId, setSelectedFindingId] = useState<string>("");

  // Findings filters
  const [fSearch, setFSearch] = useState("");
  const [fSev, setFSev] = useState("ALL");
  const [fStatus, setFStatus] = useState("ALL");
  const [fDept, setFDept] = useState("ALL");
  const [fDue, setFDue] = useState<"all" | "overdue" | "7d" | "30d">("all");

  // Create/Edit Audit Modal
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [editingAuditId, setEditingAuditId] = useState<string>("");
  const [auditForm, setAuditForm] = useState({
    title_en: "",
    title_ar: "",
    audit_type: "internal" as AuditType,
    department: "Flight Ops" as ComplianceDepartment,
    auditor_name: "",
    auditor_email: "",
    auditor_department: "Quality",
    scheduled_date_utc: new Date().toISOString().slice(0, 10),
    due_date_utc: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    scope: "",
  });

  // Quick Finding Drawer (triggered by Non-Compliant in Checklist Execution)
  const [quickFindingItem, setQuickFindingItem] = useState<ChecklistItem | null>(null);
  const [qfSeverity, setQfSeverity] = useState<FindingSeverity>("level_2");
  const [qfTitle, setQfTitle] = useState("");
  const [qfDesc, setQfDesc] = useState("");
  const [qfOwner, setQfOwner] = useState("");
  const [qfDue, setQfDue] = useState(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
  const [qfEvidence, setQfEvidence] = useState<EvidenceAttachment[]>([]);
  const qfFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    complianceService.load(false).then((data) => {
      if (!cancelled && data) setSnapshot(data);
    });
    const onUpdated = () => setSnapshot(complianceService.getCached());
    window.addEventListener("aeroops:complianceUpdated", onUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener("aeroops:complianceUpdated", onUpdated);
    };
  }, []);

  // KPI & Department Metrics
  const metrics = useMemo(() => {
    const audits = snapshot.audits || [];
    const findings = snapshot.findings || [];

    let totalItems = 0;
    let compliantItems = 0;
    audits.forEach((a) => {
      a.checklist.forEach((item) => {
        if (item.status === "pending" || item.status === "na") return;
        totalItems += 1;
        if (item.status === "compliant" || item.status === "observation") compliantItems += 1;
      });
    });
    const compliancePct = totalItems > 0 ? Math.round((compliantItems / totalItems) * 100) : 100;

    const openFindings = findings.filter((f) => f.status !== "closed");
    const level1Critical = openFindings.filter((f) => f.severity === "level_1");
    const overdueFindings = openFindings.filter((f) => isFindingOverdue(f));

    const deptRows = COMPLIANCE_DEPARTMENTS.map((dept) => {
      const dAudits = audits.filter((a) => a.department === dept);
      const dFindings = findings.filter((f) => f.department === dept);
      const dOpen = dFindings.filter((f) => f.status !== "closed").length;
      const dOverdue = dFindings.filter((f) => isFindingOverdue(f)).length;
      let dTotal = 0;
      let dOk = 0;
      dAudits.forEach((a) =>
        a.checklist.forEach((c) => {
          if (c.status === "pending" || c.status === "na") return;
          dTotal += 1;
          if (c.status === "compliant" || c.status === "observation") dOk += 1;
        })
      );
      const pct = dTotal > 0 ? Math.round((dOk / dTotal) * 100) : 100;
      return { dept, audits: dAudits.length, open: dOpen, overdue: dOverdue, pct };
    });

    const deadlines = [...openFindings]
      .sort((a, b) => String(a.due_date_utc).localeCompare(String(b.due_date_utc)))
      .slice(0, 6);

    return {
      compliancePct,
      openCount: openFindings.length,
      level1Count: level1Critical.length,
      overdueCount: overdueFindings.length,
      deptRows,
      deadlines,
    };
  }, [snapshot]);

  const activeAudit: AuditRecord | null = useMemo(
    () => snapshot.audits.find((a) => a.id === activeAuditId) || snapshot.audits[0] || null,
    [snapshot.audits, activeAuditId]
  );

  const selectedFinding = useMemo(
    () => snapshot.findings.find((f) => f.id === selectedFindingId) || null,
    [snapshot.findings, selectedFindingId]
  );

  const filteredFindings = useMemo(() => {
    const q = fSearch.trim().toLowerCase();
    const now = Date.now();
    return (snapshot.findings || []).filter((f) => {
      const eff = getEffectiveFindingStatus(f, now);
      if (fSev !== "ALL" && f.severity !== fSev) return false;
      if (fStatus !== "ALL" && eff !== fStatus) return false;
      if (fDept !== "ALL" && f.department !== fDept) return false;
      if (fDue !== "all") {
        if (f.status === "closed") return false;
        const diffDays = (new Date(f.due_date_utc).getTime() - now) / 86400000;
        if (fDue === "overdue" && diffDays >= 0) return false;
        if (fDue === "7d" && (diffDays < 0 || diffDays > 7)) return false;
        if (fDue === "30d" && (diffDays < 0 || diffDays > 30)) return false;
      }
      if (q) {
        const hay = `${f.ref_no} ${f.title} ${f.clause_ref} ${f.department} ${f.owner}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [snapshot.findings, fSearch, fSev, fStatus, fDept, fDue]);

  // Conflict check in Audit Modal
  const hasConflict = useMemo(
    () => checkAuditConflict(auditForm.auditor_department, auditForm.department),
    [auditForm.auditor_department, auditForm.department]
  );

  const openCreateAudit = () => {
    setEditingAuditId("");
    setAuditForm({
      title_en: "",
      title_ar: "",
      audit_type: "internal",
      department: "Flight Ops",
      auditor_name: actor.name,
      auditor_email: actor.email,
      auditor_department: "Quality",
      scheduled_date_utc: new Date().toISOString().slice(0, 10),
      due_date_utc: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      scope: "",
    });
    setAuditModalOpen(true);
  };

  const openEditAudit = (a: AuditRecord) => {
    setEditingAuditId(a.id);
    setAuditForm({
      title_en: a.title_en,
      title_ar: a.title_ar,
      audit_type: a.audit_type,
      department: a.department,
      auditor_name: a.auditor_name,
      auditor_email: a.auditor_email,
      auditor_department: a.auditor_department,
      scheduled_date_utc: a.scheduled_date_utc.slice(0, 10),
      due_date_utc: a.due_date_utc.slice(0, 10),
      scope: a.scope,
    });
    setAuditModalOpen(true);
  };

  const handleSaveAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasConflict) {
      showToast(
        lbl(
          "تعارض مصالح: لا يمكن للمدقق تدقيق قسمه الخاص",
          "Conflict of interest: auditor cannot audit their own department"
        ),
        "error"
      );
      return;
    }
    try {
      const payload = {
        ...auditForm,
        scheduled_date_utc: `${auditForm.scheduled_date_utc}T09:00:00.000Z`,
        due_date_utc: `${auditForm.due_date_utc}T16:00:00.000Z`,
      };
      if (editingAuditId) {
        const next = await complianceService.updateAudit(snapshot, editingAuditId, payload, actor);
        setSnapshot(next);
        showToast(lbl("تم تحديث التدقيق", "Audit updated"), "success");
      } else {
        const res = await complianceService.createAudit(snapshot, payload, actor);
        setSnapshot(res.snapshot);
        showToast(lbl("تم إنشاء التدقيق بنجاح", "Audit created"), "success");
      }
      setAuditModalOpen(false);
    } catch (err: any) {
      showToast(err?.message || "Failed to save audit", "error");
    }
  };

  const handleAuditStatus = async (auditId: string, nextStatus: AuditStatus) => {
    try {
      const next = await complianceService.transitionAuditStatus(snapshot, auditId, nextStatus, actor);
      setSnapshot(next);
      showToast(lbl("تم تحديث حالة التدقيق", "Audit status updated"), "success");
    } catch (err: any) {
      showToast(err?.message || "Transition denied", "error");
    }
  };

  const handleChecklistStatus = async (item: ChecklistItem, status: ChecklistStatus) => {
    if (!activeAudit) return;
    if (effectiveRole !== "quality_manager" && effectiveRole !== "auditor") {
      showToast(lbl("متاح للمدقق أو مدير الجودة فقط", "Only Auditors or Quality Managers can score checklists"), "warning");
      return;
    }
    if (status === "non_compliant") {
      setQuickFindingItem(item);
      setQfSeverity("level_2");
      setQfTitle(`${item.clause_ref}: ${langMode === "en" ? item.prompt_en : item.prompt_ar}`.slice(0, 100));
      setQfDesc(item.notes || "");
      setQfOwner(`${activeAudit.department} Manager`);
      setQfEvidence([]);
      setQfDue(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
      return;
    }
    try {
      const next = await complianceService.updateChecklistItem(
        snapshot,
        activeAudit.id,
        item.id,
        { status },
        actor
      );
      setSnapshot(next);
    } catch (err: any) {
      showToast(err?.message || "Failed", "error");
    }
  };

  const handleQfFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      showToast(lbl("الحد الأقصى 15 ميجابايت", "Max 15 MB"), "warning");
      return;
    }
    try {
      const ev = await uploadComplianceEvidence(file, actor.name);
      setQfEvidence((prev) => [...prev, ev]);
      showToast(
        ev.fileId
          ? lbl("تم رفع الدليل إلى Google Drive", "Evidence uploaded to Google Drive")
          : lbl("تم حفظ الدليل مؤقتاً للمزامنة لاحقاً", "Evidence saved offline for sync"),
        "success"
      );
    } catch (err: any) {
      showToast(err?.message || lbl("تعذر إرفاق الملف", "Upload failed"), "error");
    } finally {
      if (qfFileRef.current) qfFileRef.current.value = "";
    }
  };

  const handleSubmitQuickFinding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAudit || !quickFindingItem) return;
    try {
      const res = await complianceService.createFinding(
        snapshot,
        {
          audit_id: activeAudit.id,
          audit_ref: activeAudit.ref_no,
          department: activeAudit.department,
          clause_ref: quickFindingItem.clause_ref,
          severity: qfSeverity,
          title: qfTitle.trim() || `${quickFindingItem.clause_ref} Non-Compliance`,
          description: qfDesc.trim() || quickFindingItem.prompt_en,
          owner: qfOwner.trim() || `${activeAudit.department} Manager`,
          due_date_utc: `${qfDue}T16:00:00.000Z`,
          evidence: qfEvidence,
          checklist_item_id: quickFindingItem.id,
        },
        actor
      );
      setSnapshot(res.snapshot);
      setQuickFindingItem(null);
      showToast(lbl(`تم تسجيل الملاحظة ${res.finding.ref_no}`, `Raised finding ${res.finding.ref_no}`), "success");
    } catch (err: any) {
      showToast(err?.message || "Failed to raise finding", "error");
    }
  };

  const canCreateAudit = effectiveRole === "quality_manager";
  const canExecuteAudit = effectiveRole === "quality_manager" || effectiveRole === "auditor";

  // Group audits by month/date for Calendar view
  const auditsByDate = useMemo(() => {
    const map = new Map<string, AuditRecord[]>();
    [...snapshot.audits]
      .sort((a, b) => String(a.scheduled_date_utc).localeCompare(String(b.scheduled_date_utc)))
      .forEach((a) => {
        const key = formatDateOnly(a.scheduled_date_utc, useUtc).slice(0, 7); // YYYY-MM
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push(a);
      });
    return Array.from(map.entries());
  }, [snapshot.audits, useUtc]);

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="space-y-3">
      {/* Top Toolbar: Role + UTC/Local Toggle + Export + Nav */}
      <div
        className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2.5"
        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white"
            style={{ background: "var(--brand-gradient, linear-gradient(135deg,#0284c7,#16325c))" }}
          >
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold truncate" style={{ color: "var(--text-primary)" }}>
                {lbl("الجودة والامتثال (QMS/CMS)", "Quality & Compliance (QMS/CMS)")}
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-500/12 text-sky-600 dark:text-sky-400 border border-sky-500/25">
                {lbl(ROLE_LABELS[effectiveRole].ar, ROLE_LABELS[effectiveRole].en)}
              </span>
            </div>
            <p className="text-[10.5px] truncate" style={{ color: "var(--text-muted)" }}>
              ICAO · EASA · IOSA · {useUtc ? "UTC" : lbl("التوقيت المحلي", "Local Time")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {baseRole === "quality_manager" && (
            <select
              value={effectiveRole}
              onChange={(e) => setRoleOverride(e.target.value as ComplianceRole)}
              className="px-2 py-1.5 rounded-lg border text-[11px] font-semibold outline-none"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
              title={lbl("معاينة صلاحيات الدور", "Preview RBAC role")}
            >
              {(Object.keys(ROLE_LABELS) as ComplianceRole[]).map((r) => (
                <option key={r} value={r}>
                  {lbl(ROLE_LABELS[r].ar, ROLE_LABELS[r].en)}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setUseUtc((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold font-mono flex items-center gap-1 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: useUtc ? "#0284c7" : "var(--text-primary)",
            }}
            title={lbl("التبديل بين UTC والتوقيت المحلي", "Toggle UTC / Local Time")}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{useUtc ? "UTC" : lbl("محلي", "LOCAL")}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              complianceService.exportFindingsCsv(snapshot, useUtc);
              showToast(lbl("تم تصدير تقرير CSV", "Exported CSV report"), "success");
            }}
            className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{lbl("تصدير CSV", "Export CSV")}</span>
          </button>
        </div>
      </div>

      {/* Screen Switcher */}
      <div
        className="flex items-center gap-1 p-1 rounded-xl border overflow-x-auto"
        style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
      >
        {[
          { id: "dashboard" as Screen, icon: LayoutDashboard, label: lbl("اللوحة", "Dashboard") },
          { id: "audits" as Screen, icon: CalendarDays, label: lbl("خطة التدقيق", "Audit Plan"), count: snapshot.audits.length },
          { id: "execute" as Screen, icon: ClipboardCheck, label: lbl("قوائم التنفيذ", "Checklists") },
          { id: "findings" as Screen, icon: AlertTriangle, label: lbl("الملاحظات و CAPA", "Findings & CAPA"), count: metrics.openCount },
        ].map((item) => {
          const Icon = item.icon;
          const active = screen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setScreen(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
                active ? "bg-[#16325c] text-white shadow-xs" : "hover:bg-black/5 dark:hover:bg-white/5"
              }`}
              style={active ? undefined : { color: "var(--text-muted)" }}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
              {typeof item.count === "number" && (
                <span className="font-mono text-[10px] opacity-80">({item.count})</span>
              )}
            </button>
          );
        })}
      </div>

      {/* ═══ SCREEN 1: DASHBOARD ═══ */}
      {screen === "dashboard" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {[
              {
                label: lbl("نسبة الامتثال", "Compliance %"),
                value: `${metrics.compliancePct}%`,
                accent: metrics.compliancePct >= 85 ? "#059669" : "#d97706",
                onClick: () => setScreen("audits"),
              },
              {
                label: lbl("الملاحظات المفتوحة", "Open Findings"),
                value: String(metrics.openCount),
                accent: "#0284c7",
                onClick: () => {
                  setFStatus("ALL");
                  setScreen("findings");
                },
              },
              {
                label: lbl("مستوى 1 حرج", "Level 1 Critical"),
                value: String(metrics.level1Count),
                accent: metrics.level1Count > 0 ? "#e11d48" : "#059669",
                onClick: () => {
                  setFSev("level_1");
                  setFStatus("ALL");
                  setScreen("findings");
                },
              },
              {
                label: lbl("CAPA متأخرة", "Overdue CAPA"),
                value: String(metrics.overdueCount),
                accent: metrics.overdueCount > 0 ? "#e11d48" : "#059669",
                onClick: () => {
                  setFSev("ALL");
                  setFStatus("overdue");
                  setScreen("findings");
                },
              },
            ].map((kpi) => (
              <button
                key={kpi.label}
                type="button"
                onClick={kpi.onClick}
                className="text-start rounded-xl border p-3.5 space-y-1 transition hover:ring-2 hover:ring-sky-500/40 cursor-pointer"
                style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
              >
                <div className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                  {kpi.label}
                </div>
                <div className="text-2xl font-black font-mono tabular-nums" style={{ color: kpi.accent }}>
                  {kpi.value}
                </div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Department Distribution */}
            <div
              className="lg:col-span-7 rounded-xl border p-3.5 space-y-3"
              style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
            >
              <h4 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                {lbl("توزيع الامتثال حسب القسم", "Distribution by Department")}
              </h4>
              <div className="space-y-2.5">
                {metrics.deptRows.map((row) => (
                  <div key={row.dept} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-bold">
                        {lbl(DEPARTMENT_LABELS[row.dept].ar, DEPARTMENT_LABELS[row.dept].en)}
                      </span>
                      <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
                        <span style={{ color: "var(--text-muted)" }}>
                          {row.audits} {lbl("تدقيق", "aud")}
                        </span>
                        <span className={row.open > 0 ? "text-amber-600 dark:text-amber-400 font-bold" : "opacity-60"}>
                          {row.open} {lbl("مفتوح", "open")}
                        </span>
                        {row.overdue > 0 && (
                          <span className="text-rose-500 font-bold">
                            {row.overdue} {lbl("متأخر", "late")}
                          </span>
                        )}
                        <span className="font-black text-sky-600 dark:text-sky-400 w-10 text-end">
                          {row.pct}%
                        </span>
                      </div>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: "var(--bg-app)" }}>
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${row.pct}%`,
                          backgroundColor: row.pct >= 85 ? "#059669" : row.pct >= 65 ? "#d97706" : "#e11d48",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Upcoming / Overdue Deadlines */}
            <div
              className="lg:col-span-5 rounded-xl border p-3.5 space-y-2.5"
              style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
            >
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                  {lbl("المواعيد القادمة والمتأخرة", "Upcoming & Overdue Deadlines")}
                </h4>
                <button
                  type="button"
                  onClick={() => setScreen("findings")}
                  className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                >
                  {lbl("عرض الكل", "View all")}
                </button>
              </div>
              {metrics.deadlines.length === 0 ? (
                <div className="py-8 text-center text-xs text-emerald-600 font-semibold">
                  {lbl("لا توجد مواعيد معلقة", "No pending deadlines")}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {metrics.deadlines.map((f) => {
                    const eff = getEffectiveFindingStatus(f);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSelectedFindingId(f.id)}
                        className="w-full text-start p-2.5 rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 transition flex items-center justify-between gap-2 cursor-pointer"
                        style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{f.title}</div>
                          <div className="text-[10px] font-mono flex items-center gap-2" style={{ color: "var(--text-muted)" }}>
                            <span>{f.ref_no}</span>
                            <span>{lbl(DEPARTMENT_LABELS[f.department].ar, DEPARTMENT_LABELS[f.department].en)}</span>
                          </div>
                        </div>
                        <div className="text-end shrink-0 space-y-0.5">
                          <span className={`inline-block text-[9.5px] font-bold px-1.5 py-0.5 rounded border ${FND_STATUS_CLS[eff]}`}>
                            {lbl(FINDING_STATUS_LABELS[eff].ar, FINDING_STATUS_LABELS[eff].en)}
                          </span>
                          <div className={`text-[10px] font-mono ${eff === "overdue" ? "text-rose-500 font-bold" : ""}`}>
                            {formatDateOnly(f.due_date_utc, useUtc)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══ SCREEN 2: AUDIT PLAN ═══ */}
      {screen === "audits" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex rounded-lg border p-0.5" style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}>
              <button
                type="button"
                onClick={() => setAuditViewMode("table")}
                className={`px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  auditViewMode === "table" ? "bg-[#16325c] text-white" : ""
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>{lbl("جدول", "Table")}</span>
              </button>
              <button
                type="button"
                onClick={() => setAuditViewMode("calendar")}
                className={`px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  auditViewMode === "calendar" ? "bg-[#16325c] text-white" : ""
                }`}
              >
                <CalIcon className="w-3.5 h-3.5" />
                <span>{lbl("تقويم", "Calendar")}</span>
              </button>
            </div>

            {canCreateAudit && (
              <button
                type="button"
                onClick={openCreateAudit}
                className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lbl("تدقيق جديد", "New Audit")}</span>
              </button>
            )}
          </div>

          {auditViewMode === "table" ? (
            <div
              className="rounded-xl border overflow-x-auto"
              style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
            >
              <table className="w-full text-xs">
                <thead>
                  <tr
                    className="border-b text-[11px]"
                    style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                  >
                    <th className="p-2.5 text-start font-bold">{lbl("المرجع", "Ref")}</th>
                    <th className="p-2.5 text-start font-bold">{lbl("التدقيق", "Audit")}</th>
                    <th className="p-2.5 text-start font-bold">{lbl("النوع", "Type")}</th>
                    <th className="p-2.5 text-start font-bold">{lbl("القسم", "Department")}</th>
                    <th className="p-2.5 text-start font-bold">{lbl("المدقق", "Auditor")}</th>
                    <th className="p-2.5 text-start font-bold">{lbl("الموعد", "Scheduled")}</th>
                    <th className="p-2.5 text-start font-bold">{lbl("الحالة", "Status")}</th>
                    <th className="p-2.5 text-end font-bold">{lbl("إجراء", "Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                  {snapshot.audits.map((a) => (
                    <tr key={a.id} className="hover:bg-black/3 dark:hover:bg-white/3">
                      <td className="p-2.5 font-mono font-bold whitespace-nowrap">{a.ref_no}</td>
                      <td className="p-2.5 font-semibold min-w-[180px]">
                        {langMode === "en" ? a.title_en : a.title_ar}
                      </td>
                      <td className="p-2.5 whitespace-nowrap">
                        {lbl(AUDIT_TYPE_LABELS[a.audit_type].ar, AUDIT_TYPE_LABELS[a.audit_type].en)}
                      </td>
                      <td className="p-2.5 whitespace-nowrap">
                        {lbl(DEPARTMENT_LABELS[a.department].ar, DEPARTMENT_LABELS[a.department].en)}
                      </td>
                      <td className="p-2.5 whitespace-nowrap">
                        <div>{a.auditor_name}</div>
                        <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>{a.auditor_department}</div>
                      </td>
                      <td className="p-2.5 font-mono whitespace-nowrap">
                        {formatDateOnly(a.scheduled_date_utc, useUtc)}
                      </td>
                      <td className="p-2.5 whitespace-nowrap">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${AUDIT_STATUS_CLS[a.status]}`}>
                          {lbl(AUDIT_STATUS_LABELS[a.status].ar, AUDIT_STATUS_LABELS[a.status].en)}
                        </span>
                      </td>
                      <td className="p-2.5 text-end whitespace-nowrap space-x-1 space-x-reverse">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveAuditId(a.id);
                            setScreen("execute");
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#16325c] text-white text-[10.5px] font-bold cursor-pointer"
                        >
                          {lbl("القائمة", "Checklist")}
                        </button>
                        {canCreateAudit && (
                          <button
                            type="button"
                            onClick={() => openEditAudit(a)}
                            className="px-2 py-1 rounded-lg border text-[10.5px] font-bold cursor-pointer"
                            style={{ borderColor: "var(--border-default)" }}
                          >
                            {lbl("تعديل", "Edit")}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="space-y-3">
              {auditsByDate.map(([monthKey, items]) => (
                <div
                  key={monthKey}
                  className="rounded-xl border p-3.5 space-y-2"
                  style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
                >
                  <div className="font-mono text-xs font-black text-sky-600 dark:text-sky-400">
                    {monthKey}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {items.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setActiveAuditId(a.id);
                          setScreen("execute");
                        }}
                        className="text-start p-3 rounded-xl border space-y-1.5 hover:ring-2 hover:ring-sky-500/40 cursor-pointer"
                        style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10.5px] font-bold">
                            {formatDateOnly(a.scheduled_date_utc, useUtc)}
                          </span>
                          <span className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded border ${AUDIT_STATUS_CLS[a.status]}`}>
                            {lbl(AUDIT_STATUS_LABELS[a.status].ar, AUDIT_STATUS_LABELS[a.status].en)}
                          </span>
                        </div>
                        <div className="text-xs font-bold line-clamp-2">
                          {langMode === "en" ? a.title_en : a.title_ar}
                        </div>
                        <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                          {lbl(AUDIT_TYPE_LABELS[a.audit_type].ar, AUDIT_TYPE_LABELS[a.audit_type].en)} ·{" "}
                          {lbl(DEPARTMENT_LABELS[a.department].ar, DEPARTMENT_LABELS[a.department].en)}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ═══ SCREEN 3: CHECKLISTS & EXECUTION ═══ */}
      {screen === "execute" && activeAudit && (
        <div className="space-y-3">
          <div
            className="rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
          >
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setScreen("audits")}
                  className="text-xs font-bold text-sky-600 dark:text-sky-400 flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{lbl("الخطة", "Plan")}</span>
                </button>
                <span className="font-mono text-xs font-black">{activeAudit.ref_no}</span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${AUDIT_STATUS_CLS[activeAudit.status]}`}>
                  {lbl(AUDIT_STATUS_LABELS[activeAudit.status].ar, AUDIT_STATUS_LABELS[activeAudit.status].en)}
                </span>
              </div>
              <h4 className="text-sm font-bold">
                {langMode === "en" ? activeAudit.title_en : activeAudit.title_ar}
              </h4>
              <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {lbl(DEPARTMENT_LABELS[activeAudit.department].ar, DEPARTMENT_LABELS[activeAudit.department].en)} ·{" "}
                {activeAudit.auditor_name} · {formatTimestamp(activeAudit.due_date_utc, useUtc)}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={activeAudit.id}
                onChange={(e) => setActiveAuditId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold outline-none"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              >
                {snapshot.audits.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.ref_no} — {a.department}
                  </option>
                ))}
              </select>
              {activeAudit.status === "planned" && canExecuteAudit && (
                <button
                  type="button"
                  onClick={() => handleAuditStatus(activeAudit.id, "in_progress")}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer"
                >
                  {lbl("بدء التدقيق", "Start Audit")}
                </button>
              )}
              {activeAudit.status === "in_progress" && canExecuteAudit && (
                <button
                  type="button"
                  onClick={() => handleAuditStatus(activeAudit.id, "pending_review")}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold cursor-pointer"
                >
                  {lbl("إرسال للمراجعة", "Submit Review")}
                </button>
              )}
              {activeAudit.status === "pending_review" && effectiveRole === "quality_manager" && (
                <button
                  type="button"
                  onClick={() => handleAuditStatus(activeAudit.id, "closed")}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  {lbl("إغلاق التدقيق", "Close Audit")}
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            {activeAudit.checklist.map((item) => {
              const buttons: { id: ChecklistStatus; ar: string; en: string; icon: any; activeCls: string }[] = [
                { id: "compliant", ar: "مطابق", en: "Compliant", icon: CheckCircle2, activeCls: "bg-emerald-600 text-white border-emerald-600" },
                { id: "non_compliant", ar: "غير مطابق", en: "Non-Compliant", icon: XCircle, activeCls: "bg-rose-600 text-white border-rose-600" },
                { id: "observation", ar: "ملاحظة", en: "Observation", icon: Eye, activeCls: "bg-amber-500 text-white border-amber-500" },
                { id: "na", ar: "لا ينطبق", en: "N/A", icon: MinusCircle, activeCls: "bg-slate-600 text-white border-slate-600" },
              ];
              return (
                <div
                  key={item.id}
                  className="rounded-xl border p-3.5 space-y-2.5"
                  style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
                >
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-500/12 text-sky-600 dark:text-sky-400 border border-sky-500/25">
                          {item.standard}
                        </span>
                        <span className="font-mono text-[11px] font-bold">{item.clause_ref}</span>
                        {item.finding_id && (
                          <button
                            type="button"
                            onClick={() => setSelectedFindingId(item.finding_id!)}
                            className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 cursor-pointer"
                          >
                            {lbl("فتح الملاحظة", "View Finding")}
                          </button>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm font-medium leading-snug">
                        {langMode === "en" ? item.prompt_en : item.prompt_ar}
                      </p>
                    </div>
                  </div>

                  {/* Tablet-friendly Quick Status Buttons */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {buttons.map((b) => {
                      const Icon = b.icon;
                      const isActive = item.status === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          disabled={!canExecuteAudit || activeAudit.status === "closed"}
                          onClick={() => handleChecklistStatus(item, b.id)}
                          className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                            isActive ? b.activeCls : "hover:bg-black/5 dark:hover:bg-white/5"
                          }`}
                          style={
                            isActive
                              ? undefined
                              : {
                                  backgroundColor: "var(--bg-app)",
                                  borderColor: "var(--border-default)",
                                  color: "var(--text-primary)",
                                }
                          }
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{lbl(b.ar, b.en)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ═══ SCREEN 4: FINDINGS & CAPA ═══ */}
      {screen === "findings" && (
        <div className="space-y-3">
          {/* Filters */}
          <div
            className="rounded-xl border p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
          >
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 opacity-45" />
              <input
                type="text"
                value={fSearch}
                onChange={(e) => setFSearch(e.target.value)}
                placeholder={lbl("بحث...", "Search ref, clause...")}
                className="w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs outline-none"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              />
            </div>
            <select
              value={fSev}
              onChange={(e) => setFSev(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold outline-none"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              <option value="ALL">{lbl("كل الدرجات", "All Severities")}</option>
              {(Object.keys(FINDING_SEVERITY_LABELS) as FindingSeverity[]).map((s) => (
                <option key={s} value={s}>
                  {lbl(FINDING_SEVERITY_LABELS[s].ar, FINDING_SEVERITY_LABELS[s].en)}
                </option>
              ))}
            </select>
            <select
              value={fStatus}
              onChange={(e) => setFStatus(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold outline-none"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              <option value="ALL">{lbl("كل الحالات", "All Statuses")}</option>
              {Object.keys(FINDING_STATUS_LABELS).map((st) => (
                <option key={st} value={st}>
                  {lbl(FINDING_STATUS_LABELS[st as keyof typeof FINDING_STATUS_LABELS].ar, FINDING_STATUS_LABELS[st as keyof typeof FINDING_STATUS_LABELS].en)}
                </option>
              ))}
            </select>
            <select
              value={fDept}
              onChange={(e) => setFDept(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold outline-none"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              <option value="ALL">{lbl("كل الأقسام", "All Departments")}</option>
              {COMPLIANCE_DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {lbl(DEPARTMENT_LABELS[d].ar, DEPARTMENT_LABELS[d].en)}
                </option>
              ))}
            </select>
            <select
              value={fDue}
              onChange={(e) => setFDue(e.target.value as any)}
              className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold outline-none"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              <option value="all">{lbl("كل المواعيد", "Any Due Window")}</option>
              <option value="overdue">{lbl("متأخرة فقط", "Overdue Only")}</option>
              <option value="7d">{lbl("خلال 7 أيام", "Due in 7 Days")}</option>
              <option value="30d">{lbl("خلال 30 يوماً", "Due in 30 Days")}</option>
            </select>
          </div>

          <div
            className="rounded-xl border overflow-x-auto"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
          >
            {filteredFindings.length === 0 ? (
              <div className="py-12 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                {lbl("لا توجد ملاحظات مطابقة للتصفية", "No findings match the selected filters")}
              </div>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr
                    className="border-b text-[11px]"
                    style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                  >
                    <th className="p-2.5 text-start font-bold">{lbl("المرجع", "Ref")}</th>
                    <th className="p-2.5 text-start font-bold">{lbl("العنوان والبند", "Finding / Clause")}</th>
                    <th className="p-2.5 text-start font-bold">{lbl("القسم", "Dept")}</th>
                    <th className="p-2.5 text-start font-bold">{lbl("الدرجة", "Severity")}</th>
                    <th className="p-2.5 text-start font-bold">{lbl("الحالة", "Status")}</th>
                    <th className="p-2.5 text-start font-bold">{lbl("الاستحقاق", "Due")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                  {filteredFindings.map((f) => {
                    const eff = getEffectiveFindingStatus(f);
                    return (
                      <tr
                        key={f.id}
                        onClick={() => setSelectedFindingId(f.id)}
                        className="hover:bg-sky-500/5 cursor-pointer"
                      >
                        <td className="p-2.5 font-mono font-bold whitespace-nowrap">{f.ref_no}</td>
                        <td className="p-2.5 min-w-[200px]">
                          <div className="font-bold">{f.title}</div>
                          <div className="font-mono text-[10px]" style={{ color: "var(--text-muted)" }}>
                            {f.clause_ref} · {f.audit_ref}
                          </div>
                        </td>
                        <td className="p-2.5 whitespace-nowrap">
                          {lbl(DEPARTMENT_LABELS[f.department].ar, DEPARTMENT_LABELS[f.department].en)}
                        </td>
                        <td className="p-2.5 whitespace-nowrap">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${SEV_CLS[f.severity]}`}>
                            {lbl(FINDING_SEVERITY_LABELS[f.severity].ar, FINDING_SEVERITY_LABELS[f.severity].en)}
                          </span>
                        </td>
                        <td className="p-2.5 whitespace-nowrap">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${FND_STATUS_CLS[eff]}`}>
                            {lbl(FINDING_STATUS_LABELS[eff].ar, FINDING_STATUS_LABELS[eff].en)}
                          </span>
                        </td>
                        <td className={`p-2.5 font-mono whitespace-nowrap ${eff === "overdue" ? "text-rose-500 font-bold" : ""}`}>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 opacity-60" />
                            {formatDateOnly(f.due_date_utc, useUtc)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ═══ CREATE / EDIT AUDIT MODAL ═══ */}
      {auditModalOpen && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3"
          onClick={() => setAuditModalOpen(false)}
        >
          <form
            dir={isRtl ? "rtl" : "ltr"}
            onSubmit={handleSaveAudit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border p-4 space-y-3 shadow-2xl max-h-[90vh] overflow-y-auto"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold">
                {editingAuditId ? lbl("تعديل التدقيق", "Edit Audit") : lbl("إنشاء تدقيق جديد", "New Audit")}
              </h4>
              <button type="button" onClick={() => setAuditModalOpen(false)} className="p-1 rounded hover:bg-rose-500/10 text-rose-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <input
                required
                placeholder={lbl("عنوان التدقيق (EN)", "Audit Title (EN)")}
                value={auditForm.title_en}
                onChange={(e) => setAuditForm({ ...auditForm, title_en: e.target.value })}
                className="px-3 py-2 rounded-lg border outline-none"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              />
              <input
                placeholder={lbl("عنوان التدقيق (AR)", "Audit Title (AR)")}
                value={auditForm.title_ar}
                onChange={(e) => setAuditForm({ ...auditForm, title_ar: e.target.value })}
                className="px-3 py-2 rounded-lg border outline-none"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              />
              <select
                value={auditForm.audit_type}
                onChange={(e) => setAuditForm({ ...auditForm, audit_type: e.target.value as AuditType })}
                className="px-3 py-2 rounded-lg border font-semibold outline-none"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              >
                {(Object.keys(AUDIT_TYPE_LABELS) as AuditType[]).map((t) => (
                  <option key={t} value={t}>{lbl(AUDIT_TYPE_LABELS[t].ar, AUDIT_TYPE_LABELS[t].en)}</option>
                ))}
              </select>
              <select
                value={auditForm.department}
                onChange={(e) => setAuditForm({ ...auditForm, department: e.target.value as ComplianceDepartment })}
                className="px-3 py-2 rounded-lg border font-semibold outline-none"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              >
                {COMPLIANCE_DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>{lbl(DEPARTMENT_LABELS[d].ar, DEPARTMENT_LABELS[d].en)}</option>
                ))}
              </select>
              <input
                required
                placeholder={lbl("اسم المدقق", "Auditor Name")}
                value={auditForm.auditor_name}
                onChange={(e) => setAuditForm({ ...auditForm, auditor_name: e.target.value })}
                className="px-3 py-2 rounded-lg border outline-none"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              />
              <select
                value={auditForm.auditor_department}
                onChange={(e) => setAuditForm({ ...auditForm, auditor_department: e.target.value })}
                className="px-3 py-2 rounded-lg border font-semibold outline-none"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              >
                <option value="Quality">{lbl("قسم الجودة (مستقل)", "Quality (Independent)")}</option>
                <option value="External Authority">{lbl("جهة خارجية", "External Authority")}</option>
                {COMPLIANCE_DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>{lbl(DEPARTMENT_LABELS[d].ar, DEPARTMENT_LABELS[d].en)}</option>
                ))}
              </select>
              <input
                type="date"
                value={auditForm.scheduled_date_utc}
                onChange={(e) => setAuditForm({ ...auditForm, scheduled_date_utc: e.target.value })}
                className="px-3 py-2 rounded-lg border font-mono outline-none"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              />
              <input
                type="date"
                value={auditForm.due_date_utc}
                onChange={(e) => setAuditForm({ ...auditForm, due_date_utc: e.target.value })}
                className="px-3 py-2 rounded-lg border font-mono outline-none"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              />
            </div>

            <textarea
              rows={2}
              placeholder={lbl("نطاق التدقيق...", "Audit scope...")}
              value={auditForm.scope}
              onChange={(e) => setAuditForm({ ...auditForm, scope: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
              style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
            />

            {hasConflict && (
              <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {lbl(
                    "تعارض مصالح: لا يُسمح للمدقق بتدقيق نفس قسمه!",
                    "Conflict of interest: an auditor cannot audit their own department."
                  )}
                </span>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAuditModalOpen(false)}
                className="px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
                style={{ borderColor: "var(--border-default)" }}
              >
                {lbl("إلغاء", "Cancel")}
              </button>
              <button
                type="submit"
                disabled={hasConflict}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
              >
                {lbl("حفظ التدقيق", "Save Audit")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ═══ QUICK FINDING DRAWER (from Non-Compliant checklist tap) ═══ */}
      {quickFindingItem && activeAudit && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-xs flex justify-end"
          onClick={() => setQuickFindingItem(null)}
        >
          <form
            dir={isRtl ? "rtl" : "ltr"}
            onSubmit={handleSubmitQuickFinding}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-full border-s p-4 flex flex-col gap-3 shadow-2xl overflow-y-auto"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          >
            <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: "var(--border-default)" }}>
              <div>
                <h4 className="text-sm font-bold text-rose-600 dark:text-rose-400">
                  {lbl("تسجيل ملاحظة عدم مطابقة", "Raise Non-Compliant Finding")}
                </h4>
                <div className="font-mono text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                  {activeAudit.ref_no} · {quickFindingItem.clause_ref}
                </div>
              </div>
              <button type="button" onClick={() => setQuickFindingItem(null)} className="p-1.5 rounded border hover:bg-rose-500/10 text-rose-500 cursor-pointer" style={{ borderColor: "var(--border-default)" }}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs flex-1">
              <div className="space-y-1">
                <label className="font-bold text-[11px]">{lbl("درجة الخطورة", "Severity")}</label>
                <select
                  value={qfSeverity}
                  onChange={(e) => setQfSeverity(e.target.value as FindingSeverity)}
                  className="w-full px-3 py-2 rounded-lg border font-bold outline-none"
                  style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                >
                  {(Object.keys(FINDING_SEVERITY_LABELS) as FindingSeverity[]).map((s) => (
                    <option key={s} value={s}>{lbl(FINDING_SEVERITY_LABELS[s].ar, FINDING_SEVERITY_LABELS[s].en)}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-bold text-[11px]">{lbl("عنوان الملاحظة", "Title")}</label>
                <input
                  required
                  value={qfTitle}
                  onChange={(e) => setQfTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border outline-none"
                  style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-[11px]">{lbl("وصف المخالفة", "Description")}</label>
                <textarea
                  rows={3}
                  required
                  value={qfDesc}
                  onChange={(e) => setQfDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border outline-none"
                  style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="font-bold text-[11px]">{lbl("المسؤول", "Owner")}</label>
                  <input
                    value={qfOwner}
                    onChange={(e) => setQfOwner(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border outline-none"
                    style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-[11px]">{lbl("تاريخ الاستحقاق", "Due Date")}</label>
                  <input
                    type="date"
                    value={qfDue}
                    onChange={(e) => setQfDue(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border font-mono outline-none"
                    style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                  />
                </div>
              </div>
              <div className="space-y-1.5 pt-1">
                <input ref={qfFileRef} type="file" className="hidden" onChange={handleQfFile} />
                <button
                  type="button"
                  onClick={() => qfFileRef.current?.click()}
                  className="w-full px-3 py-2 rounded-lg border border-dashed text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-sky-500/5 cursor-pointer"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <Upload className="w-3.5 h-3.5 text-sky-500" />
                  <span>{lbl("إرفاق دليل (اختياري)", "Attach Evidence (optional)")}</span>
                </button>
                {qfEvidence.map((ev) => (
                  <div key={ev.id} className="text-[11px] px-2.5 py-1.5 rounded bg-sky-500/10 flex items-center justify-between">
                    <span className="truncate">{ev.name}</span>
                    <button
                      type="button"
                      onClick={() => setQfEvidence((prev) => prev.filter((x) => x.id !== ev.id))}
                      className="text-rose-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: "var(--border-default)" }}>
              <button
                type="button"
                onClick={() => setQuickFindingItem(null)}
                className="px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer"
                style={{ borderColor: "var(--border-default)" }}
              >
                {lbl("إلغاء", "Cancel")}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                {lbl("تسجيل الملاحظة", "Submit Finding")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ═══ FINDING 3-TAB DETAIL DRAWER ═══ */}
      <FindingDetailDrawer
        finding={selectedFinding}
        history={snapshot.finding_history || []}
        snapshot={snapshot}
        actor={actor}
        useUtc={useUtc}
        isRtl={isRtl}
        lbl={lbl}
        onClose={() => setSelectedFindingId("")}
        onUpdated={setSnapshot}
      />
    </div>
  );
}

export default ComplianceModule;
