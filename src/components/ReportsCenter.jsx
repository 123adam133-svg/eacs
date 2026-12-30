/* ═══════════════════════════════════════════════════════════
 * INCIDENT & GENERAL REPORTING CENTER — مركز التبليغات
 * Supports mode="page" (Crew Portal view / Main Tab) and mode="modal"
 * (popup opened from Header Icon or Tools Menu).
 * - Regular users: SUBMIT-ONLY (with image/document upload + anonymous option).
 * - Reports Officer (portal.reports_admin or *): View, filter, inspect
 *   attachments (image preview + download), update status, add officer notes,
 *   delete reports, AND submit new reports.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  Flag,
  Send,
  Inbox,
  X,
  RefreshCw,
  Trash2,
  Search,
  Upload,
  Paperclip,
  Download,
  ShieldCheck,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  EyeOff,
  Clock,
  Camera,
} from "lucide-react";
import {
  incidentReportsAPI,
  notificationsAPI,
  uploadFile,
  toDisplayImageUrl,
  toDownloadFileUrl,
} from "../api";
import { useBiText, useLangMode } from "../contexts";
import { showToast, confirmAction } from "../utils/dialog";

const getReportAttPreviewUrl = (att) => {
  if (!att) return "";
  if (att.fileId) return toDisplayImageUrl(att.fileId) || att.proxyUrl || att.fileUrl || "";
  if (att.proxyUrl) return att.proxyUrl;
  if (att.fileUrl) return toDisplayImageUrl(att.fileUrl) || att.fileUrl;
  return att.dataUrl || "";
};

const getReportAttDownloadUrl = (att) => {
  if (!att) return "";
  if (att.fileId) return toDownloadFileUrl(att.fileId, att.name) || att.fileUrl || "";
  if (att.fileUrl) return toDownloadFileUrl(att.fileUrl, att.name) || att.fileUrl;
  return att.dataUrl || "";
};

const dataUrlToFile = async (dataUrl, name, mimeType) => {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], name || `report_${Date.now()}.jpg`, {
    type: mimeType || blob.type || "image/jpeg",
  });
};

const CATEGORY_OPTIONS = [
  { id: "safety", ar: "سلامة جوية", en: "Safety" },
  { id: "quality", ar: "جودة وامتثال", en: "Quality" },
  { id: "operations", ar: "عمليات طيران", en: "Operations" },
  { id: "ground", ar: "خدمات أرضية", en: "Ground Services" },
  { id: "maintenance", ar: "صيانة", en: "Maintenance" },
  { id: "security", ar: "أمن", en: "Security" },
  { id: "other", ar: "أخرى", en: "Other" },
];

const PRIORITY_META = {
  low: { ar: "منخفضة", en: "Low", cls: "bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/25" },
  medium: { ar: "متوسطة", en: "Medium", cls: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/25" },
  high: { ar: "مرتفعة", en: "High", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30" },
  critical: { ar: "حرجة", en: "Critical", cls: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30" },
};

const STATUS_META = {
  new: { ar: "جديد", en: "New", cls: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30" },
  under_review: { ar: "قيد المراجعة", en: "Under Review", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30" },
  action_taken: { ar: "تم اتخاذ إجراء", en: "Action Taken", cls: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30" },
  closed: { ar: "مغلق", en: "Closed", cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30" },
};

const formatTime = (iso, langMode) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16);
  return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)} UTC`;
};

const getCategoryLabel = (id, lbl) => {
  const found = CATEGORY_OPTIONS.find((c) => c.id === id);
  return found ? lbl(found.ar, found.en) : id;
};

export function ReportsCenter({
  mode = "page", // "page" | "modal"
  open = true,
  onClose,
  currentUser,
  users = [],
  isReportsOfficer = false,
  THEME,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();
  const isRtl = langMode !== "en";

  const [reports, setReports] = useState(() => incidentReportsAPI.getCached());
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState(isReportsOfficer ? "inbox" : "submit");
  const [selectedId, setSelectedId] = useState("");
  const [previewImg, setPreviewImg] = useState(null);

  // Filters (Officer view)
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");

  // Officer notes draft
  const [officerNotesDraft, setOfficerNotesDraft] = useState("");
  const [busy, setBusy] = useState(false);

  // Submit form state
  const [category, setCategory] = useState("safety");
  const [priority, setPriority] = useState("medium");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [flightNo, setFlightNo] = useState("");
  const [aircraftReg, setAircraftReg] = useState("");
  const [department, setDepartment] = useState(String(currentUser?.department || ""));
  const [location, setLocation] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState("");
  const fileRef = useRef(null);
  const cameraInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const stopCamera = useCallback(() => {
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
    } catch {}
    setCameraOpen(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const openLiveCamera = async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      cameraInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play?.().catch(() => {});
        }
      }, 60);
    } catch {
      cameraInputRef.current?.click();
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const maxDim = 1280;
    let w = video.videoWidth;
    let h = video.videoHeight;
    if (w > maxDim || h > maxDim) {
      const scale = Math.min(maxDim / w, maxDim / h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
    const approxBytes = Math.round((dataUrl.length * 3) / 4);
    const name = `photo_${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.jpg`;
    setAttachments((prev) => [
      ...prev,
      {
        id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        name,
        mimeType: "image/jpeg",
        sizeBytes: approxBytes,
        dataUrl,
      },
    ]);
    stopCamera();
    showToast(lbl("تم التقاط الصورة وإرفاقها", "Photo captured and attached"), "success");
  };

  const cBg = THEME?.card || "var(--bg-card)";
  const sBg = THEME?.surfaceSubtle || "var(--bg-app)";
  const bdr = THEME?.borderLight || "var(--border-default)";
  const txt = THEME?.text || "var(--text-primary)";
  const muted = THEME?.textMuted || "var(--text-muted)";
  const grad = THEME?.gradient || "var(--brand-gradient, linear-gradient(135deg,#dc2626,#991b1b))";

  const refresh = useCallback(async (force = false) => {
    if (!isReportsOfficer) return;
    setLoading(true);
    try {
      const list = await incidentReportsAPI.list({ force });
      setReports(Array.isArray(list) ? list : []);
    } finally {
      setLoading(false);
    }
  }, [isReportsOfficer]);

  useEffect(() => {
    setActiveTab(isReportsOfficer ? "inbox" : "submit");
  }, [isReportsOfficer]);

  useEffect(() => {
    if (mode === "modal" && !open) return;
    if (!isReportsOfficer) return;
    refresh(false);
    const onUpdated = () => setReports(incidentReportsAPI.getCached());
    window.addEventListener("aeroops:incidentReportsUpdated", onUpdated);
    return () => window.removeEventListener("aeroops:incidentReportsUpdated", onUpdated);
  }, [mode, open, isReportsOfficer, refresh]);

  const filteredReports = useMemo(() => {
    if (!isReportsOfficer) return [];
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (!r) return false;
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (categoryFilter !== "ALL" && r.category !== categoryFilter) return false;
      if (priorityFilter !== "ALL" && r.priority !== priorityFilter) return false;
      if (q) {
        const hay = `${r.refNo || ""} ${r.title || ""} ${r.description || ""} ${r.reporterName || ""} ${r.actualReporterName || ""} ${r.actualReporterEmail || ""} ${r.flightNo || ""} ${r.aircraftReg || ""} ${r.department || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reports, isReportsOfficer, search, statusFilter, categoryFilter, priorityFilter]);

  const newCount = useMemo(
    () => (isReportsOfficer ? reports.filter((r) => r && r.status === "new").length : 0),
    [reports, isReportsOfficer]
  );

  const selectedReport = useMemo(
    () => reports.find((r) => String(r.id) === String(selectedId)) || null,
    [reports, selectedId]
  );

  useEffect(() => {
    if (selectedReport) {
      setOfficerNotesDraft(selectedReport.officerNotes || "");
    }
  }, [selectedReport?.id, selectedReport?.officerNotes]);

  const handleFilePick = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    files.forEach((file) => {
      if (file.size > 15 * 1024 * 1024) {
        showToast(
          lbl(
            `الملف "${file.name}" أكبر من 15 ميجابايت`,
            `"${file.name}" exceeds the 15 MB limit`
          ),
          "warning"
        );
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setAttachments((prev) => [
          ...prev,
          {
            id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
            name: file.name,
            mimeType: file.type || "application/octet-stream",
            sizeBytes: file.size,
            dataUrl: typeof reader.result === "string" ? reader.result : "",
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      showToast(lbl("أدخل عنوان ووصف البلاغ", "Enter report title and description"), "warning");
      return;
    }
    setSubmitting(true);
    try {
      const actualName =
        currentUser?.name || currentUser?.fullName || currentUser?.username || currentUser?.email || "User";
      const actualId = String(currentUser?.id || currentUser?.email || "").trim().toLowerCase();
      const actualEmail = String(currentUser?.email || "").trim().toLowerCase();
      const isOnlineNow = typeof navigator === "undefined" || navigator.onLine !== false;
      const uploadedAttachments = [];
      for (const att of attachments) {
        if (isOnlineNow && att?.dataUrl && att.dataUrl.startsWith("data:") && !att.fileId) {
          try {
            const fileObj = await dataUrlToFile(att.dataUrl, att.name, att.mimeType);
            const res = await uploadFile(fileObj, "incident-reports");
            uploadedAttachments.push({
              id: att.id,
              name: res.fileName || att.name,
              mimeType: res.mimeType || att.mimeType,
              sizeBytes: res.size || att.sizeBytes,
              fileId: res.fileId || "",
              fileUrl: res.fileUrl || "",
              viewUrl: res.viewUrl || "",
              proxyUrl: res.proxyUrl || "",
              pendingSync: false,
            });
            continue;
          } catch (uploadErr) {
            console.warn("Report attachment Drive upload fallback:", uploadErr);
          }
        }
        uploadedAttachments.push({
          ...att,
          pendingSync: !att.fileId && Boolean(att.dataUrl),
        });
      }

      const created = await incidentReportsAPI.create({
        category,
        priority,
        title: title.trim(),
        description: description.trim(),
        flightNo: flightNo.trim().toUpperCase(),
        aircraftReg: aircraftReg.trim().toUpperCase(),
        department: department.trim(),
        location: location.trim(),
        anonymous,
        reporterId: actualId,
        reporterName: anonymous ? lbl("بلاغ سري", "Confidential") : actualName,
        reporterEmail: actualEmail,
        actualReporterId: actualId,
        actualReporterName: actualName,
        actualReporterEmail: actualEmail,
        attachments: uploadedAttachments,
      });

      // Notify all assigned Reports Officers
      const officers = (Array.isArray(users) ? users : []).filter(
        (u) =>
          u &&
          u.email &&
          Array.isArray(u.permissions) &&
          (u.permissions.includes("portal.reports_admin") || u.permissions.includes("*"))
      );
      officers.slice(0, 20).forEach((off) => {
        notificationsAPI
          .create({
            recipientEmail: String(off.email).trim().toLowerCase(),
            crewName: off.name || off.username || off.email,
            type: "GENERAL",
            message: `${lbl("بلاغ جديد", "New report")} ${created.refNo} (${getCategoryLabel(category, lbl)}): ${created.title}`,
          })
          .catch(() => {});
      });

      setSubmittedRef(created.refNo);
      setTitle("");
      setDescription("");
      setFlightNo("");
      setAircraftReg("");
      setLocation("");
      setAttachments([]);
      setAnonymous(false);
      showToast(lbl(`تم إرسال البلاغ بنجاح (${created.refNo})`, `Report submitted (${created.refNo})`), "success");
    } catch {
      showToast(lbl("تعذر إرسال البلاغ", "Failed to submit report"), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (id, nextStatus) => {
    setBusy(true);
    try {
      await incidentReportsAPI.update(id, {
        status: nextStatus,
        reviewedBy: currentUser?.name || currentUser?.username || currentUser?.email || "Officer",
        reviewedAt: new Date().toISOString(),
      });
      showToast(lbl("تم تحديث حالة البلاغ", "Report status updated"), "success");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveOfficerNotes = async () => {
    if (!selectedReport) return;
    setBusy(true);
    try {
      await incidentReportsAPI.update(selectedReport.id, {
        officerNotes: officerNotesDraft.trim(),
        reviewedBy: currentUser?.name || currentUser?.username || currentUser?.email || "Officer",
        reviewedAt: new Date().toISOString(),
      });
      showToast(lbl("تم حفظ ملاحظات المسؤول", "Officer notes saved"), "success");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id) => {
    const ok = await confirmAction(lbl("هل تريد حذف هذا البلاغ نهائياً؟", "Permanently delete this report?"));
    if (!ok) return;
    await incidentReportsAPI.remove(id);
    if (selectedId === id) setSelectedId("");
    showToast(lbl("تم حذف البلاغ", "Report deleted"), "success");
  };

  if (mode === "modal" && !open) return null;

  const content = (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className={`flex flex-col ${
        mode === "modal"
          ? "w-full max-w-4xl max-h-[88vh] rounded-2xl border shadow-2xl overflow-hidden"
          : "rounded-2xl border overflow-hidden min-h-[540px]"
      }`}
      style={{ backgroundColor: cBg, borderColor: bdr, color: txt }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div
        className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
        style={{ borderColor: bdr, backgroundColor: sBg }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-white"
            style={{ background: grad }}
          >
            <Flag className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold flex items-center gap-1.5 truncate">
              <span>{lbl("التبليغات والبلاغات", "Reports & Incidents")}</span>
              {isReportsOfficer && newCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-mono font-bold">
                  {newCount}
                </span>
              )}
              {isReportsOfficer && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                  <ShieldCheck className="w-3 h-3" />
                  <span className="hidden sm:inline">{lbl("مسؤول", "Officer")}</span>
                </span>
              )}
            </h3>
            <p className="text-[10.5px] truncate" style={{ color: muted }}>
              {isReportsOfficer
                ? lbl("استقبال ومراجعة البلاغات والمرفقات", "Review incoming reports & attachments")
                : lbl("إرسال بلاغ جديد مع إرفاق صورة أو مستند", "Submit a report with photo or document")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isReportsOfficer && (
            <button
              type="button"
              onClick={() => refresh(true)}
              className="p-2 rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              style={{ borderColor: bdr, color: txt }}
              title={lbl("تحديث", "Refresh")}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          )}
          {mode === "modal" && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg border hover:bg-rose-500/10 text-rose-500 cursor-pointer"
              style={{ borderColor: bdr }}
              aria-label={lbl("إغلاق", "Close")}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Tabs (Officers see Inbox + Submit; Regular users only see Submit) */}
      {isReportsOfficer && (
        <div
          className="px-3 py-2 border-b flex items-center justify-between gap-2 flex-wrap shrink-0"
          style={{ borderColor: bdr }}
        >
          <div className="flex items-center gap-1">
            {[
              { id: "inbox", icon: Inbox, label: lbl("البلاغات الواردة", "Incoming Reports"), count: reports.length },
              { id: "submit", icon: Send, label: lbl("تقديم بلاغ", "Submit Report"), count: null },
            ].map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(t.id);
                    setSelectedId("");
                    setSubmittedRef("");
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    active ? "text-white" : "hover:bg-black/5 dark:hover:bg-white/5"
                  }`}
                  style={active ? { background: grad } : { color: muted }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                  {t.count !== null && (
                    <span className="font-mono text-[10px] opacity-80">({t.count})</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5">
        {activeTab === "submit" ? (
          submittedRef ? (
            <div className="max-w-md mx-auto py-10 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-500" />
              <h4 className="text-base font-bold">
                {lbl("تم إرسال البلاغ بنجاح", "Report Submitted Successfully")}
              </h4>
              <div className="inline-block px-3 py-1 rounded-lg bg-emerald-500/12 border border-emerald-500/30 font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
                {submittedRef}
              </div>
              <p className="text-xs" style={{ color: muted }}>
                {lbl(
                  "تم تحويل بلاغك إلى المسؤول المختص للمراجعة والمتابعة.",
                  "Your report has been forwarded to the assigned Reports Officer for review."
                )}
              </p>
              <div className="pt-2 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setSubmittedRef("")}
                  className="px-4 py-2 rounded-lg text-white text-xs font-bold cursor-pointer"
                  style={{ background: grad }}
                >
                  {lbl("تقديم بلاغ آخر", "Submit Another Report")}
                </button>
                {isReportsOfficer && (
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedRef("");
                      setActiveTab("inbox");
                    }}
                    className="px-4 py-2 rounded-lg border text-xs font-bold cursor-pointer"
                    style={{ borderColor: bdr }}
                  >
                    {lbl("عرض البلاغات", "View Reports")}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitReport} className="max-w-2xl mx-auto space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold" style={{ color: muted }}>
                    {lbl("نوع البلاغ", "Category")}
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-semibold outline-none"
                    style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c.id} value={c.id}>{lbl(c.ar, c.en)}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold" style={{ color: muted }}>
                    {lbl("الأهمية / الخطورة", "Priority")}
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-xs font-semibold outline-none"
                    style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
                  >
                    {Object.keys(PRIORITY_META).map((k) => (
                      <option key={k} value={k}>
                        {lbl(PRIORITY_META[k].ar, PRIORITY_META[k].en)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold" style={{ color: muted }}>
                  {lbl("عنوان البلاغ", "Report Title")}
                </label>
                <input
                  required
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={lbl("ملخص مختصر للواقعة أو الملاحظة...", "Brief summary of the report...")}
                  className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                  style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold" style={{ color: muted }}>
                  {lbl("التفاصيل", "Description")}
                </label>
                <textarea
                  required
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={lbl("اشرح تفاصيل البلاغ والموقع والتوقيت إن وجد...", "Describe what happened, location, and timing...")}
                  className="w-full px-3 py-2 rounded-lg border text-xs outline-none resize-y"
                  style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={flightNo}
                  onChange={(e) => setFlightNo(e.target.value)}
                  placeholder={lbl("رقم الرحلة (اختياري)", "Flight No")}
                  className="px-2.5 py-2 rounded-lg border text-xs outline-none font-mono"
                  style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
                />
                <input
                  type="text"
                  value={aircraftReg}
                  onChange={(e) => setAircraftReg(e.target.value)}
                  placeholder={lbl("تسجيل الطائرة", "Aircraft Reg")}
                  className="px-2.5 py-2 rounded-lg border text-xs outline-none font-mono"
                  style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
                />
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder={lbl("القسم", "Department")}
                  className="px-2.5 py-2 rounded-lg border text-xs outline-none"
                  style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
                />
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder={lbl("الموقع / المطار", "Location")}
                  className="px-2.5 py-2 rounded-lg border text-xs outline-none"
                  style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
                />
              </div>

              {/* Image / Document Upload */}
              <div
                className="rounded-xl border border-dashed p-3 space-y-2"
                style={{ backgroundColor: sBg, borderColor: bdr }}
              >
                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                  className="hidden"
                  onChange={handleFilePick}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handleFilePick}
                />
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Paperclip className="w-4 h-4 text-sky-500" />
                    <span>{lbl("تصوير مباشر أو إرفاق ملفات", "Take Photo or Attach Files")}</span>
                    <span className="text-[10px]" style={{ color: muted }}>
                      (max 1.5MB)
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={openLiveCamera}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{lbl("تصوير مباشر", "Take Photo")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg border border-sky-500/40 text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{lbl("اختيار ملف", "Choose File")}</span>
                    </button>
                  </div>
                </div>

                {attachments.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {attachments.map((att) => {
                      const isImg = att.mimeType?.startsWith("image/");
                      return (
                        <div
                          key={att.id}
                          className="p-2 rounded-lg border flex items-center gap-2"
                          style={{ backgroundColor: cBg, borderColor: bdr }}
                        >
                          {isImg && att.dataUrl ? (
                            <img
                              src={att.dataUrl}
                              alt={att.name}
                              className="w-10 h-10 rounded object-cover shrink-0 border"
                              style={{ borderColor: bdr }}
                            />
                          ) : (
                            <div className="w-10 h-10 rounded bg-sky-500/10 flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4 text-sky-500" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-semibold truncate">{att.name}</div>
                            <div className="text-[10px] font-mono" style={{ color: muted }}>
                              {(att.sizeBytes / 1024).toFixed(1)} KB
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                            className="p-1 text-rose-500 hover:bg-rose-500/10 rounded cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Anonymous toggle + Submit */}
              <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={anonymous}
                    onChange={(e) => setAnonymous(e.target.checked)}
                    className="w-4 h-4 accent-rose-600 cursor-pointer"
                  />
                  <EyeOff className="w-3.5 h-3.5" style={{ color: muted }} />
                  <span>
                    {lbl(
                      "بلاغ سري (يظهر اسمك للمسؤول المخوّل فقط)",
                      "Confidential report (identity visible to authorized officer only)"
                    )}
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
                  style={{ background: grad }}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? "…" : lbl("إرسال البلاغ", "Submit Report")}</span>
                </button>
              </div>
            </form>
          )
        ) : (
          /* Officer Reports Inbox */
          <div className="space-y-3">
            {/* Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 opacity-45" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={lbl("بحث في البلاغات...", "Search reports...")}
                  className="w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs outline-none"
                  style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold outline-none"
                style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
              >
                <option value="ALL">{lbl("كل الحالات", "All Statuses")}</option>
                {Object.keys(STATUS_META).map((k) => (
                  <option key={k} value={k}>{lbl(STATUS_META[k].ar, STATUS_META[k].en)}</option>
                ))}
              </select>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold outline-none"
                style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
              >
                <option value="ALL">{lbl("كل الأنواع", "All Categories")}</option>
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c.id} value={c.id}>{lbl(c.ar, c.en)}</option>
                ))}
              </select>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold outline-none"
                style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
              >
                <option value="ALL">{lbl("كل الأولويات", "All Priorities")}</option>
                {Object.keys(PRIORITY_META).map((k) => (
                  <option key={k} value={k}>{lbl(PRIORITY_META[k].ar, PRIORITY_META[k].en)}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              {/* List */}
              <div className={`${selectedReport ? "hidden md:block" : "block"} md:col-span-5 space-y-1.5 max-h-[55vh] overflow-y-auto`}>
                {filteredReports.length === 0 ? (
                  <div
                    className="py-12 px-4 rounded-xl border border-dashed text-center text-xs space-y-1.5"
                    style={{ borderColor: bdr, color: muted, backgroundColor: sBg }}
                  >
                    <Inbox className="w-8 h-8 mx-auto opacity-30" />
                    <div className="font-bold" style={{ color: txt }}>
                      {lbl("لا توجد بلاغات حالياً", "No reports found")}
                    </div>
                  </div>
                ) : (
                  filteredReports.map((r) => {
                    const pMeta = PRIORITY_META[r.priority] || PRIORITY_META.medium;
                    const sMeta = STATUS_META[r.status] || STATUS_META.new;
                    const isSel = String(selectedId) === String(r.id);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedId(r.id)}
                        className={`w-full text-start p-2.5 rounded-xl border transition cursor-pointer space-y-1 ${
                          isSel ? "ring-2 ring-rose-500 border-rose-500" : "hover:bg-black/5 dark:hover:bg-white/5"
                        }`}
                        style={{ backgroundColor: isSel ? "rgba(220,38,38,0.06)" : sBg, borderColor: isSel ? "#dc2626" : bdr }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10.5px] font-bold">{r.refNo}</span>
                          <span className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded border ${sMeta.cls}`}>
                            {lbl(sMeta.ar, sMeta.en)}
                          </span>
                        </div>
                        <div className="text-xs font-bold truncate">{r.title}</div>
                        <div className="flex items-center justify-between gap-2 text-[10px]" style={{ color: muted }}>
                          <span className="flex items-center gap-1.5 truncate">
                            <span className={`px-1 py-0.2 rounded border text-[9px] font-bold ${pMeta.cls}`}>
                              {lbl(pMeta.ar, pMeta.en)}
                            </span>
                            <span>{getCategoryLabel(r.category, lbl)}</span>
                            {(r.attachments || []).length > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-sky-500 font-bold">
                                <Paperclip className="w-2.5 h-2.5" />
                                {r.attachments.length}
                              </span>
                            )}
                          </span>
                          <span className="font-mono shrink-0">{String(r.createdAt || "").slice(0, 10)}</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Detail */}
              <div className={`${selectedReport ? "block" : "hidden md:block"} md:col-span-7`}>
                {!selectedReport ? (
                  <div
                    className="h-full min-h-[240px] rounded-xl border border-dashed flex flex-col items-center justify-center p-6 text-center text-xs gap-1.5"
                    style={{ borderColor: bdr, color: muted }}
                  >
                    <Flag className="w-8 h-8 opacity-25" />
                    <span>{lbl("اختر بلاغاً لعرض تفاصيله ومرفقاته", "Select a report to view details & attachments")}</span>
                  </div>
                ) : (
                  <div
                    className="rounded-xl border p-3.5 space-y-3"
                    style={{ backgroundColor: sBg, borderColor: bdr }}
                  >
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="min-w-0 space-y-1">
                        <button
                          type="button"
                          onClick={() => setSelectedId("")}
                          className="md:hidden text-[11px] font-bold text-rose-500 cursor-pointer"
                        >
                          ← {lbl("العودة للقائمة", "Back to list")}
                        </button>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-xs font-black">{selectedReport.refNo}</span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${(PRIORITY_META[selectedReport.priority] || PRIORITY_META.medium).cls}`}>
                            {lbl(PRIORITY_META[selectedReport.priority]?.ar || "", PRIORITY_META[selectedReport.priority]?.en || "")}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded border" style={{ borderColor: bdr }}>
                            {getCategoryLabel(selectedReport.category, lbl)}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold break-words">{selectedReport.title}</h4>
                        <div className="text-[11px] flex flex-wrap gap-x-3 gap-y-0.5" style={{ color: muted }}>
                          <span className="inline-flex items-center gap-1.5 flex-wrap">
                            <span>{lbl("المبلّغ:", "Reporter:")}</span>
                            <b style={{ color: txt }}>
                              {selectedReport.actualReporterName || selectedReport.reporterName}
                            </b>
                            {selectedReport.actualReporterEmail && (
                              <span className="font-mono text-[10px] opacity-80">
                                ({selectedReport.actualReporterEmail})
                              </span>
                            )}
                            {selectedReport.anonymous && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[9.5px] font-bold">
                                {lbl("بلاغ سري", "Confidential")}
                              </span>
                            )}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Clock className="w-3 h-3" />
                            {formatTime(selectedReport.createdAt, langMode)}
                          </span>
                          {selectedReport.flightNo && <span className="font-mono">{selectedReport.flightNo}</span>}
                          {selectedReport.aircraftReg && <span className="font-mono">{selectedReport.aircraftReg}</span>}
                          {selectedReport.department && <span>{selectedReport.department}</span>}
                          {selectedReport.location && <span>{selectedReport.location}</span>}
                        </div>
                      </div>

                      <select
                        disabled={busy}
                        value={selectedReport.status}
                        onChange={(e) => handleStatusChange(selectedReport.id, e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border text-xs font-bold outline-none"
                        style={{ backgroundColor: cBg, borderColor: bdr, color: txt }}
                      >
                        {Object.keys(STATUS_META).map((k) => (
                          <option key={k} value={k}>{lbl(STATUS_META[k].ar, STATUS_META[k].en)}</option>
                        ))}
                      </select>
                    </div>

                    <div
                      className="p-3 rounded-lg border text-xs leading-relaxed whitespace-pre-wrap break-words"
                      style={{ backgroundColor: cBg, borderColor: bdr, color: txt }}
                    >
                      {selectedReport.description}
                    </div>

                    {/* Attachments */}
                    {(selectedReport.attachments || []).length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold flex items-center gap-1" style={{ color: muted }}>
                          <Paperclip className="w-3.5 h-3.5 text-sky-500" />
                          <span>{lbl("المرفقات", "Attachments")} ({selectedReport.attachments.length})</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {selectedReport.attachments.map((att) => {
                            const previewUrl = getReportAttPreviewUrl(att);
                            const downloadUrl = getReportAttDownloadUrl(att);
                            const isImg = att.mimeType?.startsWith("image/") && Boolean(previewUrl);
                            return (
                              <div
                                key={att.id}
                                className="p-2 rounded-lg border flex items-center gap-2"
                                style={{ backgroundColor: cBg, borderColor: bdr }}
                              >
                                {isImg ? (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewImg({ ...att, previewUrl })}
                                    className="w-11 h-11 rounded overflow-hidden shrink-0 border cursor-pointer"
                                    style={{ borderColor: bdr }}
                                  >
                                    <img src={previewUrl} alt={att.name} className="w-full h-full object-cover" />
                                  </button>
                                ) : (
                                  <div className="w-11 h-11 rounded bg-sky-500/10 flex items-center justify-center shrink-0">
                                    {att.mimeType?.startsWith("image/") ? (
                                      <ImageIcon className="w-4 h-4 text-sky-500" />
                                    ) : (
                                      <FileText className="w-4 h-4 text-sky-500" />
                                    )}
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="text-[11px] font-semibold truncate">{att.name}</div>
                                  <div className="text-[10px] font-mono" style={{ color: muted }}>
                                    {((att.sizeBytes || 0) / 1024).toFixed(1)} KB
                                    {att.fileId ? " · Drive" : att.pendingSync ? " · Sync" : ""}
                                  </div>
                                </div>
                                {downloadUrl && (
                                  <a
                                    href={downloadUrl}
                                    download={att.name}
                                    target={att.fileId ? "_blank" : undefined}
                                    rel={att.fileId ? "noopener noreferrer" : undefined}
                                    className="p-1.5 rounded-lg border hover:bg-sky-500/10 text-sky-500 shrink-0"
                                    style={{ borderColor: bdr }}
                                    title={lbl("تحميل", "Download")}
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </a>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Officer Notes */}
                    <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: bdr }}>
                      <label className="text-[11px] font-bold" style={{ color: muted }}>
                        {lbl("ملاحظات وإجراءات المسؤول", "Officer Review Notes")}
                      </label>
                      <textarea
                        rows={2}
                        value={officerNotesDraft}
                        onChange={(e) => setOfficerNotesDraft(e.target.value)}
                        placeholder={lbl("أضف ملاحظات المتابعة أو الإجراء المتخذ...", "Add review notes or action taken...")}
                        className="w-full p-2 rounded-lg border text-xs outline-none"
                        style={{ backgroundColor: cBg, borderColor: bdr, color: txt }}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleDelete(selectedReport.id)}
                          className="px-3 py-1.5 rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{lbl("حذف", "Delete")}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleSaveOfficerNotes}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          {lbl("حفظ الملاحظات", "Save Notes")}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live Camera Capture Modal */}
      {cameraOpen && (
        <div
          className="fixed inset-0 z-[10001] bg-slate-950/90 flex items-center justify-center p-3"
          onClick={stopCamera}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-white/15 bg-slate-900 overflow-hidden shadow-2xl space-y-3 p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-white">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-rose-400" />
                {lbl("التقاط صورة مباشرة", "Live Camera Capture")}
              </span>
              <button
                type="button"
                onClick={stopCamera}
                className="p-1.5 rounded-lg hover:bg-white/10 text-rose-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden bg-black aspect-video flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex items-center justify-center gap-3 pb-1">
              <button
                type="button"
                onClick={stopCamera}
                className="px-4 py-2 rounded-xl border border-white/20 text-white text-xs font-bold cursor-pointer"
              >
                {lbl("إلغاء", "Cancel")}
              </button>
              <button
                type="button"
                onClick={captureFromCamera}
                className="px-6 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>{lbl("التقاط", "Capture")}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image preview lightbox */}
      {previewImg && (
        <div
          className="fixed inset-0 z-[10000] bg-slate-950/85 flex items-center justify-center p-4"
          onClick={() => setPreviewImg(null)}
        >
          <div className="relative max-w-3xl max-h-[85vh] space-y-2" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewImg(null)}
              className="absolute -top-3 -end-3 w-8 h-8 rounded-full bg-rose-600 text-white flex items-center justify-center shadow cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={previewImg.previewUrl || getReportAttPreviewUrl(previewImg)}
              alt={previewImg.name}
              className="max-w-full max-h-[80vh] rounded-xl border border-white/20 object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );

  if (mode === "modal") {
    return (
      <div
        className="fixed inset-0 z-[9999] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
        onClick={onClose}
      >
        {content}
      </div>
    );
  }

  return content;
}

export default ReportsCenter;
