/* ═══════════════════════════════════════════════════════════
 * USER PROFILE VIEW — Edge-to-Edge Full-Page Compact Layout
 * Triggered from Top Header Bar / Sidebar User Button.
 * Displays Account Info, RBAC Access, Linked Crew + Training Snapshot,
 * and Attached Documents tightly organized on a single full screen.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo, useEffect } from "react";
import {
  X,
  User,
  Mail,
  Phone,
  Briefcase,
  Shield,
  Calendar,
  FileText,
  Download,
  Eye,
  Lock,
  Award,
  Hash,
  Paperclip,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  Plane,
  Building2,
  GraduationCap,
  ArrowLeft,
} from "lucide-react";
import { useBiText } from "../contexts";
import {
  getRoleLabel,
  getRoleIcon,
  getRoleColor,
  getUserPermissions,
} from "../config/permissions";
import {
  getCrewAssignedAircrafts,
  resolveCrewTrainingTrack,
  TRAINING_TRACKS,
  TRAINING_TYPES,
} from "../config/constants";
import { PdfCanvasViewer } from "./ui/PdfCanvasViewer";
import { toDisplayImageUrl, toDownloadFileUrl } from "../api";
import { daysUntil } from "../utils/helpers";

function normalizeAttachments(val) {
  if (!val) return [];
  if (Array.isArray(val))
    return val.filter((x) => x && !(typeof x === "object" && x.__aeroMeta === true));
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed)
        ? parsed.filter((x) => x && !(typeof x === "object" && x.__aeroMeta === true))
        : [];
    } catch {
      return [];
    }
  }
  return [];
}

const fmtDate = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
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
  return `${String(d.getUTCDate()).padStart(2, "0")}-${
    months[d.getUTCMonth()]
  }-${d.getUTCFullYear()}`;
};

const formatFileSize = (bytes) => {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const expiryToneClass = (iso) => {
  if (!iso) return "";
  const d = daysUntil(iso);
  if (d === null) return "";
  if (d < 0) return "text-rose-600 dark:text-rose-400 font-bold";
  if (d <= 30) return "text-amber-600 dark:text-amber-400 font-bold";
  return "text-emerald-600 dark:text-emerald-400";
};

/**
 * @param {{ user: any, crew?: any[], training?: any[], settings?: any, onClose?: () => void }} props
 */
