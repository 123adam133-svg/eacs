/* ═══════════════════════════════════════════════════════════
 * QUALITY & COMPLIANCE MONITORING (QMS/CMS) — Types
 * Aligned with ICAO / EASA / IOSA workflows
 * ═══════════════════════════════════════════════════════════ */

export type ComplianceRole =
  | "quality_manager"
  | "auditor"
  | "dept_manager"
  | "accountable_manager";

export type ComplianceDepartment =
  | "Flight Ops"
  | "Dispatch"
  | "Maintenance"
  | "Training"
  | "Ground";

export type AuditType = "internal" | "external" | "supplier" | "ramp";

export type AuditStatus =
  | "planned"
  | "in_progress"
  | "pending_review"
  | "closed"
  | "cancelled";

export type ChecklistStatus =
  | "pending"
  | "compliant"
  | "non_compliant"
  | "observation"
  | "na";

export type FindingSeverity = "level_1" | "level_2" | "observation" | "ofi";

export type FindingStatus =
  | "open"
  | "rca_submitted"
  | "capa_in_progress"
  | "pending_verification"
  | "closed";

export type EffectiveFindingStatus = FindingStatus | "overdue";

export type CapaActionType = "containment" | "corrective" | "preventive";
export type CapaActionStatus = "open" | "in_progress" | "completed";

export interface EvidenceAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  uploaded_by: string;
  uploaded_at_utc: string;
  fileId?: string;
  fileUrl?: string;
  viewUrl?: string;
  proxyUrl?: string;
  pendingSync?: boolean;
  dataUrl?: string;
}

export interface ChecklistItem {
  id: string;
  clause_ref: string; // e.g., "EASA ORO.FC.105", "ICAO Annex 6 4.2", "OM-A 8.1"
  standard: "ICAO" | "EASA" | "OM-A" | "IOSA";
  prompt_en: string;
  prompt_ar: string;
  status: ChecklistStatus;
  notes: string;
  finding_id?: string;
}

export interface AuditRecord {
  id: string;
  ref_no: string;
  title_en: string;
  title_ar: string;
  audit_type: AuditType;
  department: ComplianceDepartment;
  status: AuditStatus;
  auditor_name: string;
  auditor_email: string;
  auditor_department: string;
  scheduled_date_utc: string;
  due_date_utc: string;
  scope: string;
  checklist: ChecklistItem[];
  created_at_utc: string;
  updated_at_utc: string;
  closed_at_utc?: string;
  closed_by?: string;
}

export interface CapaAction {
  id: string;
  type: CapaActionType;
  description: string;
  owner: string;
  target_date_utc: string;
  status: CapaActionStatus;
  completed_at_utc?: string;
}

export interface FindingHistoryEntry {
  id: string;
  finding_id: string;
  timestamp_utc: string;
  actor: string;
  actor_role: ComplianceRole;
  action: string;
  details: string;
}

export interface FindingRecord {
  id: string;
  ref_no: string;
  audit_id: string;
  audit_ref: string;
  department: ComplianceDepartment;
  clause_ref: string;
  severity: FindingSeverity;
  status: FindingStatus;
  title: string;
  description: string;
  raised_by: string;
  raised_at_utc: string;
  due_date_utc: string;
  owner: string;
  root_cause_analysis: string;
  evidence: EvidenceAttachment[];
  capa_actions: CapaAction[];
  verified_by?: string;
  verified_at_utc?: string;
  updated_at_utc: string;
}

export interface ComplianceSnapshot {
  version: number;
  audits: AuditRecord[];
  findings: FindingRecord[];
  finding_history: FindingHistoryEntry[];
  updated_at_utc: string;
}

export interface CreateAuditInput {
  title_en: string;
  title_ar: string;
  audit_type: AuditType;
  department: ComplianceDepartment;
  auditor_name: string;
  auditor_email: string;
  auditor_department: string;
  scheduled_date_utc: string;
  due_date_utc: string;
  scope: string;
}

export interface CreateFindingInput {
  audit_id: string;
  audit_ref: string;
  department: ComplianceDepartment;
  clause_ref: string;
  severity: FindingSeverity;
  title: string;
  description: string;
  owner: string;
  due_date_utc: string;
  evidence?: EvidenceAttachment[];
  checklist_item_id?: string;
}

export interface ComplianceActor {
  name: string;
  email: string;
  department: string;
  role: ComplianceRole;
}

export const COMPLIANCE_DEPARTMENTS: ComplianceDepartment[] = [
  "Flight Ops",
  "Dispatch",
  "Maintenance",
  "Training",
  "Ground",
];

export const DEPARTMENT_LABELS: Record<ComplianceDepartment, { ar: string; en: string }> = {
  "Flight Ops": { ar: "عمليات الطيران", en: "Flight Ops" },
  Dispatch: { ar: "الترحيل الجوي", en: "Dispatch" },
  Maintenance: { ar: "الصيانة (CAMO)", en: "Maintenance" },
  Training: { ar: "التدريب", en: "Training" },
  Ground: { ar: "الخدمات الأرضية", en: "Ground" },
};

export const ROLE_LABELS: Record<ComplianceRole, { ar: string; en: string }> = {
  quality_manager: { ar: "مدير الجودة", en: "Quality Manager" },
  auditor: { ar: "مدقق", en: "Auditor" },
  dept_manager: { ar: "مدير قسم", en: "Dept Manager" },
  accountable_manager: { ar: "المدير المسؤول", en: "Accountable Manager" },
};

export const AUDIT_TYPE_LABELS: Record<AuditType, { ar: string; en: string }> = {
  internal: { ar: "داخلي", en: "Internal" },
  external: { ar: "خارجي", en: "External" },
  supplier: { ar: "مورّد", en: "Supplier" },
  ramp: { ar: "تدقيق ساحة (Ramp)", en: "Ramp" },
};

export const AUDIT_STATUS_LABELS: Record<AuditStatus, { ar: string; en: string }> = {
  planned: { ar: "مخطط", en: "Planned" },
  in_progress: { ar: "قيد التنفيذ", en: "In Progress" },
  pending_review: { ar: "بانتظار المراجعة", en: "Pending Review" },
  closed: { ar: "مغلق", en: "Closed" },
  cancelled: { ar: "ملغي", en: "Cancelled" },
};

export const FINDING_SEVERITY_LABELS: Record<FindingSeverity, { ar: string; en: string }> = {
  level_1: { ar: "مستوى 1 (حرج)", en: "Level 1 Critical" },
  level_2: { ar: "مستوى 2", en: "Level 2" },
  observation: { ar: "ملاحظة", en: "Observation" },
  ofi: { ar: "فرصة تحسين", en: "OFI" },
};

export const FINDING_STATUS_LABELS: Record<EffectiveFindingStatus, { ar: string; en: string }> = {
  open: { ar: "مفتوح", en: "Open" },
  rca_submitted: { ar: "تم تقديم RCA", en: "RCA Submitted" },
  capa_in_progress: { ar: "CAPA قيد التنفيذ", en: "CAPA In Progress" },
  pending_verification: { ar: "بانتظار التحقق", en: "Pending Verification" },
  closed: { ar: "مغلق", en: "Closed" },
  overdue: { ar: "متأخر", en: "Overdue" },
};

export const CAPA_TYPE_LABELS: Record<CapaActionType, { ar: string; en: string }> = {
  containment: { ar: "احتواء فوري", en: "Containment" },
  corrective: { ar: "إجراء تصحيحي", en: "Corrective" },
  preventive: { ar: "إجراء وقائي", en: "Preventive" },
};
