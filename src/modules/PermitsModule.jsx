/* ═══════════════════════════════════════════════════════════
 * PERMIT LIBRARY MODULE
 * Stores, previews, and downloads official permit templates only.
 * No flight permit generation, field mapping, or auto-fill workflows.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo } from "react";
import {
  Plus,
  Edit,
  Trash2,
  Search,
  Save,
  BookOpen,
  Globe,
  Upload,
  Paperclip,
  X,
  MapPin,
  Eye,
  Download,
  FileText,
} from "lucide-react";
import { Field } from "../components/ui/Field";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Modal } from "../components/ui/Modal";
import { PdfCanvasViewer } from "../components/ui/PdfCanvasViewer";
import {
  permitTemplatesAPI,
  uploadFile,
  toPreviewFileUrl,
} from "../api";
import { can as checkPerm } from "../config/permissions";
import {
  getCountryFromAirport,
  getAvailableCountries,
} from "../config/airportCountries";
import {
  parseTemplateCountries,
  getCachedPermitTemplatesSync,
  setCachedPermitTemplatesSync,
  resolveCountryNameFromIcao,
} from "../utils/operationalFormsService";
import {
  showToast,
  confirmAction,
  openPreviewModal,
} from "../utils/dialog";
import { useBiText } from "../contexts";

const cardStyle = {
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-default)",
  boxShadow: "var(--shadow-sm)",
};

const innerBoxStyle = {
  backgroundColor: "var(--bg-app)",
  border: "1px solid var(--border-default)",
};

const PERMIT_TYPES = [
  "OVERFLIGHT",
  "LANDING",
  "DIPLOMATIC",
  "TECHNICAL",
  "CHARTER",
  "CARGO",
];

function isHtmlAttachment(att) {
  return Boolean(
    att?.isHtml ||
      att?.type === "text/html" ||
      att?.mime === "text/html" ||
      /\.html?$/i.test(String(att?.name || ""))
  );
}

function isPdfAttachment(att) {
  return Boolean(
    !isHtmlAttachment(att) &&
      (att?.type === "application/pdf" ||
        att?.mime === "application/pdf" ||
        /\.pdf$/i.test(String(att?.name || "")))
  );
}

function isImageAttachment(att) {
  return Boolean(
    String(att?.type || att?.mime || "").startsWith("image/") ||
      /\.(png|jpe?g|webp|gif|svg)$/i.test(String(att?.name || ""))
  );
}

/* ═══════════════════════════════════════════════════════════
 * PERMITS LIBRARY — Upload, Store, Preview & Download Only
 * ═══════════════════════════════════════════════════════════ */
