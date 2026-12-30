/* ═══════════════════════════════════════════════════════════
 * FULL-SCREEN PROFESSIONAL DOCUMENT MANAGER
 * Unified system-wide full-viewport document upload, edit,
 * filtering & live inline PDF/Image preview workspace.
 * Used across Crew, Users, Fleet/Aircraft, and Settings.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  X,
  Upload,
  Save,
  Search,
  Eye,
  Download,
  Trash2,
  Edit3,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Calendar,
  Plus,
  Check,
  RefreshCw,
  FolderOpen,
  ShieldCheck,
  AlertTriangle,
  ExternalLink,
  Plane,
  User,
  Users,
} from "lucide-react";
import { uploadFile, toPreviewFileUrl, toDownloadFileUrl } from "../api";
import { useT, useBiText } from "../contexts";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";
import { Field } from "./ui/Field";
import { PdfCanvasViewer } from "./ui/PdfCanvasViewer";
import { showToast, confirmAction, openPreviewModal } from "../utils/dialog";
import { normalizeDocItem, parseDocsList } from "../utils/fleetCamoSync";
import { uid, docStatus, formatFileSize, fileTypeIcon } from "../utils/helpers";

const DEFAULT_CATEGORIES_BY_TYPE = {
  crew: [
    { id: "license", ar: "رخصة طيران / تأهيل", en: "License / Rating" },
    { id: "medical", ar: "شهادة طبية", en: "Medical Certificate" },
    { id: "passport", ar: "جواز سفر / تأشيرة", en: "Passport / Visa" },
    { id: "training", ar: "تدريب / كفاءة", en: "Training / OPC-LPC" },
    { id: "contract", ar: "عقد / هوية", en: "Contract / ID" },
    { id: "other", ar: "أخرى", en: "Other" },
  ],
  user: [
    { id: "id", ar: "هوية / جواز سفر", en: "National ID / Passport" },
    { id: "contract", ar: "عقد عمل", en: "Employment Contract" },
    { id: "auth", ar: "تفويض / صلاحية", en: "Authorization / Approval" },
    { id: "cert", ar: "شهادة / تدريب", en: "Certificate / Training" },
    { id: "other", ar: "أخرى", en: "Other" },
  ],
  aircraft: [
    { id: "coa", ar: "شهادة صلاحية (C of A)", en: "Certificate of Airworthiness" },
    { id: "cor", ar: "شهادة التسجيل (C of R)", en: "Certificate of Registration" },
    { id: "insurance", ar: "وثيقة التأمين", en: "Insurance Certificate" },
    { id: "noise", ar: "شهادة الضوضاء", en: "Noise Certificate" },
    { id: "arc", ar: "مراجعة الصلاحية (ARC)", en: "ARC / Airworthiness Review" },
    { id: "radio", ar: "رخصة اللاسلكي", en: "Radio Station License" },
    { id: "other", ar: "وثائق فنية أخرى", en: "Technical / Other" },
  ],
  generic: [
    { id: "general", ar: "مستند عام", en: "General" },
    { id: "license", ar: "رخصة / شهادة", en: "License / Cert" },
    { id: "other", ar: "أخرى", en: "Other" },
  ],
};

const QUICK_TITLES_BY_TYPE = {
  crew: [
    { ar: "رخصة ATPL / CPL", en: "ATPL / CPL License" },
    { ar: "شهادة طبية Class 1", en: "Medical Class 1" },
    { ar: "جواز السفر", en: "Passport" },
    { ar: "فحص الكفاءة OPC / LPC", en: "OPC / LPC Check" },
    { ar: "تأهيل الطراز Type Rating", en: "Type Rating" },
  ],
  user: [
    { ar: "جواز السفر", en: "Passport" },
    { ar: "البطاقة الشخصية", en: "National ID" },
    { ar: "عقد التوظيف", en: "Employment Contract" },
    { ar: "تفويض العمليات", en: "Operations Authorization" },
  ],
  aircraft: [
    { ar: "Certificate of Airworthiness (COA)", en: "Certificate of Airworthiness (COA)" },
    { ar: "Insurance Certificate", en: "Insurance Certificate" },
    { ar: "Noise Certificate", en: "Noise Certificate" },
    { ar: "Airworthiness Review (ARC)", en: "Airworthiness Review (ARC)" },
    { ar: "Radio Station License", en: "Radio Station License" },
  ],
  generic: [],
};

function daysUntilDate(expiry) {
  if (!expiry) return null;
  const d = new Date(expiry);
  if (isNaN(d.getTime())) return null;
  return Math.ceil((d - new Date()) / (1000 * 60 * 60 * 24));
}

function isPdfFile(doc) {
  if (!doc) return false;
  const mime = String(doc.mime || doc.fileType || "").toLowerCase();
  const name = String(doc.fileName || doc.name || "").toLowerCase();
  const url = String(doc.url || doc.fileUrl || "").toLowerCase();
  return mime.includes("pdf") || name.endsWith(".pdf") || url.includes(".pdf");
}

function isImageFile(doc) {
  if (!doc) return false;
  const mime = String(doc.mime || doc.fileType || "").toLowerCase();
  const name = String(doc.fileName || doc.name || "").toLowerCase();
  return (
    mime.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(name)
  );
}

export function FullScreenDocumentManager({
  open,
  onClose,
  title = "",
  subtitle = "",
  entityType = "generic",
  docs = [],
  onSave,
  saving = false,
  canEdit = true,
  canDownload = true,
  folder = "documents",
  showReason = true,
  reason: controlledReason,
  onChangeReason,
  topExtraContent = null,
}) {
  const t = useT();
  const lbl = useBiText();
  const fileInputRef = useRef(null);
  const replaceFileRef = useRef(null);

  const [localDocs, setLocalDocs] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [internalReason, setInternalReason] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dirty, setDirty] = useState(false);

  // Quick upload / add state
  const [pendingName, setPendingName] = useState("");
  const [pendingCategory, setPendingCategory] = useState("");
  const [pendingDocNo, setPendingDocNo] = useState("");
  const [pendingExpiry, setPendingExpiry] = useState("");
  const [pendingNotes, setPendingNotes] = useState("");
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  // Edit active doc state
  const [editingActive, setEditingActive] = useState(false);
  const [editDraft, setEditDraft] = useState(null);
  const [replacingBusy, setReplacingBusy] = useState(false);

  const effectiveReason =
    controlledReason !== undefined ? controlledReason : internalReason;
  const setEffectiveReason = (val) => {
    if (typeof onChangeReason === "function") onChangeReason(val);
    else setInternalReason(val);
  };

  useEffect(() => {
    if (!open) return;
    const parsed = parseDocsList(docs).map((d, idx) => ({
      ...d,
      category: d.category || "",
      docNo: d.docNo || "",
      notes: d.notes || "",
      _idx: idx,
    }));
    setLocalDocs(parsed);
    setSelectedId(parsed[0]?.id || null);
    setDirty(false);
    setEditingActive(false);
    setEditDraft(null);
    setSearch("");
    setStatusFilter("all");
    setPendingName("");
    setPendingCategory("");
    setPendingDocNo("");
    setPendingExpiry("");
    setPendingNotes("");
    if (controlledReason === undefined) setInternalReason("");
  }, [open, docs]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const categories =
    DEFAULT_CATEGORIES_BY_TYPE[entityType] || DEFAULT_CATEGORIES_BY_TYPE.generic;
  const quickTitles =
    QUICK_TITLES_BY_TYPE[entityType] || QUICK_TITLES_BY_TYPE.generic;

  const stats = useMemo(() => {
    let valid = 0;
    let expiring = 0;
    let expired = 0;
    localDocs.forEach((d) => {
      const st = docStatus(d.expiry);
      if (st === "expired") expired++;
      else if (st === "critical" || st === "expiring") expiring++;
      else valid++;
    });
    return { total: localDocs.length, valid, expiring, expired };
  }, [localDocs]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return localDocs.filter((d) => {
      if (statusFilter !== "all") {
        const st = docStatus(d.expiry);
        if (statusFilter === "expired" && st !== "expired") return false;
        if (
          statusFilter === "expiring" &&
          st !== "critical" &&
          st !== "expiring"
        )
          return false;
        if (
          statusFilter === "valid" &&
          (st === "expired" || st === "critical" || st === "expiring")
        )
          return false;
      }
      if (!q) return true;
      return (
        String(d.name || "").toLowerCase().includes(q) ||
        String(d.fileName || "").toLowerCase().includes(q) ||
        String(d.docNo || "").toLowerCase().includes(q) ||
        String(d.category || "").toLowerCase().includes(q) ||
        String(d.notes || "").toLowerCase().includes(q)
      );
    });
  }, [localDocs, search, statusFilter]);

  const selectedDoc = useMemo(
    () => localDocs.find((d) => d.id === selectedId) || null,
    [localDocs, selectedId]
  );

  if (!open) return null;

  const uploadFilesToList = async (files) => {
    const fileArr = Array.from(files || []).filter(Boolean);
    if (fileArr.length === 0) return;

    for (const f of fileArr) {
      if (f.size > 25 * 1024 * 1024) {
        showToast(
          lbl(
            `الملف ${f.name} يتجاوز الحد الأقصى (25 ميغابايت)`,
            `File ${f.name} exceeds 25 MB limit`
          ),
          "warning"
        );
        return;
      }
    }

    setUploading(true);
    try {
      const added = [];
      for (let i = 0; i < fileArr.length; i++) {
        const f = fileArr[i];
        const r = await uploadFile(f, folder);
        const autoName =
          fileArr.length === 1 && pendingName.trim()
            ? pendingName.trim()
            : f.name.replace(/\.[^/.]+$/, "");
        const item = normalizeDocItem(
          {
            id: uid("DOC"),
            name: autoName,
            category: pendingCategory || "",
            docNo: fileArr.length === 1 ? pendingDocNo.trim() : "",
            expiry: pendingExpiry || null,
            notes: fileArr.length === 1 ? pendingNotes.trim() : "",
            fileName: r.fileName || f.name,
            url: r.fileUrl || r.proxyUrl || "",
            viewUrl: r.viewUrl || "",
            fileId: r.fileId || "",
            path: r.filePath || "",
            mime: r.mimeType || f.type,
            size: r.size || f.size,
            uploadedAt: new Date().toISOString(),
          },
          localDocs.length + added.length
        );
        if (item) {
          item.category = pendingCategory || "";
          item.docNo = fileArr.length === 1 ? pendingDocNo.trim() : "";
          item.notes = fileArr.length === 1 ? pendingNotes.trim() : "";
          added.push(item);
        }
      }

      if (added.length > 0) {
        const nextList = [...added, ...localDocs];
        setLocalDocs(nextList);
        setSelectedId(added[0].id);
        setDirty(true);
        setPendingName("");
        setPendingDocNo("");
        setPendingExpiry("");
        setPendingNotes("");
        showToast(
          lbl(
            `تم رفع ${added.length} مستند في Google Drive بنجاح`,
            `Uploaded ${added.length} document(s) to Google Drive`
          ),
          "success"
        );
      }
    } catch (err) {
      showToast(
        lbl("فشل الرفع إلى Google Drive: ", "Google Drive upload failed: ") +
          err.message,
        "error"
      );
    } finally {
      setUploading(false);
    }
  };

  const addMetadataOnly = () => {
    if (!pendingName.trim()) {
      showToast(lbl("أدخل اسم المستند أولاً", "Enter document title first"), "warning");
      return;
    }
    const item = normalizeDocItem(
      {
        id: uid("DOC"),
        name: pendingName.trim(),
        expiry: pendingExpiry || null,
        fileName: "",
        url: "",
        mime: "",
        size: 0,
        uploadedAt: new Date().toISOString(),
      },
      localDocs.length
    );
    if (item) {
      item.category = pendingCategory || "";
      item.docNo = pendingDocNo.trim();
      item.notes = pendingNotes.trim();
      setLocalDocs((prev) => [item, ...prev]);
      setSelectedId(item.id);
      setDirty(true);
      setPendingName("");
      setPendingDocNo("");
      setPendingExpiry("");
      setPendingNotes("");
    }
  };

  const handleDeleteDoc = async (doc) => {
    if (!canEdit || !doc) return;
    const ok = await confirmAction(
      lbl(`حذف المستند "${doc.name}"؟`, `Delete document "${doc.name}"?`)
    );
    if (!ok) return;
    const next = localDocs.filter((x) => x.id !== doc.id);
    setLocalDocs(next);
    setDirty(true);
    if (selectedId === doc.id) {
      setSelectedId(next[0]?.id || null);
      setEditingActive(false);
    }
  };

  const startEditSelected = () => {
    if (!selectedDoc || !canEdit) return;
    setEditDraft({
      ...selectedDoc,
      expiry: selectedDoc.expiry ? String(selectedDoc.expiry).slice(0, 10) : "",
    });
    setEditingActive(true);
  };

  const handleReplaceFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 25 * 1024 * 1024) {
      showToast(lbl("الحد الأقصى 25 ميغابايت", "Max size 25 MB"), "warning");
      e.target.value = "";
      return;
    }
    setReplacingBusy(true);
    try {
      const r = await uploadFile(f, folder);
      const nextFileFields = {
        fileName: r.fileName || f.name,
        url: r.fileUrl || r.proxyUrl || "",
        viewUrl: r.viewUrl || "",
        fileId: r.fileId || "",
        path: r.filePath || "",
        mime: r.mimeType || f.type,
        size: r.size || f.size,
        uploadedAt: new Date().toISOString(),
      };
      if (editingActive && editDraft) {
        setEditDraft((prev) => ({
          ...prev,
          name: prev.name || f.name.replace(/\.[^/.]+$/, ""),
          ...nextFileFields,
        }));
      } else if (selectedDoc) {
        setLocalDocs((prev) =>
          prev.map((d) =>
            d.id === selectedDoc.id ? { ...d, ...nextFileFields } : d
          )
        );
        setDirty(true);
      }
      showToast(
        lbl("تم رفع الملف وتحديثه بنجاح", "File uploaded and attached"),
        "success"
      );
    } catch (err) {
      showToast(lbl("فشل الرفع: ", "Upload failed: ") + err.message, "error");
    } finally {
      setReplacingBusy(false);
      e.target.value = "";
    }
  };

  const saveEditSelected = () => {
    if (!editDraft || !editDraft.name?.trim()) {
      showToast(lbl("اسم المستند مطلوب", "Document name is required"), "warning");
      return;
    }
    setLocalDocs((prev) =>
      prev.map((d) =>
        d.id === editDraft.id
          ? {
              ...d,
              ...editDraft,
              name: editDraft.name.trim(),
              expiry: editDraft.expiry || null,
            }
          : d
      )
    );
    setDirty(true);
    setEditingActive(false);
    setEditDraft(null);
  };

  const handleSaveAll = () => {
    if (typeof onSave === "function") {
      onSave({
        docs: localDocs,
        reason: effectiveReason,
      });
    }
  };

  const EntityIcon =
    entityType === "aircraft"
      ? Plane
      : entityType === "crew"
      ? Users
      : entityType === "user"
      ? User
      : FolderOpen;

  const renderDocIcon = (doc) => {
    const type = fileTypeIcon(doc.fileName || doc.name, doc.mime);
    if (type === "image")
      return <ImageIcon className="w-4 h-4 text-emerald-500 shrink-0" />;
    if (type === "pdf")
      return <FileText className="w-4 h-4 text-rose-500 shrink-0" />;
    if (type === "word")
      return <FileText className="w-4 h-4 text-blue-500 shrink-0" />;
    if (type === "excel")
      return <FileText className="w-4 h-4 text-green-500 shrink-0" />;
    return <Paperclip className="w-4 h-4 text-slate-400 shrink-0" />;
  };

  const previewUrl = selectedDoc?.url
    ? toPreviewFileUrl(selectedDoc.url, selectedDoc.fileName || selectedDoc.name)
    : "";
  const downloadUrl = selectedDoc?.url
    ? toDownloadFileUrl(selectedDoc.url, selectedDoc.fileName || selectedDoc.name)
    : "";

  return (
    <div
      data-no-compact
      className="fixed inset-0 z-[90] flex flex-col overflow-hidden fade-in"
      style={{ backgroundColor: "var(--bg-app)", color: "var(--text-primary)" }}
    >
      {/* ═══ FULL-SCREEN WORKSPACE TOP BAR ═══ */}
      <header
        className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-3 shrink-0"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
            style={{ background: "var(--brand-gradient)" }}
          >
            <EntityIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold truncate">
                {title || lbl("إدارة المستندات والملفات", "Document Manager")}
              </h2>
              <span
                className="text-xs font-mono tabular-nums font-semibold"
                style={{ color: "var(--text-muted)" }}
              >
                · {stats.total} {lbl("مستند", "docs")}
              </span>
              {dirty && (
                <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                  · {lbl("تغييرات غير محفوظة", "Unsaved changes")}
                </span>
              )}
            </div>
            {subtitle && (
              <div
                className="text-xs truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {subtitle}
              </div>
            )}
          </div>
        </div>

        {/* Status Summary + Primary Actions */}
        <div className="flex items-center gap-2 flex-wrap">
          <div
            className="hidden md:flex items-center gap-3 px-3 py-1 rounded-lg border text-xs font-mono tabular-nums"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
          >
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
              {stats.valid} {lbl("ساري", "Valid")}
            </span>
            <span style={{ color: "var(--text-muted)" }}>·</span>
            <span className="text-amber-600 dark:text-amber-400 font-semibold">
              {stats.expiring} {lbl("قريب الانتهاء", "Expiring")}
            </span>
            <span style={{ color: "var(--text-muted)" }}>·</span>
            <span className="text-rose-600 dark:text-rose-400 font-semibold">
              {stats.expired} {lbl("منتهي", "Expired")}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving || uploading}
            className="h-9 px-3.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition hover:opacity-80 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            <X className="w-4 h-4" />
            <span>{lbl("إغلاق", "Close")}</span>
          </button>

          {canEdit && typeof onSave === "function" && (
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={saving || uploading || replacingBusy}
              className="h-9 px-4 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer shadow-sm"
              style={{ background: "var(--brand-gradient)" }}
            >
              {saving ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>
                {saving
                  ? lbl("جاري الحفظ...", "Saving...")
                  : lbl("حفظ واعتماد المستندات", "Save Documents")}
              </span>
            </button>
          )}
        </div>
      </header>

      {/* ═══ SPLIT TWO-PANE WORKSPACE BODY ═══ */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* ─── LEFT/START PANE: UPLOAD + FILTERS + DOC LIST ─── */}
        <aside
          className="lg:col-span-5 xl:col-span-4 border-e flex flex-col min-h-0 overflow-hidden"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-default)",
          }}
        >
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
            {/* Optional Entity-Specific Top Strip (e.g. Fleet COA/Insurance/Noise) */}
            {topExtraContent}

            {/* Update Reason (optional) */}
            {canEdit && showReason && (
              <div
                className="p-2.5 rounded-xl border space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                }}
              >
                <label
                  className="text-[11px] font-semibold block"
                  style={{ color: "var(--text-muted)" }}
                >
                  {lbl(
                    "ملاحظة / سبب التحديث (يُحفظ في سجل التحديثات)",
                    "Update Note / Reason (Logged to History)"
                  )}
                </label>
                <Input
                  value={effectiveReason}
                  onChange={(e) => setEffectiveReason(e.target.value)}
                  placeholder={lbl(
                    "مثال: تجديد رخصة أو رفع وثيقة محدثة...",
                    "e.g. License renewal or updated file upload..."
                  )}
                  className="h-8 text-xs"
                />
              </div>
            )}

            {/* Drag-and-Drop Upload Panel */}
            {canEdit && (
              <div
                className="rounded-xl border p-3 space-y-2.5"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-sky-500" />
                    {lbl(
                      "إضافة ورفع مستند جديد (Google Drive)",
                      "Upload & Add Document (Google Drive)"
                    )}
                  </span>
                </div>

                {/* Dropzone */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    if (e.dataTransfer?.files?.length) {
                      uploadFilesToList(e.dataTransfer.files);
                    }
                  }}
                  onClick={() => !uploading && fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition ${
                    dragOver ? "scale-[1.01]" : ""
                  }`}
                  style={{
                    borderColor: dragOver
                      ? "var(--brand-primary)"
                      : "var(--border-default)",
                    backgroundColor: "var(--bg-card)",
                  }}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="application/pdf,image/*,.doc,.docx,.xls,.xlsx"
                    onChange={(e) => {
                      uploadFilesToList(e.target.files);
                      e.target.value = "";
                    }}
                    className="hidden"
                  />
                  {uploading ? (
                    <div className="py-1 space-y-1">
                      <RefreshCw className="w-6 h-6 mx-auto animate-spin text-sky-500" />
                      <div className="text-xs font-bold text-sky-600 dark:text-sky-400">
                        {lbl(
                          "جاري الرفع إلى Google Drive...",
                          "Uploading to Google Drive..."
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <Upload className="w-6 h-6 mx-auto text-sky-500" />
                      <div className="text-xs font-bold">
                        {lbl(
                          "اسحب وأفلت الملفات هنا أو انقر للاختيار",
                          "Drag & drop files here or click to browse"
                        )}
                      </div>
                      <div
                        className="text-[11px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {lbl(
                          "يدعم PDF والصور وملفات Office حتى 25 ميغابايت (ملف أو عدة ملفات)",
                          "PDF, Images & Office files up to 25 MB (single or multi-file)"
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Optional Metadata Before/Alongside Upload */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Field compact label={lbl("مسمى المستند", "Document Title")}>
                    <Input
                      value={pendingName}
                      onChange={(e) => setPendingName(e.target.value)}
                      placeholder={lbl("اختياري — أو يؤخذ من اسم الملف", "Optional — defaults to filename")}
                      className="h-8 text-xs"
                    />
                  </Field>
                  <Field compact label={lbl("التصنيف", "Category")}>
                    <Select
                      value={pendingCategory}
                      onChange={(e) => setPendingCategory(e.target.value)}
                      className="h-8 text-xs py-0"
                    >
                      <option value="">{lbl("— تصنيف عام —", "— General —")}</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {lbl(c.ar, c.en)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field compact label={lbl("رقم المرجع / الوثيقة", "Doc / Ref No")}>
                    <Input
                      value={pendingDocNo}
                      onChange={(e) => setPendingDocNo(e.target.value)}
                      placeholder="Ref #"
                      className="h-8 text-xs font-mono"
                    />
                  </Field>
                  <Field compact label={lbl("تاريخ الانتهاء", "Expiry Date")}>
                    <Input
                      type="date"
                      value={pendingExpiry}
                      onChange={(e) => setPendingExpiry(e.target.value)}
                      className="h-8 text-xs font-mono tabular-nums"
                    />
                  </Field>
                </div>

                {quickTitles.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    {quickTitles.map((qt, i) => {
                      const val = lbl(qt.ar, qt.en);
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setPendingName(val)}
                          className="text-[10.5px] px-2 py-0.5 rounded-md border transition hover:opacity-80 cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-card)",
                            borderColor: "var(--border-default)",
                            color: "var(--text-muted)",
                          }}
                        >
                          + {val}
                        </button>
                      );
                    })}
                  </div>
                )}

                {pendingName.trim() && (
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={addMetadataOnly}
                      disabled={uploading}
                      className="h-7 px-3 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer hover:opacity-80"
                      style={{
                        backgroundColor: "var(--bg-card)",
                        borderColor: "var(--border-default)",
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{lbl("إضافة سجل بدون ملف", "Add Record Only")}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Search & Status Filter */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative flex-1 min-w-[140px]">
                <Search
                  className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none"
                  style={{ color: "var(--text-muted)" }}
                />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={lbl("بحث في المستندات...", "Search documents...")}
                  className="h-8 ps-8 text-xs"
                />
              </div>
              <div
                className="inline-flex items-center rounded-lg border p-0.5"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                }}
              >
                {[
                  { id: "all", ar: "الكل", en: "All" },
                  { id: "valid", ar: "ساري", en: "Valid" },
                  { id: "expiring", ar: "قريب", en: "Soon" },
                  { id: "expired", ar: "منتهي", en: "Exp" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className="px-2 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer"
                    style={
                      statusFilter === f.id
                        ? {
                            background: "var(--brand-gradient)",
                            color: "#ffffff",
                          }
                        : { color: "var(--text-muted)" }
                    }
                  >
                    {lbl(f.ar, f.en)}
                  </button>
                ))}
              </div>
            </div>

            {/* Documents List */}
            {filteredDocs.length === 0 ? (
              <div
                className="py-10 px-4 text-center rounded-xl border border-dashed text-xs"
                style={{
                  borderColor: "var(--border-default)",
                  color: "var(--text-muted)",
                }}
              >
                <FolderOpen className="w-8 h-8 mx-auto mb-2 opacity-40" />
                {localDocs.length === 0
                  ? lbl(
                      "لا توجد مستندات مضافة بعد. اسحب ملفاً للأعلى لرفعه مباشرة.",
                      "No documents attached yet. Drop a file above to upload."
                    )
                  : lbl("لا توجد مستندات مطابقة للبحث", "No matching documents")}
              </div>
            ) : (
              <div
                className="rounded-xl border divide-y overflow-hidden"
                style={{
                  borderColor: "var(--border-default)",
                  backgroundColor: "var(--bg-app)",
                }}
              >
                {filteredDocs.map((doc) => {
                  const isSel = doc.id === selectedId;
                  const st = docStatus(doc.expiry);
                  const dLeft = daysUntilDate(doc.expiry);
                  return (
                    <div
                      key={doc.id}
                      onClick={() => {
                        setSelectedId(doc.id);
                        setEditingActive(false);
                      }}
                      className="p-2.5 flex items-center gap-2.5 cursor-pointer transition"
                      style={{
                        borderColor: "var(--border-default)",
                        backgroundColor: isSel
                          ? "var(--bg-card)"
                          : "transparent",
                        boxShadow: isSel
                          ? "inset 3px 0 0 var(--brand-primary)"
                          : "none",
                      }}
                    >
                      <div
                        className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: "var(--bg-card)",
                          borderColor: "var(--border-default)",
                        }}
                      >
                        {renderDocIcon(doc)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold truncate">
                          {doc.name}
                        </div>
                        <div
                          className="text-[11px] flex items-center gap-1.5 truncate font-mono tabular-nums"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {doc.fileName ? (
                            <span className="truncate">{doc.fileName}</span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400">
                              {lbl("بدون ملف", "No file")}
                            </span>
                          )}
                          {doc.size > 0 && (
                            <>
                              <span>·</span>
                              <span className="shrink-0">
                                {formatFileSize(doc.size)}
                              </span>
                            </>
                          )}
                          {doc.expiry && dLeft !== null && (
                            <>
                              <span>·</span>
                              <span
                                className={
                                  st === "expired"
                                    ? "text-rose-600 dark:text-rose-400 font-semibold"
                                    : st === "critical" || st === "expiring"
                                    ? "text-amber-600 dark:text-amber-400 font-semibold"
                                    : "text-emerald-600 dark:text-emerald-400 font-semibold"
                                }
                              >
                                {dLeft < 0
                                  ? `${lbl("منتهي", "Exp")} (${doc.expiry})`
                                  : `${doc.expiry}`}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteDoc(doc);
                          }}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 shrink-0 cursor-pointer"
                          title={lbl("حذف", "Delete")}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* ─── RIGHT/END PANE: FULL-HEIGHT PREVIEW & METADATA INSPECTOR ─── */}
        <main className="lg:col-span-7 xl:col-span-8 flex flex-col min-h-0 overflow-hidden">
          {!selectedDoc ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div
                className="w-16 h-16 rounded-2xl border flex items-center justify-center mb-3"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                  color: "var(--brand-primary)",
                }}
              >
                <Eye className="w-8 h-8 opacity-75" />
              </div>
              <h3 className="text-sm font-bold mb-1">
                {lbl(
                  "اختر مستنداً للمعاينة أو ارفع ملفاً جديداً",
                  "Select a document to preview or upload a new file"
                )}
              </h3>
              <p
                className="text-xs max-w-md"
                style={{ color: "var(--text-muted)" }}
              >
                {lbl(
                  "يمكنك سحب وإفلات ملفات PDF والصور مباشرة في منطقة الرفع، ومعاينتها بالكامل هنا مع إدارة تواريخ الصلاحية.",
                  "Drag and drop PDFs or images into the upload zone, inspect them at full scale here, and manage expiry dates."
                )}
              </p>
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {/* Inspector Header Bar */}
              <div
                className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {renderDocIcon(selectedDoc)}
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">
                      {selectedDoc.name}
                    </div>
                    <div
                      className="text-[11px] flex items-center gap-2 truncate font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {selectedDoc.docNo && <span>#{selectedDoc.docNo}</span>}
                      {selectedDoc.fileName && <span>{selectedDoc.fileName}</span>}
                      {selectedDoc.expiry && (
                        <span>
                          · {lbl("الانتهاء", "EXP")}: {selectedDoc.expiry}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <input
                    ref={replaceFileRef}
                    type="file"
                    accept="application/pdf,image/*,.doc,.docx,.xls,.xlsx"
                    onChange={handleReplaceFile}
                    className="hidden"
                  />

                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => replaceFileRef.current?.click()}
                        disabled={replacingBusy}
                        className="h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 hover:opacity-80 cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-app)",
                          borderColor: "var(--border-default)",
                        }}
                      >
                        {replacingBusy ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5 text-sky-500" />
                        )}
                        <span>
                          {selectedDoc.url
                            ? lbl("استبدال الملف", "Replace File")
                            : lbl("رفع ملف", "Upload File")}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          editingActive
                            ? setEditingActive(false)
                            : startEditSelected()
                        }
                        className="h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 hover:opacity-80 cursor-pointer"
                        style={{
                          backgroundColor: editingActive
                            ? "var(--brand-primary)"
                            : "var(--bg-app)",
                          borderColor: editingActive
                            ? "var(--brand-primary)"
                            : "var(--border-default)",
                          color: editingActive
                            ? "#ffffff"
                            : "var(--text-primary)",
                        }}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{lbl("تعديل البيانات", "Edit Info")}</span>
                      </button>
                    </>
                  )}

                  {canDownload && selectedDoc.url && (
                    <a
                      href={downloadUrl}
                      download={selectedDoc.fileName || selectedDoc.name}
                      target="_blank"
                      rel="noreferrer"
                      className="h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 hover:opacity-80"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        borderColor: "var(--border-default)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{lbl("تحميل", "Download")}</span>
                    </a>
                  )}

                  {selectedDoc.url && (
                    <button
                      type="button"
                      onClick={() =>
                        openPreviewModal({
                          title: selectedDoc.name,
                          blobUrl: previewUrl,
                          fileName: selectedDoc.fileName || selectedDoc.name,
                        })
                      }
                      className="h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 hover:opacity-80 cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        borderColor: "var(--border-default)",
                      }}
                      title={lbl("فتح في نافذة مستقلة", "Popout Preview")}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Inline Edit Metadata Panel when Active */}
              {editingActive && editDraft && (
                <div
                  className="p-3.5 border-b space-y-2.5 shrink-0"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                  }}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <Field compact label={lbl("اسم المستند *", "Document Name *")}>
                      <Input
                        value={editDraft.name || ""}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, name: e.target.value })
                        }
                        className="h-8 text-xs"
                      />
                    </Field>
                    <Field compact label={lbl("التصنيف", "Category")}>
                      <Select
                        value={editDraft.category || ""}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            category: e.target.value,
                          })
                        }
                        className="h-8 text-xs py-0"
                      >
                        <option value="">{lbl("عام", "General")}</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {lbl(c.ar, c.en)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field compact label={lbl("رقم الوثيقة", "Document No")}>
                      <Input
                        value={editDraft.docNo || ""}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, docNo: e.target.value })
                        }
                        className="h-8 text-xs font-mono"
                      />
                    </Field>
                    <Field compact label={lbl("تاريخ الانتهاء", "Expiry Date")}>
                      <Input
                        type="date"
                        value={editDraft.expiry || ""}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, expiry: e.target.value })
                        }
                        className="h-8 text-xs font-mono tabular-nums"
                      />
                    </Field>
                  </div>
                  <div className="flex flex-wrap items-end gap-2.5">
                    <div className="flex-1 min-w-[200px]">
                      <Field compact label={lbl("ملاحظات", "Notes")}>
                        <Input
                          value={editDraft.notes || ""}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, notes: e.target.value })
                          }
                          className="h-8 text-xs"
                        />
                      </Field>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingActive(false)}
                      className="h-8 px-3 rounded-lg border text-xs font-semibold cursor-pointer"
                      style={{
                        borderColor: "var(--border-default)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {lbl("إلغاء", "Cancel")}
                    </button>
                    <button
                      type="button"
                      onClick={saveEditSelected}
                      className="h-8 px-4 rounded-lg text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                      style={{ background: "var(--brand-gradient)" }}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{lbl("تطبيق التعديل", "Apply Edit")}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Live Document Preview Area */}
              <div className="flex-1 min-h-0 overflow-auto p-3 flex flex-col">
                {!selectedDoc.url ? (
                  <div
                    className="flex-1 rounded-xl border border-dashed flex flex-col items-center justify-center p-8 text-center"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    <Paperclip
                      className="w-10 h-10 mb-2 opacity-40"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <div className="text-sm font-bold mb-1">
                      {lbl(
                        "هذا المستند لا يحتوي على ملف مرفق بعد",
                        "No file attached to this document record yet"
                      )}
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => replaceFileRef.current?.click()}
                        disabled={replacingBusy}
                        className="mt-3 h-9 px-4 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                        style={{ background: "var(--brand-gradient)" }}
                      >
                        <Upload className="w-4 h-4" />
                        <span>
                          {lbl(
                            "رفع ملف الآن إلى Google Drive",
                            "Upload File Now to Google Drive"
                          )}
                        </span>
                      </button>
                    )}
                  </div>
                ) : isPdfFile(selectedDoc) ? (
                  <div
                    className="flex-1 min-h-[380px] rounded-xl border overflow-hidden flex flex-col"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    <PdfCanvasViewer
                      blobUrl={previewUrl}
                      title={selectedDoc.name}
                      fileName={selectedDoc.fileName || `${selectedDoc.name}.pdf`}
                      maxHeight="100%"
                    />
                  </div>
                ) : isImageFile(selectedDoc) ? (
                  <div
                    className="flex-1 rounded-xl border p-4 flex items-center justify-center overflow-auto"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    <img
                      src={previewUrl}
                      alt={selectedDoc.name}
                      className="max-w-full max-h-full object-contain rounded-lg shadow-sm"
                    />
                  </div>
                ) : (
                  <div
                    className="flex-1 rounded-xl border flex flex-col items-center justify-center p-8 text-center"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    <FileText
                      className="w-12 h-12 mb-3 opacity-60"
                      style={{ color: "var(--brand-primary)" }}
                    />
                    <div className="text-sm font-bold mb-1">
                      {selectedDoc.fileName || selectedDoc.name}
                    </div>
                    <div
                      className="text-xs mb-4"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {lbl(
                        "هذا النوع من الملفات جاهز للتحميل أو الفتح المباشر",
                        "This file type is ready for direct download or opening"
                      )}
                    </div>
                    {canDownload && (
                      <a
                        href={downloadUrl}
                        download={selectedDoc.fileName || selectedDoc.name}
                        target="_blank"
                        rel="noreferrer"
                        className="h-9 px-4 rounded-lg text-xs font-bold text-white flex items-center gap-1.5"
                        style={{ background: "var(--brand-gradient)" }}
                      >
                        <Download className="w-4 h-4" />
                        <span>{lbl("تحميل الملف", "Download File")}</span>
                      </a>
                    )}
                  </div>
                )}

                {selectedDoc.notes && (
                  <div
                    className="mt-2.5 p-2.5 rounded-xl border text-xs"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <strong style={{ color: "var(--text-primary)" }}>
                      {lbl("ملاحظات", "Notes")}:{" "}
                    </strong>
                    {selectedDoc.notes}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default FullScreenDocumentManager;
