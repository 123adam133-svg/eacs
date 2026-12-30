/* ═══════════════════════════════════════════════════════════
 * QUALITY & COMPLIANCE SERVICE LAYER (/src/services/complianceService.ts)
 * Clean separation between UI and persistence/state-machine rules.
 * Persists via existing appConfigAPI (Firestore-backed) + local cache.
 * Can be swapped to Supabase later without touching UI components.
 * ═══════════════════════════════════════════════════════════ */
import {
  appConfigAPI,
  readSheetCache,
  writeSheetCache,
  uploadFile,
  toDisplayImageUrl,
  toDownloadFileUrl,
} from "../api";
import { enqueueOfflineAction, isNavigatorOnline } from "../utils/offlineSyncService";
import { buildDefaultChecklist, createInitialComplianceSnapshot } from "../mocks/compliance";
import type {
  AuditRecord,
  AuditStatus,
  CapaAction,
  CapaActionStatus,
  ChecklistStatus,
  ComplianceActor,
  ComplianceDepartment,
  ComplianceRole,
  ComplianceSnapshot,
  CreateAuditInput,
  CreateFindingInput,
  EffectiveFindingStatus,
  EvidenceAttachment,
  FindingHistoryEntry,
  FindingRecord,
  FindingStatus,
} from "../types/compliance";

const COMPLIANCE_STORAGE_KEY = "AeroOpsComplianceCMS";
const COMPLIANCE_CACHE_KEY = "ComplianceCMS";

const nowUtc = () => new Date().toISOString();
const makeId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

const norm = (v?: string) => String(v || "").trim().toLowerCase();

export const resolveEvidencePreviewUrl = (ev: EvidenceAttachment): string => {
  if (ev.fileId) return toDisplayImageUrl(ev.fileId) || ev.proxyUrl || ev.fileUrl || "";
  if (ev.proxyUrl) return ev.proxyUrl;
  if (ev.fileUrl) return toDisplayImageUrl(ev.fileUrl) || ev.fileUrl;
  return ev.dataUrl || "";
};

export const resolveEvidenceDownloadUrl = (ev: EvidenceAttachment): string => {
  if (ev.fileId) return toDownloadFileUrl(ev.fileId, ev.name) || ev.fileUrl || "";
  if (ev.fileUrl) return toDownloadFileUrl(ev.fileUrl, ev.name) || ev.fileUrl;
  return ev.dataUrl || "";
};

export const uploadComplianceEvidence = async (
  file: File,
  uploadedBy: string
): Promise<EvidenceAttachment> => {
  const baseMeta = {
    id: makeId("ev"),
    name: file.name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: file.size,
    uploaded_by: uploadedBy,
    uploaded_at_utc: nowUtc(),
  };

  if (isNavigatorOnline()) {
    try {
      const res = await uploadFile(file, "compliance-evidence");
      return {
        ...baseMeta,
        name: res.fileName || baseMeta.name,
        mimeType: res.mimeType || baseMeta.mimeType,
        sizeBytes: res.size || baseMeta.sizeBytes,
        fileId: res.fileId || "",
        fileUrl: res.fileUrl || "",
        viewUrl: res.viewUrl || "",
        proxyUrl: res.proxyUrl || "",
        pendingSync: false,
      };
    } catch (err) {
      console.warn("Compliance evidence Drive upload fallback to offline cache:", err);
    }
  }

  // Fallback for offline / failed Drive upload (queued to upload on reconnect)
  const dataUrl = await new Promise<string | undefined>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : undefined);
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
  return {
    ...baseMeta,
    dataUrl,
    pendingSync: true,
  };
};