export function PermitsLibrary({ user, setSyncStatus, embedded = false }) {
  const lbl = useBiText();
  const [templates, setTemplates] = useState(() => getCachedPermitTemplatesSync());
  const [loading, setLoading] = useState(
    () => getCachedPermitTemplatesSync().length === 0
  );
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState({});
  const [airportHint, setAirportHint] = useState("");
  const [countrySearch, setCountrySearch] = useState("");
  const [uploadingFile, setUploadingFile] = useState(false);

  const canEdit = checkPerm(user, "permits.edit");
  const canCreate = checkPerm(user, "permits.create");
  const canDelete = checkPerm(user, "permits.delete");

  const AVAILABLE_COUNTRIES = useMemo(() => getAvailableCountries(), []);

  const loadData = async () => {
    if (templates.length === 0) setLoading(true);
    try {
      const list = await permitTemplatesAPI.list().catch(() => []);
      if (Array.isArray(list)) {
        setTemplates(list);
        setCachedPermitTemplatesSync(list);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const onUpdated = () => setTemplates(getCachedPermitTemplatesSync());
    window.addEventListener("aeroops:permit-templates-updated", onUpdated);
    return () => {
      window.removeEventListener("aeroops:permit-templates-updated", onUpdated);
    };
  }, []);

  const openNew = () => {
    if (!canCreate) {
      return showToast(lbl("⚠️ ليس لديك صلاحية", "⚠️ Permission denied"), "warning");
    }
    setDraft({
      country: "",
      countries: [],
      name: "",
      permitType: "OVERFLIGHT",
      attachments: [],
      notes: "",
    });
    setAirportHint("");
    setCountrySearch("");
    setEditing("new");
  };

  const openEdit = (tpl) => {
    if (!canEdit) {
      return showToast(lbl("⚠️ ليس لديك صلاحية", "⚠️ Permission denied"), "warning");
    }
    const countries = parseTemplateCountries(tpl);
    setDraft({
      ...tpl,
      countries,
      country: countries[0] || tpl.country || "",
      attachments: Array.isArray(tpl.attachments) ? tpl.attachments : [],
    });
    setAirportHint("");
    setCountrySearch("");
    setEditing(tpl.id);
  };

  const toggleDraftCountry = (countryName) => {
    const clean = String(countryName || "").trim();
    if (!clean) return;
    setDraft((prev) => {
      const cur = parseTemplateCountries(prev);
      const exists = cur.some((c) => c.toLowerCase() === clean.toLowerCase());
      const next = exists
        ? cur.filter((c) => c.toLowerCase() !== clean.toLowerCase())
        : [...cur, clean];
      return {
        ...prev,
        countries: next,
        country: next.join(", "),
      };
    });
  };

  const handleAirportHint = (icao) => {
    setAirportHint(icao);
    if (icao.length >= 2) {
      const detected =
        resolveCountryNameFromIcao(icao) || getCountryFromAirport(icao);
      if (detected && detected !== icao) {
        setDraft((prev) => {
          const cur = parseTemplateCountries(prev);
          const next = cur.some(
            (c) => c.toLowerCase() === detected.toLowerCase()
          )
            ? cur
            : [...cur, detected];
          return {
            ...prev,
            countries: next,
            country: next.join(", "),
            name:
              prev.name ||
              `${detected} ${prev.permitType || "Permit"} Template`,
          };
        });
      }
    }
  };

  const uploadTemplateAttachment = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      e.target.value = "";
      return showToast(
        lbl("⚠️ الحد الأقصى لحجم الملف 15 MB", "⚠️ Max file size is 15 MB"),
        "warning"
      );
    }

    setUploadingFile(true);
    try {
      const isHtml =
        file.type === "text/html" || /\.html?$/i.test(file.name || "");
      let htmlContent = "";
      if (isHtml) {
        const rawText = await file.text();
        if (rawText.length <= 45000) htmlContent = rawText;
      }

      const result = await uploadFile(file, "permits-templates");
      const newAtt = {
        name: file.name,
        fileName: result?.fileName || file.name,
        url:
          result?.fileUrl ||
          (isHtml && htmlContent
            ? `data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`
            : ""),
        viewUrl: result?.viewUrl || "",
        fileId: result?.fileId || "",
        path: result?.filePath || "",
        size: result?.size || file.size,
        type:
          file.type ||
          result?.mimeType ||
          (isHtml ? "text/html" : "application/pdf"),
        ...(isHtml ? { isHtml: true, htmlContent } : {}),
      };

      setDraft((prev) => ({
        ...prev,
        name:
          prev.name ||
          (prev.country
            ? `${prev.country} ${prev.permitType || "Permit"}`
            : file.name.replace(/\.[^/.]+$/, "")),
        attachments: [...(prev.attachments || []), newAtt],
      }));
      showToast(
        lbl("✅ تم رفع النموذج وحفظه في المكتبة", "✅ Template uploaded"),
        "success"
      );
    } catch (err) {
      showToast(lbl("❌ فشل الرفع: ", "❌ Upload failed: ") + err.message, "error");
    } finally {
      setUploadingFile(false);
      e.target.value = "";
    }
  };

  const previewAttachment = (att, titlePrefix = "") => {
    if (!att) return;
    if (isHtmlAttachment(att) && att.htmlContent) {
      openPreviewModal({
        title: titlePrefix ? `${titlePrefix} — ${att.name}` : att.name,
        html: att.htmlContent,
        fileName: att.name,
      });
      return;
    }
    if (!att.url || att.url === "[Data URL - Local Only]") {
      showToast(
        lbl("⚠️ ملف المعاينة غير متوفر", "⚠️ Preview file unavailable"),
        "warning"
      );
      return;
    }
    openPreviewModal({
      title: titlePrefix ? `${titlePrefix} — ${att.name}` : att.name,
      blobUrl: toPreviewFileUrl(att.url, att.name),
      fileName: att.name,
    });
  };

  const downloadAttachment = async (att, tplName = "permit_template") => {
    if (!att) return;
    const fileName = att.name || att.fileName || `${tplName}.pdf`;
    try {
      if (isHtmlAttachment(att) && att.htmlContent) {
        const blob = new Blob([att.htmlContent], {
          type: "text/html;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        return;
      }

      if (!att.url || att.url === "[Data URL - Local Only]") {
        showToast(
          lbl("⚠️ رابط تحميل الملف غير متاح", "⚠️ File download URL unavailable"),
          "warning"
        );
        return;
      }

      const fetchUrl = toPreviewFileUrl(att.url, fileName);
      const res = await fetch(fetchUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch (err) {
      // Fallback anchor download
      try {
        const a = document.createElement("a");
        a.href = toPreviewFileUrl(att.url, fileName);
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch {
        showToast(
          lbl("❌ تعذر تحميل الملف: ", "❌ Download failed: ") + err.message,
          "error"
        );
      }
    }
  };

  const save = async () => {
    const selectedCountries = parseTemplateCountries(draft);
    const normalizedDraft = {
      ...draft,
      countries: selectedCountries,
      country: selectedCountries.join(", ") || draft.country || "",
    };
    if (
      (!normalizedDraft.country && selectedCountries.length === 0) ||
      !normalizedDraft.name
    ) {
      return showToast(
        lbl(
          "⚠️ اختر دولة واحدة على الأقل وأدخل اسم النموذج",
          "⚠️ Select at least one country and enter template name"
        ),
        "warning"
      );
    }
    setSyncStatus?.("syncing");
    try {
      let nextList = [];
      if (editing === "new") {
        const created = await permitTemplatesAPI.create(normalizedDraft);
        nextList = [...templates, { ...normalizedDraft, id: created.id }];
      } else {
        await permitTemplatesAPI.update(editing, normalizedDraft);
        nextList = templates.map((x) =>
          x.id === editing ? { ...normalizedDraft, id: editing } : x
        );
      }
      setTemplates(nextList);
      setCachedPermitTemplatesSync(nextList);
      setEditing(null);
      setSyncStatus?.("synced");
      showToast(
        lbl("✅ تم حفظ النموذج في مكتبة التصاريح", "✅ Template saved in library"),
        "success"
      );
    } catch (e) {
      showToast(lbl("❌ فشل الحفظ: ", "❌ Save failed: ") + e.message, "error");
      setSyncStatus?.("error");
    }
  };

  const remove = async (id) => {
    if (!canDelete) {
      return showToast(lbl("⚠️ ليس لديك صلاحية", "⚠️ Permission denied"), "warning");
    }
    if (
      !(await confirmAction(
        lbl("حذف هذا النموذج من المكتبة؟", "Delete this template from library?")
      ))
    ) {
      return;
    }
    try {
      await permitTemplatesAPI.remove(id);
      const nextList = templates.filter((x) => x.id !== id);
      setTemplates(nextList);
      setCachedPermitTemplatesSync(nextList);
      showToast(lbl("✅ تم حذف النموذج", "✅ Template deleted"), "success");
    } catch (e) {
      showToast(lbl("❌ فشل الحذف: ", "❌ Delete failed: ") + e.message, "error");
    }
  };

  const grouped = useMemo(() => {
    const map = {};
    templates
      .filter((t) => {
        if (!search.trim()) return true;
        const cStr = parseTemplateCountries(t).join(" ");
        return `${cStr} ${t.country || ""} ${t.name || ""} ${t.permitType || ""} ${t.notes || ""}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
      })
      .forEach((t) => {
        const countries = parseTemplateCountries(t);
        const primaryKey =
          countries.length > 1
            ? `${countries[0]} (+${countries.length - 1})`
            : countries[0] || t.country || lbl("عام", "General");
        if (!map[primaryKey]) map[primaryKey] = [];
        map[primaryKey].push(t);
      });
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  }, [templates, search, lbl]);

  return (
    <div className="space-y-4 fade-in">
      {!embedded && (
        <div className="rounded-xl p-3" style={cardStyle}>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white shadow-xs shrink-0"
                style={{ background: "var(--brand-gradient)" }}
              >
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <h1
                  className="text-base md:text-lg font-bold leading-tight"
                  style={{ color: "var(--text-primary)" }}
                >
                  {lbl("مكتبة التصاريح (Permit Library)", "Permit Library")}
                </h1>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  {lbl(
                    "الاحتفاظ بنماذج تصاريح الدول ومعاينتها وتحميلها فقط",
                    "Store, preview, and download country permit template files only"
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl p-4" style={cardStyle}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3"
              style={{ color: "var(--text-muted)" }}
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lbl(
                "بحث باسم الدولة أو النموذج أو نوع التصريح...",
                "Search by country, template name, or permit type..."
              )}
              className="ps-9"
            />
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span
              className="text-xs font-mono tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              {grouped.length} {lbl("دولة", "countries")} · {templates.length}{" "}
              {lbl("نموذج", "templates")}
            </span>
            {canCreate && (
              <button
                type="button"
                onClick={openNew}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold text-white whitespace-nowrap shrink-0 cursor-pointer"
                style={{ background: "var(--brand-gradient)" }}
              >
                <Plus className="w-4 h-4" />{" "}
                {lbl("إضافة / رفع نموذج", "Add / Upload Template")}
              </button>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <div
          className="text-center py-12 text-sm"
          style={{ color: "var(--text-muted)" }}
        >
          {lbl("جاري التحميل...", "Loading...")}
        </div>
      ) : grouped.length === 0 ? (
        <div className="text-center py-12 rounded-xl" style={cardStyle}>
          <BookOpen
            className="w-12 h-12 mx-auto mb-2 opacity-30"
            style={{ color: "var(--text-muted)" }}
          />
          <div className="text-sm" style={{ color: "var(--text-muted)" }}>
            {lbl(
              'لا توجد نماذج محفوظة في المكتبة — اضغط "إضافة / رفع نموذج" للاحتفاظ بالملفات وتحميلها',
              'No templates saved yet — click "Add / Upload Template" to store and download files'
            )}
          </div>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {grouped.map(([country, list]) => (
            <div
              key={country}
              className="rounded-xl overflow-hidden"
              style={cardStyle}
            >
              <div
                className="p-3 border-b flex items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Globe
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--brand-primary)" }}
                  />
                  <div className="font-bold text-sm truncate" style={{ color: "var(--text-primary)" }}>
                    {country}
                  </div>
                </div>
                <span
                  className="text-[11px] font-mono tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  {list.length} {lbl("نموذج", "tpl")}
                </span>
              </div>

              <div className="p-3 space-y-2">
                {list.map((tpl) => {
                  const atts = Array.isArray(tpl.attachments) ? tpl.attachments : [];
                  const primaryAtt = atts[0];
                  const extraCountries = parseTemplateCountries(tpl);
                  return (
                    <div
                      key={tpl.id}
                      className="p-2.5 rounded-lg border text-xs space-y-2"
                      style={innerBoxStyle}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className="font-bold leading-snug"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {tpl.name}
                        </div>
                        <span className="font-mono text-[10px] font-bold text-sky-600 dark:text-sky-400 shrink-0">
                          {tpl.permitType || "PERMIT"}
                        </span>
                      </div>

                      {extraCountries.length > 1 && (
                        <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                          {lbl("الدول:", "Countries:")} {extraCountries.join("، ")}
                        </div>
                      )}

                      {tpl.notes && (
                        <div
                          className="text-[11px] line-clamp-2"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {tpl.notes}
                        </div>
                      )}

                      {atts.length > 0 ? (
                        <div className="space-y-1">
                          {atts.map((att, idx) => (
                            <div
                              key={`${att.name}-${idx}`}
                              className="flex items-center justify-between gap-1.5 px-2 py-1 rounded border"
                              style={{
                                backgroundColor: "var(--bg-card)",
                                borderColor: "var(--border-default)",
                              }}
                            >
                              <span
                                className="text-[11px] font-medium truncate flex items-center gap-1.5 min-w-0"
                                style={{ color: "var(--text-primary)" }}
                                title={att.name}
                              >
                                <Paperclip className="w-3 h-3 text-sky-500 shrink-0" />
                                <span className="truncate">{att.name}</span>
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    previewAttachment(
                                      att,
                                      `${tpl.country || ""} — ${tpl.name}`
                                    )
                                  }
                                  className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  {lbl("معاينة", "View")}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => downloadAttachment(att, tpl.name)}
                                  className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Download className="w-3 h-3" />
                                  {lbl("تحميل", "Download")}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div
                          className="text-[11px] italic"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {lbl("لا يوجد ملف مرفق بعد", "No file attached yet")}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-1 pt-1 border-t" style={{ borderColor: "var(--border-default)" }}>
                        <div className="flex items-center gap-1">
                          {primaryAtt && (
                            <button
                              type="button"
                              onClick={() => downloadAttachment(primaryAtt, tpl.name)}
                              className="px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              {lbl("تحميل النموذج", "Download Template")}
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEdit(tpl)}
                              className="p-1.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 cursor-pointer"
                              title={lbl("تعديل", "Edit")}
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => remove(tpl.id)}
                              className="p-1.5 rounded bg-rose-500/15 text-rose-500 cursor-pointer"
                              title={lbl("حذف", "Delete")}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Template Modal (Storage + Preview + Download Only) */}
      <Modal
        open={!!editing}
        title={
          editing === "new"
            ? lbl("إضافة نموذج تصريح إلى المكتبة", "Add Permit Template to Library")
            : `${lbl("تعديل نموذج التصريح:", "Edit Permit Template:")} ${draft.name || ""}`
        }
        onClose={() => setEditing(null)}
        size="full"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 rounded-lg text-sm font-bold border cursor-pointer"
              style={{
                borderColor: "var(--border-default)",
                color: "var(--text-muted)",
              }}
            >
              {lbl("إلغاء", "Cancel")}
            </button>
            <button
              type="button"
              onClick={save}
              className="px-5 py-2 rounded-lg text-sm font-bold text-white flex items-center gap-2 cursor-pointer"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Save className="w-4 h-4" />
              {lbl("حفظ في المكتبة", "Save in Library")}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-5 space-y-3">
            <div className="p-3 rounded-xl border space-y-2.5" style={innerBoxStyle}>
              <h4
                className="text-xs font-bold flex items-center gap-2"
                style={{ color: "var(--text-primary)" }}
              >
                <MapPin
                  className="w-4 h-4"
                  style={{ color: "var(--brand-primary)" }}
                />
                {lbl("بيانات النموذج والدولة", "Template & Country Details")}
              </h4>

              <div className="grid sm:grid-cols-2 gap-2.5">
                <Field label={lbl("كود مطار ICAO لإضافة دولة (اختياري)", "ICAO Hint (Optional)")}>
                  <Input
                    value={airportHint}
                    onChange={(e) => handleAirportHint(e.target.value.toUpperCase())}
                    placeholder="HLLT, HECA, GMMN..."
                    maxLength={4}
                    className="font-mono text-xs"
                  />
                </Field>
                <Field label={lbl("نوع التصريح / Permit Type", "Permit Type")}>
                  <Select
                    value={draft.permitType || "OVERFLIGHT"}
                    onChange={(e) =>
                      setDraft({ ...draft, permitType: e.target.value })
                    }
                    className="text-xs"
                  >
                    {PERMIT_TYPES.map((pt) => (
                      <option key={pt} value={pt}>
                        {pt}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <div
                className="p-2.5 rounded-lg border space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[11px] font-bold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {lbl("الدول المرتبطة", "Linked Countries")} (
                    {parseTemplateCountries(draft).length}) *
                  </span>
                  {parseTemplateCountries(draft).length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({ ...draft, countries: [], country: "" })
                      }
                      className="text-[10px] text-rose-500 font-bold hover:underline"
                    >
                      {lbl("مسح الكل", "Clear All")}
                    </button>
                  )}
                </div>

                {parseTemplateCountries(draft).length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {parseTemplateCountries(draft).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => toggleDraftCountry(c)}
                        className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-700 dark:text-sky-300 text-[11px] font-bold flex items-center gap-1"
                      >
                        <span>{c}</span>
                        <X className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                )}

                <Input
                  value={countrySearch}
                  onChange={(e) => setCountrySearch(e.target.value)}
                  placeholder={lbl("ابحث لاختيار دولة أو أكثر...", "Search countries...")}
                  className="text-xs py-1"
                />

                <div
                  className="max-h-28 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1 p-1 rounded border"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  {AVAILABLE_COUNTRIES.filter(
                    (c) =>
                      !countrySearch.trim() ||
                      c.toLowerCase().includes(countrySearch.trim().toLowerCase())
                  ).map((c) => {
                    const checked = parseTemplateCountries(draft).some(
                      (x) => x.toLowerCase() === c.toLowerCase()
                    );
                    return (
                      <label
                        key={c}
                        className={`flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[11px] cursor-pointer truncate ${
                          checked
                            ? "bg-sky-500/20 font-bold"
                            : "hover:bg-black/5 dark:hover:bg-white/5"
                        }`}
                        style={{ color: "var(--text-primary)" }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDraftCountry(c)}
                          className="w-3.5 h-3.5 accent-sky-600 shrink-0"
                        />
                        <span className="truncate">{c}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <Field label={lbl("اسم النموذج / Template Name *", "Template Name *")}>
                <Input
                  value={draft.name || ""}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder={lbl(
                    "مثال: Egypt Landing Permit Form",
                    "e.g. Egypt Landing Permit Form"
                  )}
                />
              </Field>
            </div>

            {/* File Upload & Storage */}
            <div className="p-3.5 rounded-xl border space-y-2.5" style={innerBoxStyle}>
              <h4
                className="text-xs font-bold flex items-center gap-2"
                style={{ color: "var(--text-primary)" }}
              >
                <Paperclip className="w-4 h-4 text-sky-500" />
                {lbl("ملفات النموذج المحفوظة (للمعاينة والتحميل)", "Stored Template Files")}
              </h4>

              {(draft.attachments || []).map((att, i) => (
                <div
                  key={`${att.name}-${i}`}
                  className="flex flex-wrap items-center gap-2 p-2 rounded-lg border text-xs"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                  }}
                >
                  <FileText className="w-4 h-4 text-sky-500 shrink-0" />
                  <span
                    className="flex-1 font-bold truncate"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {att.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => previewAttachment(att, draft.country || draft.name)}
                    className="p-1.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400"
                    title={lbl("معاينة", "Preview")}
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadAttachment(att, draft.name)}
                    className="p-1.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    title={lbl("تحميل", "Download")}
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        attachments: (draft.attachments || []).filter(
                          (_, idx) => idx !== i
                        ),
                      })
                    }
                    className="p-1.5 rounded bg-rose-500/15 text-rose-500"
                    title={lbl("إزالة", "Remove")}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              <label
                className="flex items-center justify-center gap-2 p-3 rounded-xl cursor-pointer border-2 border-dashed text-xs font-bold transition hover:bg-sky-500/5"
                style={{
                  borderColor: "var(--brand-primary)",
                  color: "var(--brand-primary)",
                }}
              >
                <Upload className="w-4 h-4" />
                {uploadingFile
                  ? lbl("جاري رفع الملف...", "Uploading file...")
                  : lbl(
                      "رفع ملف النموذج (PDF / Word / Excel / HTML / Image)",
                      "Upload Template File (PDF / Word / Excel / HTML / Image)"
                    )}
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.html,.htm,image/*,application/pdf,text/html"
                  disabled={uploadingFile}
                  onChange={uploadTemplateAttachment}
                  className="hidden"
                />
              </label>
            </div>

            <Field label={lbl("ملاحظات (اختياري)", "Notes (Optional)")}>
              <textarea
                value={draft.notes || ""}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                rows={2}
                className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                style={{
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                  backgroundColor: "var(--bg-app)",
                }}
                placeholder={lbl(
                  "ملاحظات مرجعية أو تعليمات تقديم النموذج...",
                  "Reference notes or submission instructions..."
                )}
              />
            </Field>
          </div>

          {/* RIGHT PANE: File Preview */}
          <div
            className="lg:col-span-7 lg:sticky lg:top-0 h-[76vh] min-h-[500px] rounded-xl border flex flex-col overflow-hidden"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
          >
            {(() => {
              const atts = Array.isArray(draft.attachments) ? draft.attachments : [];
              const prevPdfAtt = atts.find(isPdfAttachment);
              const prevHtmlAtt = atts.find(isHtmlAttachment);
              const prevImgAtt = atts.find(isImageAttachment);
              const firstAtt = prevPdfAtt || prevHtmlAtt || prevImgAtt || atts[0];
              return (
                <>
                  <div
                    className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Eye className="w-4 h-4 text-sky-600 shrink-0" />
                      <span
                        className="text-xs font-extrabold truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {firstAtt
                          ? firstAtt.name
                          : lbl("معاينة ملف النموذج", "Template File Preview")}
                      </span>
                    </div>
                    {firstAtt && (
                      <button
                        type="button"
                        onClick={() => downloadAttachment(firstAtt, draft.name)}
                        className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {lbl("تحميل الملف", "Download")}
                      </button>
                    )}
                  </div>

                  <div className="flex-1 min-h-0 flex flex-col overflow-auto">
                    {prevPdfAtt?.url && prevPdfAtt.url !== "[Data URL - Local Only]" ? (
                      <PdfCanvasViewer
                        pdfData={toPreviewFileUrl(
                          prevPdfAtt.url,
                          prevPdfAtt.name || "permit.pdf"
                        )}
                        fileName={prevPdfAtt.name || "permit.pdf"}
                      />
                    ) : prevHtmlAtt?.htmlContent ? (
                      <iframe
                        title="Permit Template Preview"
                        srcDoc={prevHtmlAtt.htmlContent}
                        className="w-full flex-1 min-h-full bg-white border-0"
                      />
                    ) : prevImgAtt?.url ? (
                      <div className="flex-1 flex items-center justify-center p-4">
                        <img
                          src={toPreviewFileUrl(prevImgAtt.url, prevImgAtt.name)}
                          alt={prevImgAtt.name}
                          className="max-w-full max-h-full object-contain rounded-lg"
                        />
                      </div>
                    ) : firstAtt ? (
                      <div
                        className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <FileText className="w-10 h-10 opacity-40 text-sky-500" />
                        <div
                          className="text-xs font-bold"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {firstAtt.name}
                        </div>
                        <button
                          type="button"
                          onClick={() => downloadAttachment(firstAtt, draft.name)}
                          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                        >
                          <Download className="w-4 h-4" />
                          {lbl("تحميل الملف للمعاينة", "Download File")}
                        </button>
                      </div>
                    ) : (
                      <div
                        className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <BookOpen className="w-10 h-10 opacity-30 text-sky-500" />
                        <div
                          className="text-xs font-bold"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {lbl("معاينة ملف التصريح", "Template Preview")}
                        </div>
                        <p className="text-[11px] max-w-xs leading-relaxed">
                          {lbl(
                            "ارفع ملف النموذج (PDF / HTML / Word / صورة) لحفظه في المكتبة وإتاحة معاينته وتحميله مباشرة.",
                            "Upload any template file (PDF / HTML / Word / Image) to store it in the library for preview and direct download."
                          )}
                        </p>
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      </Modal>
    </div>
  );
}

export const PermitsModule = PermitsLibrary;
export default PermitsLibrary;