export function UserProfileModal({
  user,
  crew = /** @type {any[]} */ ([]),
  training = /** @type {any[]} */ ([]),
  settings,
  onClose,
}) {
  const lbl = useBiText();
  const [previewDoc, setPreviewDoc] = useState(null);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        if (previewDoc) {
          setPreviewDoc(null);
        } else {
          onClose?.();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewDoc, onClose]);

  const linkedCrew = useMemo(() => {
    if (!user || !Array.isArray(crew)) return null;
    return (
      crew.find(
        (c) =>
          String(c.id) === String(user.crewId) ||
          (c.empNo &&
            user.username &&
            String(c.empNo).replace(/^#/, "") === String(user.username)) ||
          (c.email &&
            user.email &&
            c.email.toLowerCase() === user.email.toLowerCase())
      ) || null
    );
  }, [user, crew]);

  const memberTrainings = useMemo(() => {
    if (!linkedCrew || !Array.isArray(training)) return [];
    return training
      .filter((tr) => String(tr.crewId) === String(linkedCrew.id))
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }, [linkedCrew, training]);

  const trainingStats = useMemo(() => {
    let valid = 0;
    let expiring = 0;
    let expired = 0;
    memberTrainings.forEach((tr) => {
      if (!tr.expiryDate) {
        if (tr.result === "PASS") valid += 1;
        return;
      }
      const d = daysUntil(tr.expiryDate);
      if (d !== null && d < 0) expired += 1;
      else if (d !== null && d <= 60) expiring += 1;
      else valid += 1;
    });
    return { total: memberTrainings.length, valid, expiring, expired };
  }, [memberTrainings]);

  const attachments = useMemo(() => {
    if (!user) return [];
    const fromUser = normalizeAttachments(user.attachments);
    const fromCrew = normalizeAttachments(linkedCrew?.attachments);
    const fromTraining = memberTrainings
      .filter((tr) => tr.certificate && (/^https?:\/\//i.test(tr.certificate) || String(tr.certificate).startsWith("/api/")))
      .map((tr) => ({
        name: `${tr.title || TRAINING_TYPES[tr.type]?.label_en || tr.type || "Training Certificate"}`,
        url: tr.certificate,
        size: 0,
        type: "application/pdf",
        isTrainingCert: true,
        date: tr.expiryDate || tr.date,
      }));
    const all = [...fromUser, ...fromCrew, ...fromTraining];
    const seen = new Set();
    return all.filter((a) => {
      const key = a.url || a.fileUrl || a.name;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [user, linkedCrew, memberTrainings]);

  const effectivePerms = useMemo(() => {
    if (!user) return [];
    return getUserPermissions(user);
  }, [user]);

  if (!user) return null;

  const roleColor = getRoleColor(user.role);
  const roleIcon = getRoleIcon(user.role);
  const roleLabel = lbl(getRoleLabel(user.role, "ar"), getRoleLabel(user.role, "en"));
  const operatorCode = settings?.companyCode || "5A-GAK";
  const qualifiedAircraft = linkedCrew ? getCrewAssignedAircrafts(linkedCrew) : [];
  const crewTrackKey = linkedCrew ? resolveCrewTrainingTrack(linkedCrew) : "all";
  const crewTrackMeta =
    TRAINING_TRACKS.find((tr) => tr.key === crewTrackKey) || TRAINING_TRACKS[0];

  const basicInfo = [
    {
      icon: User,
      label: lbl("الاسم الكامل", "Full Name"),
      value: user.fullName || user.name || "—",
    },
    {
      icon: Hash,
      label: lbl("اسم المستخدم", "Username"),
      value: `@${user.username || "—"}${user.empNo ? ` · #${user.empNo}` : ""}`,
      mono: true,
    },
    {
      icon: Briefcase,
      label: lbl("المسمى الوظيفي", "Job Title"),
      value: user.jobTitle || linkedCrew?.role || "—",
    },
    {
      icon: Building2,
      label: lbl("القسم والمحطة", "Dept / Base"),
      value:
        [user.department, user.base || linkedCrew?.base].filter(Boolean).join(" · ") ||
        operatorCode,
    },
    {
      icon: Shield,
      label: lbl("الدور", "Role"),
      value: (
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-bold border ${roleColor}`}
        >
          <span>{roleIcon}</span>
          <span>{roleLabel}</span>
        </span>
      ),
    },
    {
      icon: Mail,
      label: lbl("البريد", "Email"),
      value: user.email || linkedCrew?.email || "—",
      link: user.email ? `mailto:${user.email}` : null,
      mono: true,
    },
    {
      icon: Phone,
      label: lbl("الهاتف / واتساب", "Phone / WhatsApp"),
      value:
        [user.phone || linkedCrew?.phone, user.whatsapp].filter(Boolean).join(" · ") ||
        "—",
      link: user.phone ? `tel:${user.phone}` : null,
      mono: true,
    },
    {
      icon: Calendar,
      label: lbl("تاريخ التعيين / الانضمام", "Hire / Joined"),
      value: fmtDate(user.hireDate || user.createdAt || linkedCrew?.hireDate || linkedCrew?.joinDate),
      mono: true,
    },
  ];

  const extraPersonalInfo = [
    user.nationality || linkedCrew?.nationality
      ? { label: lbl("الجنسية", "Nationality"), value: user.nationality || linkedCrew?.nationality }
      : null,
    user.dob || linkedCrew?.dob
      ? { label: lbl("تاريخ الميلاد", "Birth Date"), value: fmtDate(user.dob || linkedCrew?.dob), mono: true }
      : null,
    user.nationalId
      ? { label: lbl("الرقم الوطني", "National ID"), value: user.nationalId, mono: true }
      : null,
    user.passportNo || linkedCrew?.passportNo
      ? {
          label: lbl("جواز السفر", "Passport"),
          value: [user.passportNo || linkedCrew?.passportNo, user.passportExpiry ? fmtDate(user.passportExpiry) : ""].filter(Boolean).join(" · "),
          mono: true,
        }
      : null,
    user.bloodType
      ? { label: lbl("فصيلة الدم", "Blood Type"), value: user.bloodType, mono: true }
      : null,
    user.address || linkedCrew?.address
      ? { label: lbl("العنوان", "Address"), value: user.address || linkedCrew?.address }
      : null,
    user.emergencyContact || user.emergencyPhone
      ? {
          label: lbl("جهة الطوارئ", "Emergency"),
          value: [user.emergencyContact, user.emergencyPhone, user.emergencyRelation].filter(Boolean).join(" · "),
          mono: true,
        }
      : null,
    user.notes
      ? { label: lbl("ملاحظات", "Notes"), value: user.notes }
      : null,
  ].filter(Boolean);

  const crewInfo = linkedCrew
    ? [
        {
          label: lbl("الرقم الوظيفي", "Emp No"),
          value: linkedCrew.empNo || `#${linkedCrew.id}`,
          mono: true,
        },
        {
          label: lbl("الرتبة / البوزشن", "Rank / Position"),
          value: linkedCrew.role || linkedCrew.position || "—",
        },
        {
          label: lbl("القاعدة", "Base"),
          value: linkedCrew.base || "HLLM",
          mono: true,
        },
        {
          label: lbl("الجنسية", "Nationality"),
          value: linkedCrew.nationality || "—",
        },
        {
          label: lbl("رقم الجواز", "Passport No"),
          value: linkedCrew.passportNo || "—",
          mono: true,
        },
        {
          label: lbl("انتهاء الجواز", "Passport Exp"),
          value: fmtDate(linkedCrew.passportExpiry),
          mono: true,
          tone: expiryToneClass(linkedCrew.passportExpiry),
        },
        {
          label: lbl("رقم الرخصة", "License No"),
          value: linkedCrew.licenseNo || "—",
          mono: true,
        },
        {
          label: lbl("انتهاء الرخصة", "License Exp"),
          value: fmtDate(linkedCrew.licenseExpiry),
          mono: true,
          tone: expiryToneClass(linkedCrew.licenseExpiry),
        },
        {
          label: lbl("الفحص الطبي", "Medical Exp"),
          value: fmtDate(linkedCrew.medicalExpiry),
          mono: true,
          tone: expiryToneClass(linkedCrew.medicalExpiry),
        },
        {
          label: lbl("مسار التدريب", "Track"),
          value: lbl(crewTrackMeta.label_ar, crewTrackMeta.label_en),
        },
      ]
    : [];

  return (
    <div
      className="fixed inset-0 z-[100] w-screen h-screen flex flex-col overflow-hidden"
      style={{
        backgroundColor: "var(--bg-app)",
        color: "var(--text-primary)",
      }}
    >
      {/* ═══ FULL-PAGE SLIM TOP BAR ═══ */}
      <header
        className="px-3 py-2 flex items-center justify-between gap-3 shrink-0"
        style={{
          backgroundColor: "var(--bg-card)",
          borderBottom: "1px solid var(--border-default)",
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold shrink-0 overflow-hidden"
            style={{
              background: "var(--brand-gradient)",
              color: "#fff",
            }}
          >
            {toDisplayImageUrl(user.avatar) ? (
              <img
                src={toDisplayImageUrl(user.avatar)}
                alt={user.fullName}
                className="w-full h-full object-cover"
              />
            ) : (
              <span>{(user.fullName || user.username || "?")[0].toUpperCase()}</span>
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1
                className="text-sm sm:text-base font-bold truncate"
                style={{ color: "var(--text-primary)" }}
              >
                {user.fullName || user.username || "User"}
              </h1>
              <span
                className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold"
                style={{
                  backgroundColor: "var(--bg-app)",
                  border: "1px solid var(--border-default)",
                  color: "var(--brand-primary)",
                }}
              >
                @{user.username}
              </span>
              <span
                className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold"
                style={{
                  backgroundColor: "var(--bg-app)",
                  border: "1px solid var(--border-default)",
                  color: "var(--text-muted)",
                }}
              >
                {operatorCode}
              </span>
              {user.active !== false ? (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{lbl("نشط", "Active")}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                  <AlertCircle className="w-3 h-3" />
                  <span>{lbl("موقوف", "Inactive")}</span>
                </span>
              )}
            </div>
            <div
              className="text-[11px] flex items-center gap-2 truncate"
              style={{ color: "var(--text-muted)" }}
            >
              <span>{lbl("الملف الشخصي والبيانات المعتمدة", "Personal Profile & Credentials")}</span>
              {linkedCrew && (
                <span>
                  · {linkedCrew.empNo || linkedCrew.role}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition hover:opacity-90 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-app)",
              border: "1px solid var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
            <span>{lbl("رجوع للنظام", "Back")}</span>
          </button>
        </div>
      </header>

      {/* ═══ FULL-PAGE COMPACT 12-COL SINGLE-SCREEN BODY ═══ */}
      <div className="flex-1 overflow-y-auto p-2.5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 h-full">
          {/* ── COL 1: ACCOUNT & ACCESS (4 cols) ── */}
          <div
            className="lg:col-span-4 rounded-xl p-2.5 flex flex-col justify-between gap-2"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-default)",
            }}
          >
            <div className="space-y-2">
              <div
                className="flex items-center justify-between pb-1.5"
                style={{ borderBottom: "1px solid var(--border-default)" }}
              >
                <h3
                  className="text-xs font-bold flex items-center gap-1.5"
                  style={{ color: "var(--text-primary)" }}
                >
                  <User className="w-3.5 h-3.5 text-sky-500" />
                  <span>{lbl("بيانات الحساب والصلاحيات", "Account & Access")}</span>
                </h3>
                <span
                  className="text-[10px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  ID: {user.id || user.uid || "—"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {basicInfo.map((row, idx) => {
                  const Icon = row.icon;
                  return (
                    <div
                      key={idx}
                      className="p-2 rounded-lg text-xs min-w-0"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        border: "1px solid var(--border-default)",
                      }}
                    >
                      <div
                        className="text-[9.5px] font-bold flex items-center gap-1 mb-0.5 truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <Icon className="w-3 h-3 shrink-0 text-sky-500" />
                        <span className="truncate">{row.label}</span>
                      </div>
                      <div
                        className={`font-semibold truncate ${
                          row.mono ? "font-mono tabular-nums text-[11px]" : ""
                        }`}
                        style={{ color: "var(--text-primary)" }}
                      >
                        {row.link ? (
                          <a
                            href={row.link}
                            className="text-sky-600 dark:text-sky-400 hover:underline"
                          >
                            {row.value}
                          </a>
                        ) : (
                          row.value
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {extraPersonalInfo.length > 0 && (
                <div className="grid grid-cols-2 gap-1.5">
                  {extraPersonalInfo.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-1.5 px-2 rounded-lg text-xs min-w-0"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        border: "1px solid var(--border-default)",
                      }}
                    >
                      <div
                        className="text-[9.5px] font-bold truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {item.label}
                      </div>
                      <div
                        className={`font-semibold truncate text-[11px] ${
                          item.mono ? "font-mono tabular-nums" : ""
                        }`}
                        style={{ color: "var(--text-primary)" }}
                        title={String(item.value || "")}
                      >
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Access & Interface Summary */}
              <div
                className="p-2 rounded-lg text-xs space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-app)",
                  border: "1px solid var(--border-default)",
                }}
              >
                <div
                  className="text-[10px] font-bold flex items-center justify-between"
                  style={{ color: "var(--text-muted)" }}
                >
                  <span>{lbl("نطاق الوصول والصلاحيات", "Access & Permissions Scope")}</span>
                  <span className="font-mono tabular-nums font-bold text-sky-600 dark:text-sky-400">
                    {effectivePerms.includes("*")
                      ? lbl("وصول كامل (*)", "Full Access (*)")
                      : `${effectivePerms.length} ${lbl("صلاحية", "perms")}`}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1 text-[10px] font-mono">
                  {(effectivePerms.includes("*") || effectivePerms.includes("crew.portal")) && (
                    <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400 font-bold">
                      Crew Portal
                    </span>
                  )}
                  {(effectivePerms.includes("*") || effectivePerms.includes("training.view")) && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold">
                      Training
                    </span>
                  )}
                  {(effectivePerms.includes("*") || effectivePerms.includes("camo.view")) && (
                    <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-600 dark:text-purple-400 font-bold">
                      CAMO
                    </span>
                  )}
                  {(effectivePerms.includes("*") || effectivePerms.includes("schedule.view")) && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold">
                      Schedule
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div
              className="p-2 rounded-lg text-[10.5px] flex items-center gap-1.5"
              style={{
                backgroundColor: "var(--bg-app)",
                border: "1px solid var(--border-default)",
                color: "var(--text-muted)",
              }}
            >
              <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>
                {lbl(
                  "للتعديل أو تحديث الصلاحيات يرجى التواصل مع إدارة النظام",
                  "Contact system admin to update personal or access data"
                )}
              </span>
            </div>
          </div>

          {/* ── COL 2: CREW QUALIFICATIONS & TRAINING SNAPSHOT (4 cols) ── */}
          <div
            className="lg:col-span-4 rounded-xl p-2.5 flex flex-col justify-between gap-2"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-default)",
            }}
          >
            <div className="space-y-2">
              <div
                className="flex items-center justify-between pb-1.5"
                style={{ borderBottom: "1px solid var(--border-default)" }}
              >
                <h3
                  className="text-xs font-bold flex items-center gap-1.5"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Award className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{lbl("البيانات التشغيلية والتدريب", "Crew & Training Summary")}</span>
                </h3>
                {linkedCrew && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-mono font-bold uppercase">
                    {linkedCrew.role || "CREW"}
                  </span>
                )}
              </div>

              {linkedCrew ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-1.5">
                    {crewInfo.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-1.5 px-2 rounded-lg text-xs min-w-0"
                        style={{
                          backgroundColor: "var(--bg-app)",
                          border: "1px solid var(--border-default)",
                        }}
                      >
                        <div
                          className="text-[9.5px] font-bold truncate"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {item.label}
                        </div>
                        <div
                          className={`font-semibold truncate text-[11px] ${
                            item.mono ? "font-mono tabular-nums" : ""
                          } ${item.tone || ""}`}
                          style={!item.tone ? { color: "var(--text-primary)" } : undefined}
                        >
                          {item.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  {qualifiedAircraft.length > 0 && (
                    <div
                      className="p-2 rounded-lg text-xs"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        border: "1px solid var(--border-default)",
                      }}
                    >
                      <div
                        className="text-[9.5px] font-bold mb-1 flex items-center gap-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <Plane className="w-3 h-3 text-sky-500" />
                        <span>{lbl("الطائرات المؤهل عليها:", "Qualified Aircraft:")}</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {qualifiedAircraft.map((ac, idx) => (
                          <span
                            key={idx}
                            className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400 font-mono text-[10px] font-bold"
                          >
                            {ac}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Compact Training Snapshot */}
                  <div
                    className="p-2 rounded-lg text-xs space-y-1.5"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      border: "1px solid var(--border-default)",
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="text-[10px] font-bold flex items-center gap-1"
                        style={{ color: "var(--text-primary)" }}
                      >
                        <GraduationCap className="w-3.5 h-3.5 text-sky-500" />
                        <span>{lbl("سجل التدريب والدورات", "Training Status")}</span>
                      </span>
                      <div className="flex items-center gap-1.5 font-mono tabular-nums text-[10px] font-bold">
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {trainingStats.valid} ✓
                        </span>
                        {trainingStats.expiring > 0 && (
                          <span className="text-amber-600 dark:text-amber-400">
                            {trainingStats.expiring} ⚠
                          </span>
                        )}
                        {trainingStats.expired > 0 && (
                          <span className="text-rose-600 dark:text-rose-400">
                            {trainingStats.expired} ✕
                          </span>
                        )}
                      </div>
                    </div>
                    {memberTrainings.length > 0 && (
                      <div className="space-y-1 max-h-24 overflow-y-auto">
                        {memberTrainings.slice(0, 4).map((tr) => {
                          const tMeta = TRAINING_TYPES[tr.type];
                          return (
                            <div
                              key={tr.id}
                              className="flex items-center justify-between text-[10.5px] px-1.5 py-0.5 rounded"
                              style={{ backgroundColor: "var(--bg-card)" }}
                            >
                              <span
                                className="truncate font-semibold"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {lbl(
                                  tMeta?.label_ar || tr.title || tr.type,
                                  tMeta?.label_en || tr.title || tr.type
                                )}
                              </span>
                              <span
                                className={`font-mono tabular-nums text-[10px] shrink-0 ${expiryToneClass(
                                  tr.expiryDate
                                )}`}
                              >
                                {tr.expiryDate ? fmtDate(tr.expiryDate) : tr.result}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div
                  className="h-44 flex flex-col items-center justify-center p-4 text-center"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Award className="w-8 h-8 mb-1.5 opacity-30" />
                  <p className="text-xs font-semibold">
                    {lbl("حساب إداري / غير مرتبط بطاقم طيران", "Administrative / Non-Crew Account")}
                  </p>
                </div>
              )}
            </div>

            {linkedCrew && (
              <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[10.5px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{lbl("عضو طاقم مسجل ومعتمد للعمليات", "Verified Crew Record Linked")}</span>
              </div>
            )}
          </div>

          {/* ── COL 3: ATTACHED DOCUMENTS & FILES (4 cols) ── */}
          <div
            className="lg:col-span-4 rounded-xl p-2.5 flex flex-col min-h-0"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-default)",
            }}
          >
            <div
              className="flex items-center justify-between pb-1.5 mb-2 shrink-0"
              style={{ borderBottom: "1px solid var(--border-default)" }}
            >
              <h3
                className="text-xs font-bold flex items-center gap-1.5"
                style={{ color: "var(--text-primary)" }}
              >
                <Paperclip className="w-3.5 h-3.5 text-purple-500" />
                <span>{lbl("الوثائق والشهادات المرفقة", "Attached Documents")}</span>
              </h3>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono tabular-nums font-bold bg-purple-500/15 text-purple-600 dark:text-purple-400">
                {attachments.length} {lbl("ملف", "files")}
              </span>
            </div>

            {attachments.length === 0 ? (
              <div
                className="flex-1 flex flex-col items-center justify-center p-4 text-center"
                style={{ color: "var(--text-muted)" }}
              >
                <Paperclip className="w-8 h-8 mb-1.5 opacity-30" />
                <p className="text-xs font-semibold">
                  {lbl("لا توجد ملفات مرفقة", "No attached documents")}
                </p>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-1.5 pe-0.5">
                {attachments.map((doc, idx) => {
                  const name = doc.name || doc.fileName || `Document ${idx + 1}`;
                  const url = doc.url || doc.fileUrl || doc.data || "";
                  const size = doc.size ? formatFileSize(doc.size) : "";
                  const type = doc.type || doc.mimeType || "";
                  const isImg =
                    type.startsWith("image/") ||
                    /\.(png|jpe?g|webp|gif|svg)$/i.test(name);

                  return (
                    <div
                      key={idx}
                      className="p-2 rounded-lg flex items-center justify-between gap-2 transition"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        border: "1px solid var(--border-default)",
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-md bg-purple-500/12 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0">
                          {isImg ? (
                            <ImageIcon className="w-3.5 h-3.5" />
                          ) : (
                            <FileText className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div
                            className="text-xs font-semibold truncate"
                            style={{ color: "var(--text-primary)" }}
                            title={name}
                          >
                            {name}
                          </div>
                          <div
                            className="text-[10px] font-mono"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {doc.isTrainingCert
                              ? `${lbl("شهادة تدريب", "Training")} · ${fmtDate(doc.date)}`
                              : size || "File"}
                          </div>
                        </div>
                      </div>

                      {url ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc({ name, url, type })}
                            className="p-1.5 rounded-md hover:opacity-80 cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-card)",
                              border: "1px solid var(--border-default)",
                              color: "var(--text-primary)",
                            }}
                            title={lbl("معاينة", "Preview")}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <a
                            href={toDownloadFileUrl(url, name)}
                            target="_blank"
                            rel="noopener noreferrer"
                            download={name}
                            className="p-1.5 rounded-md hover:opacity-80"
                            style={{
                              backgroundColor: "var(--bg-card)",
                              border: "1px solid var(--border-default)",
                              color: "#10b981",
                            }}
                            title={lbl("تحميل", "Download")}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      ) : (
                        <span
                          className="text-[10px] italic"
                          style={{ color: "var(--text-muted)" }}
                        >
                          N/A
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ═══ FULL-SCREEN FILE PREVIEW MODAL ═══ */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-2 sm:p-4 bg-black/75"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="rounded-xl w-full max-w-5xl h-[90vh] flex flex-col overflow-hidden"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-default)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-3 py-2 flex items-center justify-between shrink-0"
              style={{ borderBottom: "1px solid var(--border-default)" }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-purple-500 shrink-0" />
                <span className="font-bold text-xs sm:text-sm truncate">
                  {previewDoc.name}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={toDownloadFileUrl(previewDoc.url, previewDoc.name)}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={previewDoc.name}
                  className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  title="Download"
                >
                  <Download className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 rounded-lg"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    color: "var(--text-primary)",
                  }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              className="flex-1 relative overflow-hidden flex items-center justify-center"
              style={{ backgroundColor: "var(--bg-app)" }}
            >
              {(previewDoc.type?.startsWith("image/") ||
                /\.(png|jpe?g|webp|gif|svg)$/i.test(previewDoc.name || "")) &&
              toDisplayImageUrl(previewDoc.url) ? (
                <img
                  src={toDisplayImageUrl(previewDoc.url)}
                  alt={previewDoc.name}
                  className="max-w-full max-h-full object-contain p-2"
                />
              ) : previewDoc.url ? (
                <PdfCanvasViewer
                  pdfData={previewDoc.url}
                  title={previewDoc.name || "Attachment Preview"}
                  fileName={previewDoc.name || "attachment.pdf"}
                  maxHeight="100%"
                  className="w-full h-full border-0"
                />
              ) : (
                <div className="p-6 text-sm" style={{ color: "var(--text-muted)" }}>
                  {lbl("لا يتوفر رابط صالح لمعاينة هذا المرفق", "No valid preview URL available")}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default UserProfileModal;
