/* ═══════════════════════════════════════════════════════════
 * FINDING DETAIL DRAWER — 3-Tab QMS/CMS Finding Inspector
 * Tabs:
 * 1. Overview & Evidence (clause ref, description, attachments)
 * 2. RCA & CAPA (root cause, containment/corrective/preventive, closure gate)
 * 3. Audit Trail (strictly read-only append-only log in UTC/Local)
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useRef } from "react";
import {
  X,
  FileText,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Lock,
  Plus,
  History,
  ShieldCheck,
  Paperclip,
  Download,
} from "lucide-react";
import {
  CAPA_TYPE_LABELS,
  DEPARTMENT_LABELS,
  FINDING_SEVERITY_LABELS,
  FINDING_STATUS_LABELS,
  ROLE_LABELS,
} from "../../types/compliance";
import type {
  CapaActionStatus,
  CapaActionType,
  ComplianceActor,
  ComplianceSnapshot,
  EvidenceAttachment,
  FindingHistoryEntry,
  FindingRecord,
} from "../../types/compliance";
import {
  complianceService,
  evaluateClosureEligibility,
  formatTimestamp,
  getEffectiveFindingStatus,
  resolveEvidenceDownloadUrl,
  uploadComplianceEvidence,
} from "../../services/complianceService";
import { showToast } from "../../utils/dialog";

const SEV_CLASSES: Record<string, string> = {
  level_1: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
  level_2: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  observation: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30",
  ofi: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
};

const STATUS_CLASSES: Record<string, string> = {
  open: "bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/25",
  overdue: "bg-rose-600 text-white border-rose-700",
  rca_submitted: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  capa_in_progress: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30",
  pending_verification: "bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30",
  closed: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
};

interface Props {
  finding: FindingRecord | null;
  history: FindingHistoryEntry[];
  snapshot: ComplianceSnapshot;
  actor: ComplianceActor;
  useUtc: boolean;
  isRtl: boolean;
  lbl: (ar: string, en: string) => string;
  onClose: () => void;
  onUpdated: (next: ComplianceSnapshot) => void;
}

export function FindingDetailDrawer({
  finding,
  history,
  snapshot,
  actor,
  useUtc,
  isRtl,
  lbl,
  onClose,
  onUpdated,
}: Props) {
  const [tab, setTab] = useState<"overview" | "capa" | "trail">("overview");
  const [rcaDraft, setRcaDraft] = useState("");
  const [capaType, setCapaType] = useState<CapaActionType>("corrective");
  const [capaDesc, setCapaDesc] = useState("");
  const [capaOwner, setCapaOwner] = useState("");
  const [capaDue, setCapaDue] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (finding) {
      setRcaDraft(finding.root_cause_analysis || "");
      setCapaOwner(finding.owner || "");
      const defDue = new Date();
      defDue.setUTCDate(defDue.getUTCDate() + 7);
      setCapaDue(defDue.toISOString().slice(0, 10));
    }
  }, [finding?.id, finding?.root_cause_analysis, finding?.owner]);

  if (!finding) return null;

  const effStatus = getEffectiveFindingStatus(finding);
  const isClosed = finding.status === "closed";
  const canEditRcaCapa = !isClosed && (actor.role === "quality_manager" || actor.role === "dept_manager");
  const canUploadEvidence =
    !isClosed && ["quality_manager", "auditor", "dept_manager"].includes(actor.role);
  const closure = evaluateClosureEligibility(finding, actor.role);

  const findingHistory = history
    .filter((h) => h.finding_id === finding.id)
    .sort((a, b) => String(b.timestamp_utc).localeCompare(String(a.timestamp_utc)));

  const handleSaveRca = async () => {
    if (!rcaDraft.trim()) {
      showToast(lbl("أدخل تحليل السبب الجذري أولاً", "Enter root cause analysis first"), "warning");
      return;
    }
    setBusy(true);
    try {
      const next = await complianceService.updateRca(snapshot, finding.id, rcaDraft, actor);
      onUpdated(next);
      showToast(lbl("تم حفظ تحليل السبب الجذري", "RCA saved"), "success");
    } catch (e: any) {
      showToast(e?.message || "Failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleAddCapa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!capaDesc.trim()) {
      showToast(lbl("أدخل وصف الإجراء", "Enter action description"), "warning");
      return;
    }
    setBusy(true);
    try {
      const next = await complianceService.addCapaAction(
        snapshot,
        finding.id,
        {
          type: capaType,
          description: capaDesc.trim(),
          owner: capaOwner.trim() || finding.owner,
          target_date_utc: capaDue ? `${capaDue}T16:00:00.000Z` : new Date().toISOString(),
        },
        actor
      );
      onUpdated(next);
      setCapaDesc("");
      showToast(lbl("تمت إضافة إجراء CAPA", "CAPA action added"), "success");
    } catch (err: any) {
      showToast(err?.message || "Failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleCapaStatus = async (capaId: string, nextSt: CapaActionStatus) => {
    setBusy(true);
    try {
      const next = await complianceService.updateCapaStatus(
        snapshot,
        finding.id,
        capaId,
        nextSt,
        actor
      );
      onUpdated(next);
      showToast(lbl("تم تحديث حالة الإجراء", "CAPA status updated"), "success");
    } catch (err: any) {
      showToast(err?.message || "Failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      showToast(lbl("الحد الأقصى لحجم الدليل 15 ميجابايت", "Max evidence size is 15 MB"), "warning");
      return;
    }
    setBusy(true);
    try {
      const attachment: EvidenceAttachment = await uploadComplianceEvidence(file, actor.name);
      const next = await complianceService.addEvidence(snapshot, finding.id, attachment, actor);
      onUpdated(next);
      showToast(
        attachment.fileId
          ? lbl("تم رفع الدليل إلى Google Drive بنجاح", "Evidence uploaded to Google Drive")
          : lbl("تم حفظ الدليل محلياً وسيرفع تلقائياً عند الاتصال", "Evidence queued offline for Drive sync"),
        "success"
      );
    } catch (err: any) {
      showToast(err?.message || "Upload failed", "error");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleCloseFinding = async () => {
    if (!closure.canClose) {
      showToast(closure.reasons.join(" • "), "warning");
      return;
    }
    setBusy(true);
    try {
      const next = await complianceService.transitionFindingStatus(
        snapshot,
        finding.id,
        "closed",
        actor
      );
      onUpdated(next);
      showToast(lbl("تم التحقق وإغلاق الملاحظة بنجاح", "Finding verified and closed"), "success");
    } catch (err: any) {
      showToast(err?.message || "Cannot close finding", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9998] bg-slate-950/60 backdrop-blur-xs flex justify-end"
      onClick={onClose}
    >
      <div
        dir={isRtl ? "rtl" : "ltr"}
        className="w-full max-w-2xl h-full flex flex-col border-s shadow-2xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
          color: "var(--text-primary)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-start justify-between gap-3 shrink-0"
          style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
        >
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-500/15">
                {finding.ref_no}
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${SEV_CLASSES[finding.severity] || ""}`}>
                {lbl(
                  FINDING_SEVERITY_LABELS[finding.severity].ar,
                  FINDING_SEVERITY_LABELS[finding.severity].en
                )}
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${STATUS_CLASSES[effStatus] || ""}`}>
                {lbl(FINDING_STATUS_LABELS[effStatus].ar, FINDING_STATUS_LABELS[effStatus].en)}
              </span>
            </div>
            <h3 className="text-sm font-bold leading-snug">{finding.title}</h3>
            <div className="text-[11px] flex flex-wrap gap-x-3 gap-y-0.5" style={{ color: "var(--text-muted)" }}>
              <span>{lbl(DEPARTMENT_LABELS[finding.department].ar, DEPARTMENT_LABELS[finding.department].en)}</span>
              <span className="font-mono">{finding.clause_ref}</span>
              <span className="font-mono">{finding.audit_ref}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border hover:bg-rose-500/10 text-rose-500 cursor-pointer shrink-0"
            style={{ borderColor: "var(--border-default)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div
          className="px-4 pt-2 border-b flex items-center gap-1 overflow-x-auto shrink-0"
          style={{ borderColor: "var(--border-default)" }}
        >
          {[
            { id: "overview" as const, icon: FileText, label: lbl("نظرة عامة والأدلة", "Overview & Evidence") },
            { id: "capa" as const, icon: ShieldCheck, label: lbl("RCA و CAPA", "RCA & CAPA") },
            { id: "trail" as const, icon: History, label: lbl("سجل التتبع", "Audit Trail") },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-2 text-xs font-bold flex items-center gap-1.5 border-b-2 transition whitespace-nowrap cursor-pointer ${
                  active ? "border-sky-500 text-sky-600 dark:text-sky-400" : "border-transparent opacity-70 hover:opacity-100"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                {t.id === "trail" && (
                  <span className="font-mono text-[10px] opacity-75">({findingHistory.length})</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {tab === "overview" && (
            <>
              <div
                className="rounded-xl border p-3.5 space-y-2"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              >
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  <div>
                    <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                      {lbl("المسؤول عن المعالجة", "Owner")}
                    </div>
                    <div className="font-bold">{finding.owner}</div>
                  </div>
                  <div>
                    <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                      {lbl("تاريخ الاستحقاق", "Due Date")}
                    </div>
                    <div className={`font-mono font-bold ${effStatus === "overdue" ? "text-rose-500" : ""}`}>
                      {formatTimestamp(finding.due_date_utc, useUtc)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                      {lbl("رُفعت بواسطة", "Raised By")}
                    </div>
                    <div className="font-bold">{finding.raised_by}</div>
                  </div>
                </div>
                <div className="pt-2 border-t text-xs leading-relaxed" style={{ borderColor: "var(--border-default)" }}>
                  {finding.description}
                </div>
                {isClosed && (
                  <div className="mt-2 px-3 py-2 rounded-lg bg-emerald-500/12 border border-emerald-500/30 text-[11px] text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {lbl("مغلقة وموثقة بواسطة", "Verified & closed by")} <b>{finding.verified_by}</b>{" "}
                      ({formatTimestamp(finding.verified_at_utc, useUtc)})
                    </span>
                  </div>
                )}
              </div>

              {/* Evidence Attachments */}
              <div
                className="rounded-xl border p-3.5 space-y-2.5"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-sky-500" />
                    <span>{lbl("المرفقات والأدلة", "Evidence Attachments")} ({finding.evidence.length})</span>
                  </h4>
                  {canUploadEvidence && (
                    <>
                      <input
                        ref={fileRef}
                        type="file"
                        className="hidden"
                        onChange={handleFileChange}
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => fileRef.current?.click()}
                        className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" />
                        <span>{lbl("رفع دليل", "Upload")}</span>
                      </button>
                    </>
                  )}
                </div>

                {finding.evidence.length === 0 ? (
                  <div className="py-5 text-center text-[11px]" style={{ color: "var(--text-muted)" }}>
                    {lbl("لا توجد مرفقات حتى الآن", "No evidence attached yet")}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {finding.evidence.map((ev) => (
                      <div
                        key={ev.id}
                        className="p-2.5 rounded-lg border flex items-center justify-between gap-2 text-xs"
                        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{ev.name}</div>
                          <div className="text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>
                            {(ev.sizeBytes / 1024).toFixed(1)} KB · {ev.uploaded_by} ·{" "}
                            {formatTimestamp(ev.uploaded_at_utc, useUtc)}
                            {ev.fileId ? " · Google Drive" : ev.pendingSync ? " · Pending Sync" : ""}
                          </div>
                        </div>
                        {resolveEvidenceDownloadUrl(ev) && (
                          <a
                            href={resolveEvidenceDownloadUrl(ev)}
                            download={ev.name}
                            target={ev.fileId ? "_blank" : undefined}
                            rel={ev.fileId ? "noopener noreferrer" : undefined}
                            className="p-1.5 rounded-lg border hover:bg-sky-500/10 text-sky-500 shrink-0"
                            style={{ borderColor: "var(--border-default)" }}
                            title={lbl("تحميل", "Download")}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === "capa" && (
            <>
              {/* RCA */}
              <div
                className="rounded-xl border p-3.5 space-y-2"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              >
                <h4 className="text-xs font-bold">
                  {lbl("تحليل السبب الجذري (RCA)", "Root Cause Analysis (RCA)")}
                </h4>
                <textarea
                  rows={3}
                  value={rcaDraft}
                  disabled={!canEditRcaCapa}
                  onChange={(e) => setRcaDraft(e.target.value)}
                  placeholder={lbl("اكتب السبب الجذري للملاحظة...", "Describe the root cause...")}
                  className="w-full p-2.5 rounded-lg border text-xs outline-none resize-y disabled:opacity-70"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
                {canEditRcaCapa && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSaveRca}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {lbl("حفظ RCA", "Save RCA")}
                    </button>
                  </div>
                )}
              </div>

              {/* CAPA List */}
              <div
                className="rounded-xl border p-3.5 space-y-2.5"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              >
                <h4 className="text-xs font-bold">
                  {lbl("الإجراءات التصحيحية والوقائية (CAPA)", "CAPA Actions")} ({finding.capa_actions.length})
                </h4>

                {finding.capa_actions.length === 0 ? (
                  <div className="py-4 text-center text-[11px]" style={{ color: "var(--text-muted)" }}>
                    {lbl("لا توجد إجراءات مسجلة", "No CAPA actions logged yet")}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {finding.capa_actions.map((c) => (
                      <div
                        key={c.id}
                        className="p-2.5 rounded-lg border space-y-1.5"
                        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-500/12 text-sky-600 dark:text-sky-400">
                            {lbl(CAPA_TYPE_LABELS[c.type].ar, CAPA_TYPE_LABELS[c.type].en)}
                          </span>
                          <select
                            disabled={!canEditRcaCapa || busy}
                            value={c.status}
                            onChange={(e) => handleCapaStatus(c.id, e.target.value as CapaActionStatus)}
                            className="px-2 py-1 rounded border text-[10.5px] font-bold outline-none disabled:opacity-70"
                            style={{
                              backgroundColor: "var(--bg-app)",
                              borderColor: "var(--border-default)",
                              color: "var(--text-primary)",
                            }}
                          >
                            <option value="open">{lbl("مفتوح", "Open")}</option>
                            <option value="in_progress">{lbl("قيد التنفيذ", "In Progress")}</option>
                            <option value="completed">{lbl("مكتمل", "Completed")}</option>
                          </select>
                        </div>
                        <p className="text-xs leading-snug">{c.description}</p>
                        <div className="text-[10px] flex flex-wrap gap-3" style={{ color: "var(--text-muted)" }}>
                          <span>{c.owner}</span>
                          <span className="font-mono">{formatTimestamp(c.target_date_utc, useUtc)}</span>
                          {c.completed_at_utc && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              ✓ {formatTimestamp(c.completed_at_utc, useUtc)}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {canEditRcaCapa && (
                  <form
                    onSubmit={handleAddCapa}
                    className="pt-2.5 border-t space-y-2"
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={capaType}
                        onChange={(e) => setCapaType(e.target.value as CapaActionType)}
                        className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold outline-none"
                        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                      >
                        <option value="containment">{lbl("احتواء فوري", "Containment")}</option>
                        <option value="corrective">{lbl("إجراء تصحيحي", "Corrective")}</option>
                        <option value="preventive">{lbl("إجراء وقائي", "Preventive")}</option>
                      </select>
                      <input
                        type="text"
                        value={capaOwner}
                        onChange={(e) => setCapaOwner(e.target.value)}
                        placeholder={lbl("المسؤول", "Owner")}
                        className="px-2.5 py-1.5 rounded-lg border text-xs outline-none"
                        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                      />
                      <input
                        type="date"
                        value={capaDue}
                        onChange={(e) => setCapaDue(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border text-xs font-mono outline-none"
                        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                      />
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={capaDesc}
                        onChange={(e) => setCapaDesc(e.target.value)}
                        placeholder={lbl("وصف الإجراء المطلوب...", "Action description...")}
                        className="flex-1 px-2.5 py-1.5 rounded-lg border text-xs outline-none"
                        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{lbl("إضافة", "Add")}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Closure Rules Gate */}
              {!isClosed && (
                <div
                  className="rounded-xl border p-3.5 space-y-2"
                  style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                >
                  <h4 className="text-xs font-bold flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-500" />
                    <span>{lbl("شروط إغلاق الملاحظة", "Closure Gate Rules")}</span>
                  </h4>
                  <div className="space-y-1 text-[11px]">
                    {[
                      { ok: closure.hasRca, label: lbl("تحليل السبب الجذري (RCA) مكتمل", "Root Cause Analysis is non-empty") },
                      {
                        ok: closure.hasCompletedCorrective,
                        label: lbl("إجراء تصحيحي (Corrective) واحد مكتمل على الأقل", "At least one corrective CAPA is completed"),
                      },
                      {
                        ok: closure.isQualityManager,
                        label: lbl("صلاحية مدير الجودة (Quality Manager) للتحقق والإغلاق", "Only Quality Manager can close finding"),
                      },
                    ].map((rule) => (
                      <div key={rule.label} className="flex items-center gap-2">
                        {rule.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        )}
                        <span className={rule.ok ? "text-emerald-600 dark:text-emerald-400 font-semibold" : "opacity-75"}>
                          {rule.label}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      disabled={!closure.canClose || busy}
                      onClick={handleCloseFinding}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{lbl("التحقق وإغلاق الملاحظة", "Verify & Close Finding")}</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {tab === "trail" && (
            <div className="space-y-2">
              <div
                className="px-3 py-2 rounded-lg border text-[11px] flex items-center gap-2"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)", color: "var(--text-muted)" }}
              >
                <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>
                  {lbl(
                    "سجل تتبع غير قابل للتعديل أو الحذف (إضافة فقط — للعرض فقط)",
                    "Immutable append-only audit trail (read-only, no edit or delete)"
                  )}
                </span>
              </div>
              {findingHistory.length === 0 ? (
                <div className="py-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                  {lbl("لا توجد سجلات بعد", "No history entries yet")}
                </div>
              ) : (
                <div className="space-y-2">
                  {findingHistory.map((h) => (
                    <div
                      key={h.id}
                      className="p-3 rounded-xl border space-y-1"
                      style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[11px] font-bold">
                          {h.actor}{" "}
                          <span className="text-[10px] font-normal opacity-70">
                            ({lbl(ROLE_LABELS[h.actor_role]?.ar || h.actor_role, ROLE_LABELS[h.actor_role]?.en || h.actor_role)})
                          </span>
                        </span>
                        <span className="font-mono text-[10px] flex items-center gap-1" style={{ color: "var(--text-muted)" }}>
                          <Clock className="w-3 h-3" />
                          {formatTimestamp(h.timestamp_utc, useUtc)}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono uppercase tracking-wider text-sky-600 dark:text-sky-400 font-bold">
                        {h.action}
                      </div>
                      <p className="text-xs leading-snug" style={{ color: "var(--text-primary)" }}>
                        {h.details}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default FindingDetailDrawer;