export const formatTimestamp = (iso: string | undefined, useUtc: boolean, locale = "en-GB"): string => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16);
  if (useUtc) {
    return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)} UTC`;
  }
  return (
    d.toLocaleDateString(locale, { year: "numeric", month: "short", day: "2-digit" }) +
    " " +
    d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false })
  );
};

export const formatDateOnly = (iso: string | undefined, useUtc: boolean): string => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  if (useUtc) return d.toISOString().slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

export const isFindingOverdue = (finding: FindingRecord, nowMs = Date.now()): boolean => {
  if (finding.status === "closed") return false;
  const dueMs = new Date(finding.due_date_utc).getTime();
  return !Number.isNaN(dueMs) && dueMs < nowMs;
};

export const getEffectiveFindingStatus = (
  finding: FindingRecord,
  nowMs = Date.now()
): EffectiveFindingStatus => {
  if (finding.status === "closed") return "closed";
  if (isFindingOverdue(finding, nowMs)) return "overdue";
  return finding.status;
};

export const checkAuditConflict = (
  auditorDepartment: string,
  targetDepartment: ComplianceDepartment
): boolean => {
  const aDept = norm(auditorDepartment);
  const tDept = norm(targetDepartment);
  if (!aDept || !tDept) return false;
  if (aDept === "quality" || aDept === "external authority" || aDept === "qms") return false;
  return aDept === tDept || aDept.includes(tDept) || tDept.includes(aDept);
};

export interface ClosureEligibility {
  canClose: boolean;
  hasRca: boolean;
  hasCompletedCorrective: boolean;
  isQualityManager: boolean;
  reasons: string[];
}

export const evaluateClosureEligibility = (
  finding: FindingRecord,
  role: ComplianceRole
): ClosureEligibility => {
  const hasRca = Boolean(String(finding.root_cause_analysis || "").trim().length > 0);
  const hasCompletedCorrective = (finding.capa_actions || []).some(
    (c) => c.type === "corrective" && c.status === "completed"
  );
  const isQualityManager = role === "quality_manager";
  const reasons: string[] = [];
  if (!hasRca) reasons.push("Root Cause Analysis must be non-empty.");
  if (!hasCompletedCorrective) reasons.push("At least one corrective CAPA action must be completed.");
  if (!isQualityManager) reasons.push("Only a Quality Manager can close a finding.");
  return {
    canClose: hasRca && hasCompletedCorrective && isQualityManager,
    hasRca,
    hasCompletedCorrective,
    isQualityManager,
    reasons,
  };
};

export const resolveComplianceRole = (
  user: any,
  checkPerm?: (u: any, perm: string) => boolean
): ComplianceRole => {
  const has = (p: string) => {
    try {
      return typeof checkPerm === "function" ? Boolean(checkPerm(user, p)) : false;
    } catch {
      return false;
    }
  };
  if (has("*") || has("quality.role_manager") || has("quality.audits_manage") || has("users.perms")) {
    return "quality_manager";
  }
  if (has("quality.role_auditor")) return "auditor";
  if (has("quality.role_dept_manager")) return "dept_manager";
  if (has("quality.role_accountable")) return "accountable_manager";
  const r = norm(user?.role);
  if (r.includes("quality") || r.includes("admin") || r.includes("director")) return "quality_manager";
  if (r.includes("audit")) return "auditor";
  if (r.includes("accountable") || r.includes("ceo") || r.includes("vp")) return "accountable_manager";
  return "dept_manager";
};

const emitUpdated = () => {
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new CustomEvent("aeroops:complianceUpdated"));
    } catch {}
  }
};

const appendHistory = (
  snapshot: ComplianceSnapshot,
  entry: Omit<FindingHistoryEntry, "id" | "timestamp_utc">
): FindingHistoryEntry[] => {
  const next: FindingHistoryEntry = {
    ...entry,
    id: makeId("hist"),
    timestamp_utc: nowUtc(),
  };
  return [next, ...(snapshot.finding_history || [])];
};

const persist = async (snapshot: ComplianceSnapshot): Promise<ComplianceSnapshot> => {
  const stamped: ComplianceSnapshot = { ...snapshot, updated_at_utc: nowUtc() };
  writeSheetCache(COMPLIANCE_CACHE_KEY, stamped);
  emitUpdated();
  if (!isNavigatorOnline()) {
    enqueueOfflineAction({
      type: "SAVE_COMPLIANCE_SNAPSHOT",
      key: COMPLIANCE_STORAGE_KEY,
      payload: { snapshot: stamped },
      labelAr: "مزامنة بيانات الجودة والأدلة",
      labelEn: "Sync QMS/CMS & evidence",
    });
    return stamped;
  }
  try {
    await appConfigAPI.set(COMPLIANCE_STORAGE_KEY, stamped);
  } catch (err) {
    console.warn("ComplianceCMS save deferred to offline outbox:", err);
    enqueueOfflineAction({
      type: "SAVE_COMPLIANCE_SNAPSHOT",
      key: COMPLIANCE_STORAGE_KEY,
      payload: { snapshot: stamped },
      labelAr: "مزامنة بيانات الجودة والأدلة",
      labelEn: "Sync QMS/CMS & evidence",
    });
  }
  return stamped;
};

export const complianceService = {
  getCached(): ComplianceSnapshot {
    const cached = readSheetCache(COMPLIANCE_CACHE_KEY, null);
    if (cached && Array.isArray(cached.audits) && Array.isArray(cached.findings)) {
      return cached as ComplianceSnapshot;
    }
    return createInitialComplianceSnapshot();
  },

  async load(force = false): Promise<ComplianceSnapshot> {
    try {
      const remote = await appConfigAPI.get(COMPLIANCE_STORAGE_KEY, { force });
      if (remote && Array.isArray(remote.audits) && Array.isArray(remote.findings)) {
        writeSheetCache(COMPLIANCE_CACHE_KEY, remote);
        return remote as ComplianceSnapshot;
      }
    } catch {}
    const cached = readSheetCache(COMPLIANCE_CACHE_KEY, null);
    if (cached && Array.isArray(cached.audits) && Array.isArray(cached.findings)) {
      return cached as ComplianceSnapshot;
    }
    const seed = createInitialComplianceSnapshot();
    writeSheetCache(COMPLIANCE_CACHE_KEY, seed);
    return seed;
  },

  async createAudit(
    snapshot: ComplianceSnapshot,
    input: CreateAuditInput,
    actor: ComplianceActor
  ): Promise<{ snapshot: ComplianceSnapshot; audit: AuditRecord }> {
    if (actor.role !== "quality_manager") {
      throw new Error("Only Quality Managers can create audits.");
    }
    if (checkAuditConflict(input.auditor_department, input.department)) {
      throw new Error(
        `Conflict of interest: auditor from ${input.auditor_department} cannot audit ${input.department}.`
      );
    }
    const seq = String((snapshot.audits?.length || 0) + 1).padStart(3, "0");
    const year = new Date().getUTCFullYear();
    const audit: AuditRecord = {
      id: makeId("aud"),
      ref_no: `AUD-${year}-${seq}`,
      title_en: input.title_en.trim() || `${input.department} ${input.audit_type} Audit`,
      title_ar: input.title_ar.trim() || input.title_en.trim() || `تدقيق ${input.department}`,
      audit_type: input.audit_type,
      department: input.department,
      status: "planned",
      auditor_name: input.auditor_name.trim() || actor.name,
      auditor_email: input.auditor_email.trim(),
      auditor_department: input.auditor_department.trim() || "Quality",
      scheduled_date_utc: input.scheduled_date_utc || nowUtc(),
      due_date_utc: input.due_date_utc || nowUtc(),
      scope: input.scope.trim(),
      checklist: buildDefaultChecklist(input.department),
      created_at_utc: nowUtc(),
      updated_at_utc: nowUtc(),
    };
    const next = await persist({
      ...snapshot,
      audits: [audit, ...snapshot.audits],
    });
    return { snapshot: next, audit };
  },

  async updateAudit(
    snapshot: ComplianceSnapshot,
    auditId: string,
    patch: Partial<CreateAuditInput>,
    actor: ComplianceActor
  ): Promise<ComplianceSnapshot> {
    if (actor.role !== "quality_manager") {
      throw new Error("Only Quality Managers can edit audits.");
    }
    const existing = snapshot.audits.find((a) => a.id === auditId);
    if (!existing) throw new Error("Audit not found.");
    const nextDept = patch.department ?? existing.department;
    const nextAudDept = patch.auditor_department ?? existing.auditor_department;
    if (checkAuditConflict(nextAudDept, nextDept)) {
      throw new Error(`Conflict of interest: auditor from ${nextAudDept} cannot audit ${nextDept}.`);
    }
    return persist({
      ...snapshot,
      audits: snapshot.audits.map((a) =>
        a.id === auditId ? { ...a, ...patch, updated_at_utc: nowUtc() } : a
      ),
    });
  },

  async transitionAuditStatus(
    snapshot: ComplianceSnapshot,
    auditId: string,
    nextStatus: AuditStatus,
    actor: ComplianceActor
  ): Promise<ComplianceSnapshot> {
    const allowedTransitions: Record<AuditStatus, AuditStatus[]> = {
      planned: ["in_progress", "cancelled"],
      in_progress: ["pending_review", "cancelled"],
      pending_review: ["closed", "in_progress", "cancelled"],
      closed: [],
      cancelled: ["planned"],
    };
    const audit = snapshot.audits.find((a) => a.id === auditId);
    if (!audit) throw new Error("Audit not found.");
    if (!allowedTransitions[audit.status]?.includes(nextStatus)) {
      throw new Error(`Invalid transition from ${audit.status} to ${nextStatus}.`);
    }
    if ((nextStatus === "closed" || nextStatus === "cancelled") && actor.role !== "quality_manager") {
      throw new Error("Only Quality Managers can close or cancel audits.");
    }
    if (nextStatus === "in_progress" && !["quality_manager", "auditor"].includes(actor.role)) {
      throw new Error("Only Auditors or Quality Managers can start an audit.");
    }
    return persist({
      ...snapshot,
      audits: snapshot.audits.map((a) =>
        a.id === auditId
          ? {
              ...a,
              status: nextStatus,
              updated_at_utc: nowUtc(),
              ...(nextStatus === "closed" ? { closed_at_utc: nowUtc(), closed_by: actor.name } : {}),
            }
          : a
      ),
    });
  },

  async updateChecklistItem(
    snapshot: ComplianceSnapshot,
    auditId: string,
    itemId: string,
    patch: { status?: ChecklistStatus; notes?: string; finding_id?: string },
    actor: ComplianceActor
  ): Promise<ComplianceSnapshot> {
    if (!["quality_manager", "auditor"].includes(actor.role)) {
      throw new Error("Only Auditors or Quality Managers can execute checklists.");
    }
    return persist({
      ...snapshot,
      audits: snapshot.audits.map((a) => {
        if (a.id !== auditId) return a;
        const nextStatus = a.status === "planned" ? "in_progress" : a.status;
        return {
          ...a,
          status: nextStatus,
          updated_at_utc: nowUtc(),
          checklist: a.checklist.map((item) =>
            item.id === itemId ? { ...item, ...patch } : item
          ),
        };
      }),
    });
  },

  async createFinding(
    snapshot: ComplianceSnapshot,
    input: CreateFindingInput,
    actor: ComplianceActor
  ): Promise<{ snapshot: ComplianceSnapshot; finding: FindingRecord }> {
    if (!["quality_manager", "auditor"].includes(actor.role)) {
      throw new Error("Only Auditors or Quality Managers can raise findings.");
    }
    const seq = String((snapshot.findings?.length || 0) + 1).padStart(3, "0");
    const year = new Date().getUTCFullYear();
    const finding: FindingRecord = {
      id: makeId("fnd"),
      ref_no: `FND-${year}-${seq}`,
      audit_id: input.audit_id,
      audit_ref: input.audit_ref,
      department: input.department,
      clause_ref: input.clause_ref.trim(),
      severity: input.severity,
      status: "open",
      title: input.title.trim(),
      description: input.description.trim(),
      raised_by: actor.name,
      raised_at_utc: nowUtc(),
      due_date_utc: input.due_date_utc || nowUtc(),
      owner: input.owner.trim() || `${input.department} Manager`,
      root_cause_analysis: "",
      evidence: input.evidence || [],
      capa_actions: [],
      updated_at_utc: nowUtc(),
    };

    const nextAudits = input.checklist_item_id
      ? snapshot.audits.map((a) =>
          a.id !== input.audit_id
            ? a
            : {
                ...a,
                status: a.status === "planned" ? ("in_progress" as AuditStatus) : a.status,
                updated_at_utc: nowUtc(),
                checklist: a.checklist.map((item) =>
                  item.id === input.checklist_item_id
                    ? { ...item, status: "non_compliant" as ChecklistStatus, finding_id: finding.id }
                    : item
                ),
              }
        )
      : snapshot.audits;

    const nextHistory = appendHistory(snapshot, {
      finding_id: finding.id,
      actor: actor.name,
      actor_role: actor.role,
      action: "finding_created",
      details: `Raised ${finding.severity} finding (${finding.clause_ref}) from ${finding.audit_ref}.`,
    });

    const next = await persist({
      ...snapshot,
      audits: nextAudits,
      findings: [finding, ...snapshot.findings],
      finding_history: nextHistory,
    });
    return { snapshot: next, finding };
  },

  async updateRca(
    snapshot: ComplianceSnapshot,
    findingId: string,
    rcaText: string,
    actor: ComplianceActor
  ): Promise<ComplianceSnapshot> {
    if (!["quality_manager", "dept_manager"].includes(actor.role)) {
      throw new Error("Only Dept Manager or Quality Manager can submit RCA.");
    }
    const existing = snapshot.findings.find((f) => f.id === findingId);
    if (!existing || existing.status === "closed") throw new Error("Finding cannot be edited.");
    const nextStatus: FindingStatus =
      existing.status === "open" && rcaText.trim() ? "rca_submitted" : existing.status;

    const nextHistory = appendHistory(snapshot, {
      finding_id: findingId,
      actor: actor.name,
      actor_role: actor.role,
      action: "rca_submitted",
      details: `Updated Root Cause Analysis (${rcaText.trim().length} chars).`,
    });

    return persist({
      ...snapshot,
      findings: snapshot.findings.map((f) =>
        f.id === findingId
          ? {
              ...f,
              root_cause_analysis: rcaText.trim(),
              status: nextStatus,
              updated_at_utc: nowUtc(),
            }
          : f
      ),
      finding_history: nextHistory,
    });
  },

  async addCapaAction(
    snapshot: ComplianceSnapshot,
    findingId: string,
    action: Omit<CapaAction, "id" | "status">,
    actor: ComplianceActor
  ): Promise<ComplianceSnapshot> {
    if (!["quality_manager", "dept_manager"].includes(actor.role)) {
      throw new Error("Only Dept Manager or Quality Manager can add CAPA actions.");
    }
    const existing = snapshot.findings.find((f) => f.id === findingId);
    if (!existing || existing.status === "closed") throw new Error("Finding cannot be edited.");
    const newAction: CapaAction = {
      ...action,
      id: makeId("capa"),
      status: "open",
    };
    const nextStatus: FindingStatus =
      existing.status === "open" || existing.status === "rca_submitted"
        ? "capa_in_progress"
        : existing.status;

    const nextHistory = appendHistory(snapshot, {
      finding_id: findingId,
      actor: actor.name,
      actor_role: actor.role,
      action: "capa_added",
      details: `Added ${newAction.type} CAPA assigned to ${newAction.owner}.`,
    });

    return persist({
      ...snapshot,
      findings: snapshot.findings.map((f) =>
        f.id === findingId
          ? {
              ...f,
              status: nextStatus,
              capa_actions: [...(f.capa_actions || []), newAction],
              updated_at_utc: nowUtc(),
            }
          : f
      ),
      finding_history: nextHistory,
    });
  },

  async updateCapaStatus(
    snapshot: ComplianceSnapshot,
    findingId: string,
    capaId: string,
    status: CapaActionStatus,
    actor: ComplianceActor
  ): Promise<ComplianceSnapshot> {
    if (!["quality_manager", "dept_manager"].includes(actor.role)) {
      throw new Error("Only Dept Manager or Quality Manager can update CAPA actions.");
    }
    const existing = snapshot.findings.find((f) => f.id === findingId);
    if (!existing || existing.status === "closed") throw new Error("Finding cannot be edited.");
    const target = existing.capa_actions.find((c) => c.id === capaId);
    if (!target) throw new Error("CAPA action not found.");

    const updatedActions = existing.capa_actions.map((c) =>
      c.id === capaId
        ? {
            ...c,
            status,
            ...(status === "completed" ? { completed_at_utc: nowUtc() } : { completed_at_utc: undefined }),
          }
        : c
    );
    const hasCompletedCorrective = updatedActions.some(
      (c) => c.type === "corrective" && c.status === "completed"
    );
    let nextStatus = existing.status;
    if (status === "completed" && hasCompletedCorrective && existing.root_cause_analysis.trim()) {
      nextStatus = "pending_verification";
    } else if (status === "in_progress" && existing.status !== "pending_verification") {
      nextStatus = "capa_in_progress";
    }

    const nextHistory = appendHistory(snapshot, {
      finding_id: findingId,
      actor: actor.name,
      actor_role: actor.role,
      action: "capa_status_changed",
      details: `${target.type} CAPA "${target.description.slice(0, 60)}" -> ${status}.`,
    });

    return persist({
      ...snapshot,
      findings: snapshot.findings.map((f) =>
        f.id === findingId
          ? { ...f, capa_actions: updatedActions, status: nextStatus, updated_at_utc: nowUtc() }
          : f
      ),
      finding_history: nextHistory,
    });
  },

  async addEvidence(
    snapshot: ComplianceSnapshot,
    findingId: string,
    attachment: EvidenceAttachment,
    actor: ComplianceActor
  ): Promise<ComplianceSnapshot> {
    if (!["quality_manager", "auditor", "dept_manager"].includes(actor.role)) {
      throw new Error("Read-only role cannot upload evidence.");
    }
    const existing = snapshot.findings.find((f) => f.id === findingId);
    if (!existing) throw new Error("Finding not found.");

    const nextHistory = appendHistory(snapshot, {
      finding_id: findingId,
      actor: actor.name,
      actor_role: actor.role,
      action: "evidence_uploaded",
      details: `Uploaded evidence file "${attachment.name}".`,
    });

    return persist({
      ...snapshot,
      findings: snapshot.findings.map((f) =>
        f.id === findingId
          ? { ...f, evidence: [...(f.evidence || []), attachment], updated_at_utc: nowUtc() }
          : f
      ),
      finding_history: nextHistory,
    });
  },

  async transitionFindingStatus(
    snapshot: ComplianceSnapshot,
    findingId: string,
    nextStatus: FindingStatus,
    actor: ComplianceActor
  ): Promise<ComplianceSnapshot> {
    const existing = snapshot.findings.find((f) => f.id === findingId);
    if (!existing) throw new Error("Finding not found.");

    if (nextStatus === "closed") {
      const check = evaluateClosureEligibility(existing, actor.role);
      if (!check.canClose) {
        throw new Error(check.reasons.join(" "));
      }
    } else if (!["quality_manager", "dept_manager"].includes(actor.role)) {
      throw new Error("Insufficient permissions to change finding status.");
    }

    const nextHistory = appendHistory(snapshot, {
      finding_id: findingId,
      actor: actor.name,
      actor_role: actor.role,
      action: nextStatus === "closed" ? "finding_closed" : "status_changed",
      details:
        nextStatus === "closed"
          ? `Verified and closed by ${actor.name} (${nowUtc()}).`
          : `Status changed from ${existing.status} to ${nextStatus}.`,
    });

    return persist({
      ...snapshot,
      findings: snapshot.findings.map((f) =>
        f.id === findingId
          ? {
              ...f,
              status: nextStatus,
              updated_at_utc: nowUtc(),
              ...(nextStatus === "closed"
                ? { verified_by: actor.name, verified_at_utc: nowUtc() }
                : {}),
            }
          : f
      ),
      finding_history: nextHistory,
    });
  },

  exportFindingsCsv(snapshot: ComplianceSnapshot, useUtc: boolean): void {
    const headers = [
      "Ref",
      "Audit",
      "Department",
      "Clause",
      "Severity",
      "Status",
      "Title",
      "Owner",
      "Due Date",
      "Verified By",
      "Verified At",
    ];
    const escape = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = snapshot.findings.map((f) => [
      f.ref_no,
      f.audit_ref,
      f.department,
      f.clause_ref,
      f.severity,
      getEffectiveFindingStatus(f),
      f.title,
      f.owner,
      formatTimestamp(f.due_date_utc, useUtc),
      f.verified_by || "",
      f.verified_at_utc ? formatTimestamp(f.verified_at_utc, useUtc) : "",
    ]);
    const csv = [headers, ...rows].map((r) => r.map(escape).join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `AeroOps-QMS-Findings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },
};
