/* ═══════════════════════════════════════════════════════════
 * PERMIT GENERATE MODAL — v5.0
 * Live Split-Screen Country Permit Form (HTML + PDF + Official):
 * - Auto-fills from Flight + Multi-Sector Legs + Fleet/CAMO + Crew + Operator Settings
 * - Auto-recognizes HTML attachment placeholders/inputs/cells & renders live auto-filled HTML
 * - Supports AcroForm & Coordinate-mapped PDF live preview
 * - Highlights Missing / Manual Fields for immediate user input
 * - Supports Print, Download (HTML/PDF), and Direct Email via Sender Accounts
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo, useEffect, useCallback } from "react";
import {
  X,
  Save,
  Plane,
  FileText,
  Download,
  Eye,
  Loader2,
  Printer,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  MousePointer2,
  Sparkles,
  Mail,
  Send,
  Code2,
  Stamp,
  FileX,
  Lock,
  Plus,
} from "lucide-react";
import { Field } from "./ui/Field";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";
import { PdfCanvasViewer } from "./ui/PdfCanvasViewer";
import {
  fillPermitPDF,
  downloadPDF,
  openPDF,
  extractPDFFormFields,
} from "../utils/pdfFiller";
import {
  SYSTEM_DATA_CATALOG,
  buildSystemAutoData,
  recognizeHtmlTemplateFields,
  fillHtmlTemplate,
  buildPrintableHtmlDocument,
} from "../utils/htmlTemplateEngine";
import {
  getSpareAircraftCatalog,
  addCustomSpareAircraft,
  getLocalizedFormName,
} from "../utils/operationalFormsService";
import { listEmailAccounts, getDefaultEmailAccount } from "../utils/emailAccounts";
import { sendEmail, toPreviewFileUrl, toDisplayImageUrl } from "../api";
import { PDFFieldMapper } from "./PDFFieldMapper";
import { PermitHTMLPreview } from "./PermitHTMLPreview";
import { showToast, printHTMLContent, openPreviewModal } from "../utils/dialog";
import { useBiText, useLangMode } from "../contexts";
import { localizeBiLabel } from "../utils/langMode";

const CORE_REQUEST_FIELDS = [
  { key: "flightNo", ar: "رقم الرحلة", en: "Call Sign" },
  { key: "date", ar: "تاريخ الرحلة", en: "Date of Flight" },
  { key: "aircraft", ar: "تسجيل الطائرة", en: "Aircraft Reg" },
  { key: "aircraftType", ar: "طراز الطائرة", en: "Aircraft Type" },
  { key: "route", ar: "خط السير والقطاعات", en: "Route & Sectors" },
  { key: "std", ar: "وقت الإقلاع (UTC)", en: "STD (UTC)" },
  { key: "sta", ar: "وقت الوصول (UTC)", en: "STA (UTC)" },
  { key: "purpose", ar: "الغرض من الرحلة", en: "Purpose of Flight" },
  { key: "coaExpiry", ar: "انتهاء شهادة الصلاحية", en: "C of A Expiry" },
  { key: "insuranceExpiry", ar: "انتهاء التأمين", en: "Insurance Expiry" },
  { key: "picName", ar: "اسم الكابتن", en: "Captain (PIC)" },
  { key: "pax", ar: "عدد الركاب", en: "PAX" },
  { key: "handlingAgent", ar: "وكيل المناولة", en: "Handling Agent" },
  { key: "entryPoint", ar: "نقطة الدخول الجوي", en: "FIR Entry Point" },
  { key: "exitPoint", ar: "نقطة الخروج الجوي", en: "FIR Exit Point" },
];

export function PermitGenerateModal({
  template: initialTemplate,
  availableTemplates = [],
  flight,
  fleet = [],
  camoList = [],
  crew = [],
  settings = {},
  user,
  existingPermit = null,
  onUpdateTemplate,
  onClose,
  onSave,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();
  const [template, setTemplate] = useState(initialTemplate);
  const localizedTemplateName =
    getLocalizedFormName(template, langMode) || lbl("نموذج تصريح", "Permit Form");
  const effectiveStampUrl =
    settings?.stampEnabled !== false && settings?.stamp
      ? toDisplayImageUrl(settings.stamp)
      : "";

  // 1. Build rich auto-filled values from Flight + Legs + Fleet/CAMO + Crew + Settings
  const initialAutoData = useMemo(
    () =>
      buildSystemAutoData({
        flight,
        fleet,
        camoList,
        crew,
        settings,
        user,
      }),
    [flight, fleet, camoList, crew, settings, user]
  );

  // Merge auto-filled values with any existing saved permit customFields
  const [formData, setFormData] = useState(() => ({
    ...initialAutoData,
    permitNo: existingPermit?.permitNo || "",
    issuedDate:
      existingPermit?.issuedDate || new Date().toISOString().slice(0, 10),
    expiryDate:
      existingPermit?.expiryDate ||
      (flight?.std ? String(flight.std).slice(0, 10) : ""),
    issuedBy:
      existingPermit?.issuedBy ||
      initialTemplate?.name ||
      `${initialTemplate?.country || ""} CAA`,
    status: existingPermit?.status || "PENDING",
    notes: existingPermit?.notes || "",
    ...(existingPermit?.customFields || {}),
  }));

  const [saving, setSaving] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [filledPdfUrl, setFilledPdfUrl] = useState("");
  const [filledPdfBytes, setFilledPdfBytes] = useState(null);
  const [pdfError, setPdfError] = useState("");
  const [acroFields, setAcroFields] = useState([]);
  const [showMapper, setShowMapper] = useState(false);
  const [showHtmlModal, setShowHtmlModal] = useState(false);

  // HTML attachment state
  const [loadedHtmlRaw, setLoadedHtmlRaw] = useState("");
  const [loadingHtml, setLoadingHtml] = useState(false);

  // Direct Email panel state
  const [showEmailPanel, setShowEmailPanel] = useState(false);
  const [emailAccounts, setEmailAccounts] = useState(() => listEmailAccounts());
  const [selectedAccountId, setSelectedAccountId] = useState(
    () => getDefaultEmailAccount(settings?.email)?.id || ""
  );
  const [recipientEmail, setRecipientEmail] = useState("");
  const [sendingPermitEmail, setSendingPermitEmail] = useState(false);

  // Multi Spare Aircraft catalog + manual input state
  const [spareCatalogTick, setSpareCatalogTick] = useState(0);
  const [newSpareReg, setNewSpareReg] = useState("");
  const [newSpareType, setNewSpareType] = useState("");

  useEffect(() => {
    const syncAccounts = () => setEmailAccounts(listEmailAccounts());
    const syncSpares = () => setSpareCatalogTick((v) => v + 1);
    window.addEventListener("aeroops:email-accounts-updated", syncAccounts);
    window.addEventListener("aeroops:spare-acft-updated", syncSpares);
    return () => {
      window.removeEventListener("aeroops:email-accounts-updated", syncAccounts);
      window.removeEventListener("aeroops:spare-acft-updated", syncSpares);
    };
  }, []);

  const spareAircraftCatalog = useMemo(
    () => getSpareAircraftCatalog(fleet, settings),
    [fleet, settings, spareCatalogTick]
  );

  const selectedSpareAcfts = useMemo(() => {
    const raw = formData.rqstSpareAcft || formData.spareAircraft || "";
    const str = String(raw).trim();
    if (!str || str.toUpperCase() === "NONE") return [];
    const seen = new Set();
    return str
      .split(/[,/;\n]+/)
      .map((s) => s.trim().toUpperCase())
      .filter((s) => {
        if (!s || s === "NONE" || seen.has(s)) return false;
        seen.add(s);
        return true;
      });
  }, [formData.rqstSpareAcft, formData.spareAircraft]);

  const applySelectedSpareAcfts = useCallback((nextList) => {
    const normalized = Array.from(
      new Set(
        (nextList || [])
          .map((s) => String(s || "").trim().toUpperCase())
          .filter((s) => s && s !== "NONE")
      )
    );
    const val = normalized.length > 0 ? normalized.join(" / ") : "NONE";
    setFormData((prev) => ({
      ...prev,
      rqstSpareAcft: val,
      spareAircraft: val,
    }));
  }, []);

  const toggleSpareAcftSelection = (reg) => {
    const norm = String(reg || "").trim().toUpperCase();
    if (!norm || norm === "NONE") return;
    if (selectedSpareAcfts.includes(norm)) {
      applySelectedSpareAcfts(selectedSpareAcfts.filter((r) => r !== norm));
    } else {
      applySelectedSpareAcfts([...selectedSpareAcfts, norm]);
    }
  };

  const handleAddManualSpareAcft = () => {
    const regs = newSpareReg
      .split(/[,/;\n]+/)
      .map((s) => s.trim().toUpperCase())
      .filter((s) => s && s !== "NONE");
    if (regs.length === 0) {
      showToast(
        lbl("يرجى إدخال تسجيل الطائرة البديلة", "Please enter spare aircraft registration"),
        "warning"
      );
      return;
    }
    const typeClean = newSpareType.trim().toUpperCase();
    regs.forEach((r) => addCustomSpareAircraft(r, typeClean));
    applySelectedSpareAcfts([...selectedSpareAcfts, ...regs]);
    setNewSpareReg("");
    setNewSpareType("");
    setSpareCatalogTick((v) => v + 1);
    showToast(
      lbl(
        `تم إضافة الطائرة البديلة: ${regs.join(" / ")}`,
        `Added spare aircraft: ${regs.join(" / ")}`
      ),
      "success"
    );
  };

  // Detect attached HTML, PDF, or Image in template
  const htmlAttachment = useMemo(
    () =>
      (template?.attachments || []).find(
        (a) =>
          a.isHtml ||
          a.type === "text/html" ||
          a.mime === "text/html" ||
          /\.html?$/i.test(String(a.name || ""))
      ),
    [template]
  );

  const pdfAttachment = useMemo(
    () =>
      !htmlAttachment
        ? (template?.attachments || []).find(
            (a) =>
              a.type === "application/pdf" ||
              a.mime === "application/pdf" ||
              String(a.name || "").toLowerCase().endsWith(".pdf")
          )
        : null,
    [template, htmlAttachment]
  );

  const imageAttachment = useMemo(
    () =>
      !htmlAttachment && !pdfAttachment
        ? (template?.attachments || []).find(
            (a) =>
              String(a.type || a.mime || "").startsWith("image/") ||
              /\.(png|jpg|jpeg|webp)$/i.test(String(a.name || ""))
          )
        : null,
    [template, htmlAttachment, pdfAttachment]
  );

  // Load HTML attachment content (from inline htmlContent, data: URI, or remote URL)
  useEffect(() => {
    if (!htmlAttachment) {
      setLoadedHtmlRaw("");
      return;
    }
    if (htmlAttachment.htmlContent) {
      setLoadedHtmlRaw(htmlAttachment.htmlContent);
      return;
    }
    const url = String(htmlAttachment.url || "");
    if (url.startsWith("data:text/html")) {
      try {
        const commaIdx = url.indexOf(",");
        const payload = commaIdx >= 0 ? url.slice(commaIdx + 1) : "";
        const isBase64 = url.slice(0, commaIdx).includes(";base64");
        const decoded = isBase64
          ? new TextDecoder().decode(
              Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))
            )
          : decodeURIComponent(payload);
        setLoadedHtmlRaw(decoded);
        return;
      } catch (e) {
        console.warn("HTML data URL decode warning:", e);
      }
    }
    if (url && url !== "[Data URL - Local Only]") {
      let cancelled = false;
      setLoadingHtml(true);
      fetch(toPreviewFileUrl(url, htmlAttachment.name))
        .then((r) => r.text())
        .then((txt) => {
          if (!cancelled) setLoadedHtmlRaw(txt);
        })
        .catch((err) => {
          console.warn("HTML fetch warning:", err);
        })
        .finally(() => {
          if (!cancelled) setLoadingHtml(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [htmlAttachment]);

  // Auto-recognize HTML fields & merge with saved template field mappings
  const recognizedHtmlBundle = useMemo(() => {
    if (!loadedHtmlRaw) return { annotatedHtml: "", fields: [] };
    const { annotatedHtml, fields: autoFields } =
      recognizeHtmlTemplateFields(loadedHtmlRaw);
    const savedFields = Array.isArray(template?.fields) ? template.fields : [];

    // Merge saved mappings (user-configured systemKey/label) over auto-recognized slots/tokens
    const mergedFields = autoFields.map((af) => {
      const saved = savedFields.find(
        (sf) =>
          (af.token && sf.token === af.token) ||
          (af.slotId && sf.slotId === af.slotId) ||
          sf.key === af.key
      );
      if (saved) {
        return {
          ...af,
          ...saved,
          slotId: af.slotId || saved.slotId,
          token: af.token || saved.token,
        };
      }
      return af;
    });

    // Include any extra saved manual/system fields not in autoFields
    savedFields.forEach((sf) => {
      if (
        !mergedFields.some(
          (mf) =>
            mf.key === sf.key ||
            (sf.token && mf.token === sf.token) ||
            (sf.slotId && mf.slotId === sf.slotId)
        )
      ) {
        mergedFields.push(sf);
      }
    });

    return { annotatedHtml, fields: mergedFields };
  }, [loadedHtmlRaw, template?.fields]);

  // Live filled HTML document (with yellow tags for empty fields in preview, clean for print/export)
  const filledHtmlPreviewDoc = useMemo(() => {
    if (!recognizedHtmlBundle.annotatedHtml) return "";
    const filled = fillHtmlTemplate(
      recognizedHtmlBundle.annotatedHtml,
      recognizedHtmlBundle.fields,
      formData,
      { highlightEmpty: true }
    );
    return buildPrintableHtmlDocument(
      filled,
      `${template?.country || ""} — ${template?.name || "Permit"}`,
      { stampUrl: effectiveStampUrl }
    );
  }, [
    recognizedHtmlBundle,
    formData,
    template?.country,
    template?.name,
    effectiveStampUrl,
  ]);

  const getCleanFilledHtmlDoc = useCallback(() => {
    if (!recognizedHtmlBundle.annotatedHtml) return "";
    const filled = fillHtmlTemplate(
      recognizedHtmlBundle.annotatedHtml,
      recognizedHtmlBundle.fields,
      formData,
      { highlightEmpty: false }
    );
    return buildPrintableHtmlDocument(
      filled,
      `${template?.country || ""} — ${template?.name || "Permit"} (${
        formData.flightNo || ""
      })`,
      { stampUrl: effectiveStampUrl }
    );
  }, [
    recognizedHtmlBundle,
    formData,
    template?.country,
    template?.name,
    effectiveStampUrl,
  ]);

  // Auto-detect AcroForm fields if PDF is attached
  useEffect(() => {
    if (!pdfAttachment?.url) {
      setAcroFields([]);
      return;
    }
    let cancelled = false;
    extractPDFFormFields(pdfAttachment.url)
      .then((detected) => {
        if (!cancelled && detected.length > 0) {
          setAcroFields(detected);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pdfAttachment?.url]);

  // Unified list of fields relevant to this template
  const allTemplateFields = useMemo(() => {
    const map = new Map();

    const activeFields = htmlAttachment
      ? recognizedHtmlBundle.fields
      : template?.fields || [];

    // First: fields explicitly mapped or recognized on the template
    activeFields.forEach((f) => {
      if (f?.isStaticText || (f?.staticText !== undefined && String(f.staticText).trim() !== "")) {
        return; // Permanent static text stamps automatically
      }
      const effectiveKey = f?.systemKey || f?.key;
      if (!effectiveKey) return;
      if (f?.systemKey === "crewTableHtml" || f?.systemKey === "sectorsTableHtml") {
        return; // Tables are auto-rendered in HTML
      }
      const cat = SYSTEM_DATA_CATALOG.find((c) => c.key === effectiveKey);
      if (!map.has(effectiveKey)) {
        map.set(effectiveKey, {
          key: effectiveKey,
          label: localizeBiLabel(f.label || cat?.label || effectiveKey, langMode),
          initiallyAuto:
            f.auto !== false && Boolean(initialAutoData[effectiveKey]),
        });
      }
    });

    // Second: AcroForm fields detected inside the PDF
    acroFields.forEach((af) => {
      if (!map.has(af.key)) {
        map.set(af.key, {
          key: af.key,
          label: localizeBiLabel(af.label || af.acroName, langMode),
          initiallyAuto: Boolean(initialAutoData[af.key]),
        });
      }
    });

    // Third: Core aviation permit request fields (always available if not HTML-only custom, or if missing)
    if (!htmlAttachment || map.size === 0) {
      CORE_REQUEST_FIELDS.forEach((cf) => {
        if (!map.has(cf.key)) {
          map.set(cf.key, {
            key: cf.key,
            label: lbl(cf.ar, cf.en),
            initiallyAuto: Boolean(initialAutoData[cf.key]),
          });
        }
      });
    }

    return Array.from(map.values());
  }, [
    htmlAttachment,
    recognizedHtmlBundle.fields,
    template?.fields,
    acroFields,
    initialAutoData,
    langMode,
    lbl,
  ]);

  // Partition into Missing/Manual fields (needs user attention) vs Auto-filled fields
  const { missingOrManualFields, autoPopulatedFields } = useMemo(() => {
    const missing = [];
    const populated = [];

    allTemplateFields.forEach((f) => {
      if (
        [
          "permitNo",
          "issuedDate",
          "expiryDate",
          "issuedBy",
          "status",
          "notes",
          "rqstSpareAcft",
          "spareAircraft",
        ].includes(f.key)
      ) {
        return;
      }
      if (!f.initiallyAuto) {
        missing.push(f);
      } else {
        populated.push(f);
      }
    });

    return { missingOrManualFields: missing, autoPopulatedFields: populated };
  }, [allTemplateFields]);

  const uncompletedCount = useMemo(
    () =>
      missingOrManualFields.filter(
        (f) => !String(formData[f.key] ?? "").trim()
      ).length,
    [missingOrManualFields, formData]
  );

  const hasMappingOrAcro =
    (Array.isArray(template?.fields) &&
      template.fields.some((f) => f.x !== undefined || f.isAcro)) ||
    acroFields.length > 0;

  // Generate filled PDF preview
  const refreshPdfPreview = useCallback(async () => {
    if (!pdfAttachment?.url) return;
    setGeneratingPdf(true);
    setPdfError("");
    try {
      const bytes = await fillPermitPDF(
        pdfAttachment.url,
        template?.fields || [],
        formData,
        acroFields,
        { stampUrl: effectiveStampUrl }
      );
      setFilledPdfBytes(bytes);
      const blob = new Blob([bytes], { type: "application/pdf" });
      const nextUrl = URL.createObjectURL(blob);
      setFilledPdfUrl((prev) => {
        if (prev) setTimeout(() => URL.revokeObjectURL(prev), 1000);
        return nextUrl;
      });
    } catch (err) {
      console.error("Live PDF fill error:", err);
      setPdfError(err.message || lbl("تعذر توليد معاينة PDF", "Failed to generate PDF preview"));
    } finally {
      setGeneratingPdf(false);
    }
  }, [
    pdfAttachment?.url,
    template?.fields,
    formData,
    acroFields,
    effectiveStampUrl,
    lbl,
  ]);

  useEffect(() => {
    if (!pdfAttachment?.url) return;
    const timer = setTimeout(() => {
      refreshPdfPreview();
    }, 450);
    return () => clearTimeout(timer);
  }, [pdfAttachment?.url, refreshPdfPreview]);

  useEffect(() => {
    return () => {
      if (filledPdfUrl) URL.revokeObjectURL(filledPdfUrl);
    };
  }, [filledPdfUrl]);

  const updateField = (key, value) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleDownloadFilledPdf = async () => {
    try {
      setGeneratingPdf(true);
      const bytes =
        filledPdfBytes ||
        (await fillPermitPDF(
          pdfAttachment.url,
          template?.fields || [],
          formData,
          acroFields,
          { stampUrl: "" }
        ));
      const fileName = `Permit_${template?.country || "CAA"}_${
        formData.flightNo || "Flight"
      }_${formData.date || "request"}.pdf`;
      downloadPDF(bytes, fileName);
      showToast(
        lbl("تم تحميل نموذج التصريح المعبأ بنجاح", "Filled permit PDF downloaded successfully"),
        "success"
      );
    } catch (err) {
      showToast(lbl("فشل تحميل PDF: ", "PDF download failed: ") + err.message, "error");
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleOpenFullPdf = async () => {
    try {
      const bytes =
        filledPdfBytes ||
        (await fillPermitPDF(
          pdfAttachment.url,
          template?.fields || [],
          formData,
          acroFields,
          { stampUrl: "" }
        ));
      openPDF(
        bytes,
        `${template?.country || ""} — ${localizedTemplateName} (${
          formData.flightNo || ""
        })`
      );
    } catch (err) {
      showToast(lbl("فشل فتح PDF: ", "Failed to open PDF: ") + err.message, "error");
    }
  };

  const handlePrintHtmlAttachment = () => {
    const cleanDoc = getCleanFilledHtmlDoc();
    if (!cleanDoc) return;
    printHTMLContent(
      cleanDoc,
      `Permit_${template?.country || "CAA"}_${formData.flightNo || "Flight"}`
    );
  };

  const handleDownloadHtmlAttachment = () => {
    const cleanDoc = getCleanFilledHtmlDoc();
    if (!cleanDoc) return;
    const blob = new Blob([cleanDoc], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Permit_${template?.country || "CAA"}_${
      formData.flightNo || "Flight"
    }_${formData.date || "request"}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(
      lbl("تم تحميل نموذج HTML المعبأ بنجاح", "Filled HTML form downloaded successfully"),
      "success"
    );
  };

  const handleSendPermitEmail = async () => {
    const toList = recipientEmail
      .split(/[,\s;]+/)
      .map((s) => s.trim())
      .filter((s) => s.includes("@"));
    if (toList.length === 0) {
      return showToast(
        lbl("أدخل البريد الإلكتروني للجهة المستلمة أولاً", "Enter recipient email address first"),
        "warning"
      );
    }

    setSendingPermitEmail(true);
    try {
      const subject = `${template?.permitType || "FLIGHT"} PERMIT REQUEST — ${
        formData.flightNo || ""
      } (${formData.departure || ""} -> ${formData.arrival || ""}) — ${
        formData.date || ""
      }`;
      const htmlBody = htmlAttachment
        ? getCleanFilledHtmlDoc()
        : `<div style="font-family:Segoe UI,Tahoma,Arial,sans-serif;color:#0f172a;">
            <h3>${subject}</h3>
            <p>Dear ${template?.country || "Civil Aviation"} Authority,</p>
            <p>Please find our ${template?.permitType || "Flight"} Permit Request details below:</p>
            <table style="border-collapse:collapse;width:100%;max-width:640px;font-size:13px;">
              <tr><td style="border:1px solid #cbd5e1;padding:6px 10px;font-weight:bold;">Operator</td><td style="border:1px solid #cbd5e1;padding:6px 10px;">${formData.operatorName || ""} (${formData.operatorCode || ""})</td></tr>
              <tr><td style="border:1px solid #cbd5e1;padding:6px 10px;font-weight:bold;">Flight Call Sign</td><td style="border:1px solid #cbd5e1;padding:6px 10px;font-family:monospace;">${formData.flightNo || ""}</td></tr>
              <tr><td style="border:1px solid #cbd5e1;padding:6px 10px;font-weight:bold;">Date of Flight</td><td style="border:1px solid #cbd5e1;padding:6px 10px;font-family:monospace;">${formData.date || ""}</td></tr>
              <tr><td style="border:1px solid #cbd5e1;padding:6px 10px;font-weight:bold;">Aircraft Reg / Type</td><td style="border:1px solid #cbd5e1;padding:6px 10px;font-family:monospace;">${formData.aircraft || ""} (${formData.aircraftType || ""})</td></tr>
              <tr><td style="border:1px solid #cbd5e1;padding:6px 10px;font-weight:bold;">Route & Sectors</td><td style="border:1px solid #cbd5e1;padding:6px 10px;font-family:monospace;">${formData.route || ""}</td></tr>
              <tr><td style="border:1px solid #cbd5e1;padding:6px 10px;font-weight:bold;">Schedule (UTC)</td><td style="border:1px solid #cbd5e1;padding:6px 10px;font-family:monospace;">STD ${formData.std || ""} / STA ${formData.sta || ""}</td></tr>
              <tr><td style="border:1px solid #cbd5e1;padding:6px 10px;font-weight:bold;">Captain (PIC)</td><td style="border:1px solid #cbd5e1;padding:6px 10px;">${formData.picName || ""}</td></tr>
              <tr><td style="border:1px solid #cbd5e1;padding:6px 10px;font-weight:bold;">Purpose</td><td style="border:1px solid #cbd5e1;padding:6px 10px;">${formData.purpose || ""}</td></tr>
            </table>
          </div>`;

      const attachments = [];
      if (pdfAttachment?.url) {
        const bytes =
          filledPdfBytes ||
          (await fillPermitPDF(
            pdfAttachment.url,
            template?.fields || [],
            formData,
            acroFields,
            { stampUrl: effectiveStampUrl }
          ));
        let binary = "";
        const u8 = new Uint8Array(bytes);
        for (let i = 0; i < u8.length; i++) binary += String.fromCharCode(u8[i]);
        const b64 = btoa(binary);
        attachments.push({
          filename: `Permit_${template?.country || "CAA"}_${formData.flightNo || "Flight"}.pdf`,
          content: b64,
          contentBase64: b64,
          encoding: "base64",
          contentType: "application/pdf",
        });
      }

      await sendEmail({
        to: toList.join(", "),
        subject,
        body: `${subject}\nAircraft: ${formData.aircraft || ""}\nRoute: ${formData.route || ""}`,
        html: htmlBody,
        accountId: selectedAccountId || undefined,
        attachments,
      });

      showToast(
        lbl(
          `تم إرسال طلب التصريح إلى ${toList.join(", ")}`,
          `Permit request sent to ${toList.join(", ")}`
        ),
        "success"
      );
      setShowEmailPanel(false);
    } catch (err) {
      showToast(lbl("فشل إرسال البريد: ", "Email send failed: ") + err.message, "error");
    } finally {
      setSendingPermitEmail(false);
    }
  };

  const handleSaveMappedFields = async (mappedFields) => {
    const updatedTpl = { ...template, fields: mappedFields };
    setTemplate(updatedTpl);
    setShowMapper(false);
    if (onUpdateTemplate) {
      await onUpdateTemplate(updatedTpl);
    }
    showToast(
      lbl(
        `تم حفظ ربط ${mappedFields.length} حقل وتعبئة النموذج تلقائياً`,
        `Saved ${mappedFields.length} mapped fields and auto-filled the form`
      ),
      "success"
    );
  };

  const handleSavePermit = async () => {
    setSaving(true);
    try {
      await onSave({
        id: existingPermit?.id,
        templateId: template?.id || "",
        permitType: template?.permitType || "OVERFLIGHT",
        country: template?.country || "",
        permitNo: formData.permitNo || "PENDING",
        issuedDate: formData.issuedDate || "",
        expiryDate: formData.expiryDate || "",
        issuedBy: formData.issuedBy || "",
        status: formData.status || "PENDING",
        notes: formData.notes || "",
        customFields: { ...formData },
      });
      showToast(lbl("تم حفظ تصريح الرحلة بنجاح", "Flight permit saved successfully"), "success");
    } finally {
      setSaving(false);
    }
  };

  // Merge edited formData into synthetic flight/settings for fallback PermitHTMLPreview
  const enrichedFlightForHtml = useMemo(
    () => ({
      ...flight,
      flightNo: formData.flightNo || flight?.flightNo,
      acft: formData.aircraft || flight?.acft,
      acftType: formData.aircraftType,
      dep: formData.departure || flight?.dep,
      arr: formData.arrival || flight?.arr,
      route: formData.route || flight?.route,
      notes: formData.purpose || flight?.notes,
    }),
    [flight, formData]
  );

  const enrichedSettingsForHtml = useMemo(
    () => ({
      ...settings,
      stamp: effectiveStampUrl,
      companyName: formData.operatorName || settings?.companyName,
      companyNameAr: formData.operatorNameAr || settings?.companyNameAr,
      operatorCode: formData.operatorCode || settings?.operatorCode,
      aircraftType: formData.aircraftType || settings?.aircraftType,
      coaExpiry: formData.coaExpiry || settings?.coaExpiry,
      address: formData.address || settings?.address,
      phone: formData.phone || settings?.phone,
      fax: formData.fax || settings?.fax,
      email: formData.email || settings?.email,
      sita: formData.sita || settings?.sita,
      seatCapacity: formData.seatCapacity || settings?.seatCapacity,
    }),
    [settings, formData, effectiveStampUrl]
  );

  return (
    <>
      <div
        className="fixed inset-0 z-[85] flex items-center justify-center p-2 md:p-4"
        style={{ backgroundColor: "rgba(0,0,0,0.78)" }}
        onClick={onClose}
      >
        <div
          dir={langMode === "en" ? "ltr" : "rtl"}
          className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-7xl h-[94vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-700"
          onClick={(e) => e.stopPropagation()}
        >
          {/* ═══ HEADER ═══ */}
          <div
            className="flex flex-wrap justify-between items-center gap-2 px-4 py-3 border-b"
            style={{ borderColor: "var(--border-default)" }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white flex-shrink-0"
                style={{ background: "var(--brand-gradient)" }}
              >
                {htmlAttachment ? (
                  <Code2 className="w-5 h-5" />
                ) : (
                  <FileText className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2
                    className="text-base md:text-lg font-bold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {lbl(`نموذج تصريح ${template?.country || ""}`, `${template?.country || ""} Permit Form`)}
                  </h2>
                  <span className="text-xs font-mono font-semibold text-sky-600 dark:text-sky-400">
                    · {template?.permitType || "PERMIT"}
                  </span>
                  {htmlAttachment && (
                    <span className="text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                      · {lbl("HTML معبأ تلقائياً", "Auto-filled HTML")}
                    </span>
                  )}
                </div>
                <p
                  className="text-xs truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  {localizedTemplateName} · {lbl("الرحلة:", "Flight:")}{" "}
                  <b className="font-mono tabular-nums">
                    {formData.flightNo || "—"}
                  </b>{" "}
                  ({formData.departure || "—"} → {formData.arrival || "—"}) ·{" "}
                  {lbl("الطائرة:", "A/C:")}{" "}
                  <b className="font-mono">{formData.aircraft || "—"}</b>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {availableTemplates.length > 1 && (
                <Select
                  value={template?.id || ""}
                  onChange={(e) => {
                    const next = availableTemplates.find(
                      (t) => String(t.id) === String(e.target.value)
                    );
                    if (next) setTemplate(next);
                  }}
                  className="text-xs w-auto py-1.5"
                >
                  {availableTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {getLocalizedFormName(t, langMode)} ({t.permitType})
                    </option>
                  ))}
                </Select>
              )}

              {pdfAttachment && (
                <button
                  type="button"
                  onClick={() => setShowMapper(true)}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-purple-500/15 text-purple-600 dark:text-purple-400 hover:bg-purple-500/25 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  title={lbl("تحديد أو تعديل مواقع الحقول على ملف PDF", "Map or adjust fields on PDF")}
                >
                  <MousePointer2 className="w-3.5 h-3.5" />
                  {lbl("ضبط الحقول", "Map Fields")} ({(template?.fields || []).length})
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowEmailPanel((v) => !v)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-500/15 text-blue-600 dark:text-blue-400 hover:bg-blue-500/25 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Mail className="w-3.5 h-3.5" />
                {lbl("إرسال بالبريد", "Send Email")}
              </button>

              <button
                type="button"
                onClick={
                  htmlAttachment
                    ? handlePrintHtmlAttachment
                    : () => setShowHtmlModal(true)
                }
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                {htmlAttachment
                  ? lbl("طباعة نموذج HTML", "Print HTML Form")
                  : lbl("طباعة النموذج الرسمي", "Print Official Form")}
              </button>

              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* ═══ DIRECT EMAIL BAR (COLLAPSIBLE) ═══ */}
          {showEmailPanel && (
            <div
              className="px-4 py-3 border-b bg-slate-50 dark:bg-slate-900/70 flex flex-wrap items-end gap-3"
              style={{ borderColor: "var(--border-default)" }}
            >
              <div className="flex-1 min-w-[200px]">
                <label className="block text-[11px] font-bold mb-1 text-slate-600 dark:text-slate-300">
                  {lbl("الإرسال من حساب", "Sender Email")}
                </label>
                <Select
                  value={selectedAccountId}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                >
                  {emailAccounts.length === 0 ? (
                    <option value="">
                      {lbl("الافتراضي", "Default")} ({settings?.email || "System Relay"})
                    </option>
                  ) : (
                    emailAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name ? `${acc.name} — ` : ""}
                        {acc.email} ({acc.mode === "smtp" ? "SMTP" : "Relay"})
                      </option>
                    ))
                  )}
                </Select>
              </div>
              <div className="flex-1 min-w-[240px]">
                <label className="block text-[11px] font-bold mb-1 text-slate-600 dark:text-slate-300">
                  {lbl("إلى البريد المستلم", "Recipient Email (CAA / Agent)")}
                </label>
                <Input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="permits@caa.gov , ops@handler.aero"
                  className="font-mono"
                />
              </div>
              <button
                type="button"
                onClick={handleSendPermitEmail}
                disabled={sendingPermitEmail}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {sendingPermitEmail ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                {sendingPermitEmail
                  ? lbl("جاري الإرسال...", "Sending...")
                  : lbl("إرسال الطلب الآن", "Send Request Now")}
              </button>
            </div>
          )}

          {/* ═══ SPLIT BODY: LEFT = FORM INPUTS, RIGHT = LIVE FILLED FORM PREVIEW ═══ */}
          <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            {/* LEFT PANE: Missing/Manual Inputs + Auto-Filled Data */}
            <div
              className="lg:col-span-5 overflow-y-auto p-4 space-y-4 border-b lg:border-b-0 lg:border-e"
              style={{ borderColor: "var(--border-default)" }}
            >
              {/* 1. MISSING & MANUAL INFORMATION (TOP PRIORITY) */}
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/40 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3
                    className="text-sm font-bold flex items-center gap-2"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                    <span>{lbl("المعلومات الناقصة / الإدخال اليدوي", "Missing / Manual Inputs")}</span>
                  </h3>
                  <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
                    {uncompletedCount > 0
                      ? lbl(`${uncompletedCount} حقول تحتاج تعبئة`, `${uncompletedCount} fields needed`)
                      : lbl("مكتملة", "Complete")}
                  </span>
                </div>
                <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  {lbl(
                    `الحقول التالية لم تتوفر تلقائياً في بيانات الرحلة أو تتطلب إدخالاً يدوياً لإكمال نموذج ${template?.country || ""}:`,
                    `Fields below were not auto-populated or require manual entry for ${template?.country || ""} permit:`
                  )}
                </p>

                {missingOrManualFields.length === 0 ? (
                  <div className="p-3 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    {lbl(
                      "جميع حقول النموذج تم التعرف عليها وتعبئتها تلقائياً من النظام!",
                      "All form fields were automatically recognized and populated!"
                    )}
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-3">
                    {missingOrManualFields.map((f) => {
                      const val = formData[f.key] ?? "";
                      const isFilled = Boolean(String(val).trim());
                      return (
                        <Field
                          key={f.key}
                          label={`${isFilled ? "✓ " : "• "}${f.label}`}
                        >
                          <Input
                            value={val}
                            onChange={(e) => updateField(f.key, e.target.value)}
                            placeholder={lbl(`أدخل ${f.label}...`, `Enter ${f.label}...`)}
                            className={
                              !isFilled
                                ? "border-amber-400 dark:border-amber-600"
                                : "border-emerald-400 dark:border-emerald-600"
                            }
                          />
                        </Field>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 2. PERMIT TRACKING METADATA */}
              <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/30 space-y-3">
                <h3
                  className="text-sm font-bold flex items-center gap-2"
                  style={{ color: "var(--text-primary)" }}
                >
                  <FileText className="w-4 h-4 text-sky-500" />
                  {lbl("بيانات متابعة التصريح (اختياري عند تقديم الطلب)", "Permit Tracking Metadata (Optional)")}
                </h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  <Field label={lbl("رقم التصريح", "Permit No")}>
                    <Input
                      value={formData.permitNo || ""}
                      onChange={(e) => updateField("permitNo", e.target.value)}
                      placeholder={lbl("PENDING أو رقم التصريح", "PENDING or Permit Number")}
                      className="font-mono"
                    />
                  </Field>
                  <Field label={lbl("حالة التصريح", "Status")}>
                    <Select
                      value={formData.status || "PENDING"}
                      onChange={(e) => updateField("status", e.target.value)}
                    >
                      <option value="DRAFT">{lbl("مسودة طلب", "DRAFT")}</option>
                      <option value="PENDING">{lbl("قيد الطلب", "PENDING")}</option>
                      <option value="APPROVED">{lbl("معتمد", "FINAL / APPROVED")}</option>
                      <option value="ACTIVE">{lbl("ساري", "ACTIVE")}</option>
                    </Select>
                  </Field>
                  <Field label={lbl("تاريخ الطلب / الإصدار", "Request / Issue Date")}>
                    <Input
                      type="date"
                      value={formData.issuedDate || ""}
                      onChange={(e) => updateField("issuedDate", e.target.value)}
                    />
                  </Field>
                  <Field label={lbl("تاريخ الصلاحية / الانتهاء", "Validity / Expiry Date")}>
                    <Input
                      type="date"
                      value={formData.expiryDate || ""}
                      onChange={(e) => updateField("expiryDate", e.target.value)}
                    />
                  </Field>
                  <Field label={lbl("الجهة المصدرة", "CAA Authority")} span>
                    <Input
                      value={formData.issuedBy || ""}
                      onChange={(e) => updateField("issuedBy", e.target.value)}
                      placeholder={`${template?.country || ""} Civil Aviation Authority`}
                    />
                  </Field>
                </div>

                {/* Multi Spare Aircraft Selector + Manual Entry */}
                <div
                  className="pt-2.5 border-t space-y-2"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      className="text-[11px] font-bold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {lbl("الطائرات البديلة (متعددة أو يدوية)", "Spare Aircraft (Multi or Manual)")}
                    </label>
                    {selectedSpareAcfts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => applySelectedSpareAcfts([])}
                        className="text-[10.5px] font-bold text-rose-500 hover:underline cursor-pointer"
                      >
                        {lbl("مسح الكل (NONE)", "Clear All (NONE)")}
                      </button>
                    )}
                  </div>

                  {/* Active Spare Chips */}
                  <div
                    className="min-h-[32px] p-1.5 rounded-lg border flex flex-wrap items-center gap-1.5"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    {selectedSpareAcfts.length === 0 ? (
                      <span
                        className="text-[11px] font-mono"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {lbl("NONE — اختر من القائمة أو أضف تسجيلاً يدوياً", "NONE — Pick from list or add manually")}
                      </span>
                    ) : (
                      selectedSpareAcfts.map((reg) => (
                        <span
                          key={reg}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 font-mono font-bold text-xs"
                        >
                          <span>{reg}</span>
                          <button
                            type="button"
                            onClick={() => toggleSpareAcftSelection(reg)}
                            className="hover:text-rose-500 cursor-pointer"
                            title={lbl("إزالة", "Remove")}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))
                    )}
                  </div>

                  {/* Existing Fleet & Catalog Checkboxes */}
                  {spareAircraftCatalog.length > 0 && (
                    <div
                      className="max-h-28 overflow-y-auto rounded-lg border p-1.5 grid grid-cols-2 sm:grid-cols-3 gap-1"
                      style={{
                        backgroundColor: "var(--bg-card)",
                        borderColor: "var(--border-default)",
                      }}
                    >
                      {spareAircraftCatalog.map((ac) => {
                        const regUp = String(ac.reg || "").toUpperCase();
                        const isChecked = selectedSpareAcfts.includes(regUp);
                        return (
                          <label
                            key={regUp}
                            className={`flex items-center gap-1.5 px-2 py-1 rounded text-[11px] cursor-pointer transition border ${
                              isChecked
                                ? "bg-sky-500/12 border-sky-500/40 font-bold"
                                : "border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/60"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSpareAcftSelection(regUp)}
                              className="w-3.5 h-3.5 rounded accent-sky-600 cursor-pointer shrink-0"
                            />
                            <span className="font-mono truncate" style={{ color: "var(--text-primary)" }}>
                              {regUp}
                            </span>
                            {ac.type && (
                              <span className="text-[10px] font-mono truncate" style={{ color: "var(--text-muted)" }}>
                                ({ac.type})
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {/* Inline Manual Add */}
                  <div className="grid grid-cols-12 gap-1.5">
                    <Input
                      value={newSpareReg}
                      onChange={(e) => setNewSpareReg(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddManualSpareAcft();
                        }
                      }}
                      placeholder={lbl("إضافة يدوية (مثال: 5A-ONE, 5A-TWO)", "Manual add (e.g. 5A-ONE, 5A-TWO)")}
                      className="col-span-6 h-8 font-mono text-xs"
                    />
                    <Input
                      value={newSpareType}
                      onChange={(e) => setNewSpareType(e.target.value.toUpperCase())}
                      placeholder={lbl("الطراز (اختياري)", "Type (Optional)")}
                      className="col-span-3 h-8 font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddManualSpareAcft}
                      className="col-span-3 h-8 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{lbl("إضافة", "Add")}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 3. AUTO-FILLED DATA FROM FLIGHT + FLEET/CAMO + OPERATOR */}
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-3">
                <div className="flex items-center justify-between">
                  <h3
                    className="text-sm font-bold flex items-center gap-2"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Plane className="w-4 h-4 text-emerald-500" />
                    {lbl("البيانات المعبأة تلقائياً (قابلة للتعديل)", "Auto-Filled Data (Editable)")}
                  </h3>
                  <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                    {lbl(`${autoPopulatedFields.length} حقل تلقائي`, `${autoPopulatedFields.length} auto fields`)}
                  </span>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  {autoPopulatedFields.map((f) => (
                    <Field key={f.key} label={f.label}>
                      <Input
                        value={formData[f.key] ?? ""}
                        onChange={(e) => updateField(f.key, e.target.value)}
                      />
                    </Field>
                  ))}
                </div>
              </div>

              {/* 4. ADDITIONAL NOTES */}
              <Field label={lbl("ملاحظات إضافية", "Additional Remarks")}>
                <textarea
                  value={formData.notes || ""}
                  onChange={(e) => updateField("notes", e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                  style={{
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                    backgroundColor: "var(--bg-app)",
                  }}
                  placeholder={lbl("أي ملاحظات إضافية ترفق مع طلب التصريح...", "Any additional remarks to include with the permit request...")}
                />
              </Field>
            </div>

            {/* RIGHT PANE: LIVE COUNTRY FORM PREVIEW (HTML OR PDF OR OFFICIAL) */}
            <div
              className="lg:col-span-7 flex flex-col overflow-hidden"
              style={{ backgroundColor: "var(--bg-app)" }}
            >
              {/* Preview Toolbar */}
              <div
                className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Sparkles
                    className="w-4 h-4"
                    style={{ color: "var(--brand-primary)" }}
                  />
                  <span style={{ color: "var(--text-primary)" }}>
                    {htmlAttachment
                      ? lbl(
                          `معاينة حية لنموذج HTML المرفق (${htmlAttachment.name}) — ${recognizedHtmlBundle.fields.length} حقل متعرف عليه`,
                          `Live HTML Preview (${htmlAttachment.name}) — ${recognizedHtmlBundle.fields.length} fields detected`
                        )
                      : pdfAttachment
                      ? lbl(`معاينة النموذج المرفق (${pdfAttachment.name})`, `PDF Preview (${pdfAttachment.name})`)
                      : imageAttachment
                      ? lbl(`صورة النموذج المرفق (${imageAttachment.name})`, `Image Preview (${imageAttachment.name})`)
                      : lbl(`معاينة النموذج الرسمي لـ ${template?.country || ""}`, `Official Form Preview (${template?.country || ""})`)}
                  </span>
                </div>

                {htmlAttachment && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        openPreviewModal({
                          title: `${template?.country || ""} — ${localizedTemplateName}`,
                          html: getCleanFilledHtmlDoc(),
                          fileName: htmlAttachment.name,
                        })
                      }
                      className="px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/25 flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {lbl("تكبير", "Zoom")}
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintHtmlAttachment}
                      className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      {lbl("طباعة / PDF", "Print / PDF")}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadHtmlAttachment}
                      className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 dark:bg-slate-700 hover:opacity-90 text-white flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {lbl("تحميل HTML", "Download HTML")}
                    </button>
                  </div>
                )}

                {pdfAttachment && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={refreshPdfPreview}
                      disabled={generatingPdf}
                      className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-200 dark:bg-slate-700 hover:opacity-90 flex items-center gap-1 disabled:opacity-50 whitespace-nowrap shrink-0"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          generatingPdf ? "animate-spin" : ""
                        }`}
                      />
                      {lbl("تحديث التعبئة", "Refresh Fill")}
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenFullPdf}
                      disabled={generatingPdf}
                      className="px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/25 disabled:opacity-50 flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {lbl("تكبير", "Zoom")}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadFilledPdf}
                      disabled={generatingPdf}
                      className="px-3 py-1 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-1 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {generatingPdf ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      {lbl("تحميل PDF المعبأ", "Download Filled PDF")}
                    </button>
                  </div>
                )}
              </div>

              {/* Notice if PDF uploaded without coordinates or AcroForm yet */}
              {pdfAttachment && !hasMappingOrAcro && (
                <div className="mx-4 mt-3 p-3 rounded-xl bg-purple-500/15 border border-purple-500/40 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs" style={{ color: "var(--text-primary)" }}>
                    {lbl(
                      "خطوة سريعة لمرة واحدة: هذا الملف ثابت (غير تفاعلي) ولم تُحدد مواضع الكتابة عليه بعد. اضغط الزر لتحديد أماكن الحقول على النموذج ليتم تعبئته تلقائياً دائماً.",
                      "Quick one-time setup: This PDF has no mapped coordinates yet. Click to map fields so it auto-fills automatically."
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMapper(true)}
                    className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <MousePointer2 className="w-3.5 h-3.5" />
                    {lbl("تحديد مواضع الحقول على PDF", "Map Fields on PDF")}
                  </button>
                </div>
              )}

              {/* Main Preview Surface */}
              <div className="flex-1 overflow-auto p-3">
                {htmlAttachment ? (
                  loadingHtml ? (
                    <div className="h-full min-h-[380px] flex flex-col items-center justify-center gap-2">
                      <Loader2
                        className="w-8 h-8 animate-spin"
                        style={{ color: "var(--brand-primary)" }}
                      />
                      <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                        {lbl("جاري قراءة نموذج HTML وتعبئة بيانات الرحلة...", "Reading HTML form and filling flight data...")}
                      </span>
                    </div>
                  ) : filledHtmlPreviewDoc ? (
                    <iframe
                      title="Filled Country HTML Permit"
                      srcDoc={filledHtmlPreviewDoc}
                      className="w-full h-full min-h-[520px] rounded-xl border bg-white shadow-sm"
                      style={{ borderColor: "var(--border-default)" }}
                    />
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-slate-400">
                      {lbl("محتوى نموذج HTML فارغ", "HTML form content is empty")}
                    </div>
                  )
                ) : pdfAttachment ? (
                  pdfError ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-6 rounded-xl border border-dashed border-rose-400 bg-rose-500/5">
                      <AlertTriangle className="w-10 h-10 text-rose-500 mb-2" />
                      <div className="text-sm font-bold text-rose-500 mb-1">
                        {lbl("تعذر تحميل معاينة ملف PDF المرفق", "Failed to load attached PDF preview")}
                      </div>
                      <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>
                        {pdfError}
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowHtmlModal(true)}
                        className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700"
                      >
                        {lbl("فتح النموذج الرسمي البديل الجاهز للطباعة", "Open Printable Official Fallback Form")}
                      </button>
                    </div>
                  ) : filledPdfUrl || filledPdfBytes ? (
                    <PdfCanvasViewer
                      pdfData={filledPdfUrl || filledPdfBytes}
                      title={`Permit PDF — ${template?.country || ""}`}
                      fileName={`Permit_${template?.country || "Country"}.pdf`}
                      maxHeight="100%"
                      className="w-full h-full min-h-[480px]"
                    />
                  ) : (
                    <div className="h-full min-h-[380px] flex flex-col items-center justify-center gap-2">
                      <Loader2
                        className="w-8 h-8 animate-spin"
                        style={{ color: "var(--brand-primary)" }}
                      />
                      <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                        {lbl(`جاري تعبئة نموذج ${template?.country || ""} ببيانات الرحلة...`, `Populating ${template?.country || ""} form with flight data...`)}
                      </span>
                    </div>
                  )
                ) : imageAttachment && toDisplayImageUrl(imageAttachment.url) ? (
                  <div className="space-y-3">
                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border shadow-sm">
                      <img
                        src={toDisplayImageUrl(imageAttachment.url)}
                        alt={imageAttachment.name}
                        referrerPolicy="no-referrer"
                        className="max-w-full h-auto mx-auto rounded"
                      />
                    </div>
                  </div>
                ) : (
                  /* Live Inline Official Request Summary Sheet when no file was uploaded */
                  <div className="bg-white text-black rounded-xl shadow-md p-6 max-w-2xl mx-auto text-xs space-y-4">
                    <div className="text-center border-b-2 border-black pb-3">
                      <div className="text-base font-bold">
                        {formData.operatorName || "FLIGHT OPERATIONS"}
                      </div>
                      {formData.operatorNameAr && (
                        <div className="text-sm font-bold text-slate-700">
                          {formData.operatorNameAr}
                        </div>
                      )}
                      <div className="mt-2 text-sm font-black uppercase tracking-wider bg-slate-100 py-1.5 border border-black">
                        {template?.permitType || "FLIGHT"} PERMIT APPLICATION —{" "}
                        {template?.country}
                      </div>
                    </div>

                    <table className="w-full border-collapse">
                      <tbody>
                        {[
                          [
                            lbl("المشغل", "Operator"),
                            `${formData.operatorName} (${formData.operatorCode})`,
                          ],
                          [lbl("تاريخ الرحلة", "Date of Flight"), formData.date || "—"],
                          [
                            lbl("رقم الرحلة", "Flight Call Sign"),
                            formData.flightNo || "—",
                          ],
                          [
                            lbl("الطائرة والطراز", "Aircraft Reg & Type"),
                            `${formData.aircraft || "—"} (${
                              formData.aircraftType || "—"
                            })`,
                          ],
                          [lbl("خط السير", "Route & Sectors"), formData.route || "—"],
                          [
                            lbl("التوقيت (UTC)", "Schedule (UTC)"),
                            `STD: ${formData.std || "—"}  |  STA: ${
                              formData.sta || "—"
                            }`,
                          ],
                          [lbl("الغرض من الرحلة", "Purpose of Flight"), formData.purpose || "—"],
                          [
                            lbl("قائد الطائرة", "Captain (PIC)"),
                            `${formData.picName || "—"} ${
                              formData.picLicense
                                ? `(Lic: ${formData.picLicense})`
                                : ""
                            }`,
                          ],
                          [
                            lbl("الركاب / الطاقم", "PAX / Crew"),
                            `PAX: ${formData.pax || "0"}  |  ${lbl("طاقم", "Crew")}: ${
                              formData.crewCount || "0"
                            }`,
                          ],
                          [
                            lbl("انتهاء الصلاحية / التأمين", "C of A / Insurance Expiry"),
                            `COA: ${formData.coaExpiry || "—"}  |  Ins: ${
                              formData.insuranceExpiry || "—"
                            }`,
                          ],
                          [
                            lbl("الدخول / الخروج الجوي", "FIR Entry / Exit"),
                            `Entry: ${formData.entryPoint || "—"}  |  Exit: ${
                              formData.exitPoint || "—"
                            }`,
                          ],
                          [
                            lbl("وكيل المناولة", "Handling Agent"),
                            formData.handlingAgent || "—",
                          ],
                        ].map(([rowLabel, val], i) => (
                          <tr key={i}>
                            <td className="border border-slate-400 bg-slate-100 px-2.5 py-1.5 font-bold w-2/5">
                              {rowLabel}
                            </td>
                            <td className="border border-slate-400 px-2.5 py-1.5 font-mono">
                              {val}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className="pt-2 flex items-end justify-end">
                      <button
                        type="button"
                        onClick={() => setShowHtmlModal(true)}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5"
                      >
                        <Printer className="w-4 h-4" /> {lbl("فتح للطباعة الرسمية الكاملة", "Open Full Official Print")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ═══ FOOTER ═══ */}
          <div
            className="px-4 py-3 border-t flex flex-wrap justify-between items-center gap-2"
            style={{ borderColor: "var(--border-default)" }}
          >
            <div className="text-xs" style={{ color: "var(--text-muted)" }}>
              {uncompletedCount > 0
                ? lbl(
                    `يتبقى ${uncompletedCount} حقل يدوي يمكنك تعبئته أعلاه قبل التحميل أو الطباعة`,
                    `${uncompletedCount} manual field(s) remaining above before download or print`
                  )
                : lbl(
                    "جميع الحقول مكتملة وجاهزة للطباعة أو الإرسال أو الحفظ",
                    "All fields complete and ready to print, email, or save"
                  )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-sm font-bold border whitespace-nowrap shrink-0"
                style={{
                  borderColor: "var(--border-default)",
                  color: "var(--text-muted)",
                }}
              >
                {lbl("إغلاق", "Close")}
              </button>
              {htmlAttachment && (
                <button
                  type="button"
                  onClick={handleDownloadHtmlAttachment}
                  className="px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" />
                  {lbl("تحميل HTML المعبأ", "Download Filled HTML")}
                </button>
              )}
              {pdfAttachment && (
                <button
                  type="button"
                  onClick={handleDownloadFilledPdf}
                  disabled={generatingPdf}
                  className="px-4 py-2 rounded-lg text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-2 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" />
                  {lbl("تحميل PDF المعبأ", "Download Filled PDF")}
                </button>
              )}
              <button
                type="button"
                onClick={handleSavePermit}
                disabled={saving}
                className="px-5 py-2 rounded-lg text-sm font-bold text-white flex items-center gap-2 disabled:opacity-50 whitespace-nowrap shrink-0"
                style={{ background: "var(--brand-gradient)" }}
              >
                <Save className="w-4 h-4" />
                {saving ? lbl("جاري الحفظ...", "Saving...") : lbl("حفظ تصريح الرحلة", "Save Flight Permit")}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Inline Field Mapper */}
      {showMapper && pdfAttachment && (
        <PDFFieldMapper
          pdfUrl={pdfAttachment.url}
          initialFields={Array.isArray(template?.fields) ? template.fields : []}
          onSave={handleSaveMappedFields}
          onClose={() => setShowMapper(false)}
        />
      )}

      {/* Official HTML Printable Preview */}
      {showHtmlModal && (
        <PermitHTMLPreview
          template={template}
          flight={enrichedFlightForHtml}
          crew={crew}
          settings={enrichedSettingsForHtml}
          permit={formData}
          user={user}
          onClose={() => setShowHtmlModal(false)}
        />
      )}
    </>
  );
}

export default PermitGenerateModal;
