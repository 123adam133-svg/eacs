/* ═══════════════════════════════════════════════════════════
 * OPERATIONAL FORM FILL MODAL — معاينة وطباعة النماذج التشغيلية المربوطة بالرحلة
 * Opened from FlightContextMenu (ScheduleBoard) or FormsModule:
 * - Auto-fills linked system fields from Flight, Legs, JL, Aircraft/CAMO, Crew & Settings
 * - Displays ONLY:
 *   1) Live & Full Preview (المعاينة)
 *   2) Print action (الطباعة)
 *   3) Input fields ONLY for empty/unfilled slots based on the stored form template
 * - If all stored fields are populated (or there are no empty fields to fill),
 *   hides the input sidebar completely and shows ONLY Preview & Print.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import {
  X,
  FileText,
  Printer,
  Eye,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  PenLine,
  Plane,
  Plus,
  ChevronDown,
  Check,
  Download,
  ShieldCheck,
  Globe,
} from "lucide-react";
import { Field } from "./ui/Field";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";
import { PdfCanvasViewer } from "./ui/PdfCanvasViewer";
import {
  SYSTEM_DATA_CATALOG,
  buildSystemAutoData,
  recognizeHtmlTemplateFields,
  fillHtmlTemplate,
  buildPrintableHtmlDocument,
} from "../utils/htmlTemplateEngine";
import {
  fillPermitPDF,
  downloadPDF,
  openPDF,
  extractPDFFormFields,
} from "../utils/pdfFiller";
import {
  getSpareAircraftCatalog,
  addCustomSpareAircraft,
  extractFlightRouteCountries,
  parseTemplateCountries,
  CREW_ALLOWANCE_RECEIPT_FORM_ID,
  getLocalizedFormName,
} from "../utils/operationalFormsService";
import { getAvailableCountries } from "../config/airportCountries";
import { toPreviewFileUrl } from "../api";
import { FlightCrewAllowanceModal } from "./FlightCrewAllowanceModal";
import { showToast, printHTMLContent, openPreviewModal } from "../utils/dialog";
import { useBiText, useLangMode } from "../contexts";
import { localizeBiLabel } from "../utils/langMode";

const CATALOG_MAP = new Map(SYSTEM_DATA_CATALOG.map((c) => [c.key, c]));
const NON_TEXT_SYSTEM_KEYS = new Set([
  "crewTableHtml",
  "sectorsTableHtml",
  "logoUrl",
]);

function printPdfBytesIframeSafe(pdfBytes, fallbackTitle) {
  if (typeof document === "undefined") return;
  const blob = new Blob([pdfBytes], { type: "application/pdf" });
  const blobUrl = URL.createObjectURL(blob);
  const iframe = document.createElement("iframe");
  iframe.style.cssText =
    "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none;";
  iframe.src = blobUrl;

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      URL.revokeObjectURL(blobUrl);
    }, 15000);
  };

  iframe.onload = () => {
    setTimeout(() => {
      try {
        if (iframe.contentWindow) {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
          cleanup();
        } else {
          cleanup();
          openPDF(pdfBytes, fallbackTitle);
        }
      } catch {
        cleanup();
        openPDF(pdfBytes, fallbackTitle);
      }
    }, 350);
  };

  document.body.appendChild(iframe);
}

export function OperationalFormFillModal({
  form,
  flight: initialFlight,
  selectedFlights: initialSelectedFlights = [],
  initialTargetCountry = "",
  flights = [],
  fleet = [],
  camoList = [],
  crew = [],
  settings = {},
  user = null,
  onClose,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();

  const [selectedFlightIds, setSelectedFlightIds] = useState(() => {
    if (Array.isArray(initialSelectedFlights) && initialSelectedFlights.length > 0) {
      return initialSelectedFlights.map((f) => f.id);
    }
    return initialFlight?.id ? [initialFlight.id] : [];
  });

  const [flightPickerOpen, setFlightPickerOpen] = useState(false);

  const selectedFlights = useMemo(() => {
    if (!selectedFlightIds || selectedFlightIds.length === 0) {
      const liveInit = initialFlight?.id
        ? (flights || []).find((f) => String(f.id) === String(initialFlight.id))
        : null;
      return liveInit ? [liveInit] : initialFlight ? [initialFlight] : [];
    }
    const resolved = selectedFlightIds
      .map(
        (id) =>
          (flights || []).find((f) => String(f.id) === String(id)) ||
          (initialFlight && String(initialFlight.id) === String(id) ? initialFlight : null)
      )
      .filter(Boolean);
    return resolved.length > 0
      ? resolved
      : initialFlight
      ? [initialFlight]
      : [];
  }, [selectedFlightIds, flights, initialFlight]);

  const activeFlight = selectedFlights[0] || initialFlight || null;
  const pdfIframeRef = useRef(null);

  if (form?.id === CREW_ALLOWANCE_RECEIPT_FORM_ID || form?.isBuiltInCrewAllowance) {
    return (
      <FlightCrewAllowanceModal
        flight={activeFlight}
        flights={flights}
        fleet={fleet}
        crew={crew}
        settings={settings}
        user={user}
        onClose={onClose}
      />
    );
  }

  const isPermitMode = useMemo(
    () =>
      form?.docType === "permit" ||
      Boolean(form?.isBuiltInPermitRqst) ||
      Boolean(initialTargetCountry),
    [form, initialTargetCountry]
  );

  const routeCountries = useMemo(
    () => extractFlightRouteCountries(activeFlight, selectedFlights),
    [activeFlight, selectedFlights]
  );

  const formLinkedCountries = useMemo(() => parseTemplateCountries(form), [form]);

  const availablePermitCountries = useMemo(() => {
    const merged = [
      ...formLinkedCountries,
      ...routeCountries.destinationCountries,
      ...routeCountries.allCountries,
      ...getAvailableCountries(),
    ];
    const seen = new Set();
    return merged.filter((c) => {
      const clean = String(c || "").trim();
      if (!clean) return false;
      const key = clean.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [formLinkedCountries, routeCountries]);

  const parseSpareAcftList = (raw) => {
    const str = String(raw || "").trim();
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
  };

  const [permitTypeOverride, setPermitTypeOverride] = useState(() =>
    form?.permitOperationType === "OVERFLIGHT" ? "OVERFLIGHT" : "LANDING"
  );
  const [targetStateOverride, setTargetStateOverride] = useState(
    () =>
      initialTargetCountry ||
      routeCountries.destinationCountries[0] ||
      formLinkedCountries[0] ||
      ""
  );
  const [selectedSpareAcfts, setSelectedSpareAcfts] = useState(() =>
    parseSpareAcftList(activeFlight?.spareAcft)
  );
  const [spareCatalogTick, setSpareCatalogTick] = useState(0);
  const [newSpareReg, setNewSpareReg] = useState("");
  const [newSpareType, setNewSpareType] = useState("");

  useEffect(() => {
    const onSpareUpdated = () => setSpareCatalogTick((v) => v + 1);
    window.addEventListener("aeroops:spare-acft-updated", onSpareUpdated);
    return () => window.removeEventListener("aeroops:spare-acft-updated", onSpareUpdated);
  }, []);

  const spareAircraftCatalog = useMemo(
    () => getSpareAircraftCatalog(fleet, settings),
    [fleet, settings, spareCatalogTick]
  );

  useEffect(() => {
    setPermitTypeOverride(
      form?.permitOperationType === "OVERFLIGHT" ? "OVERFLIGHT" : "LANDING"
    );
    setTargetStateOverride(
      initialTargetCountry ||
        routeCountries.destinationCountries[0] ||
        formLinkedCountries[0] ||
        ""
    );
    setSelectedSpareAcfts(parseSpareAcftList(activeFlight?.spareAcft));
    setNewSpareReg("");
    setNewSpareType("");
  }, [form?.id, initialTargetCountry, activeFlight?.id]);

  const toggleSpareAcftSelection = (reg) => {
    const norm = String(reg || "").trim().toUpperCase();
    if (!norm || norm === "NONE") return;
    setSelectedSpareAcfts((prev) =>
      prev.includes(norm) ? prev.filter((item) => item !== norm) : [...prev, norm]
    );
  };

  const handleSaveInlineSpareAcft = () => {
    const regs = newSpareReg
      .split(/[,/;\n]+/)
      .map((r) => r.trim().toUpperCase())
      .filter((r) => r && r !== "NONE");
    if (regs.length === 0) {
      showToast(
        lbl("يرجى إدخال تسجيل الطائرة البديلة", "Please enter spare aircraft registration"),
        "warning"
      );
      return;
    }
    const typeClean = newSpareType.trim().toUpperCase();
    regs.forEach((reg) => addCustomSpareAircraft(reg, typeClean));
    setSelectedSpareAcfts((prev) => {
      const next = [...prev];
      regs.forEach((r) => {
        if (!next.includes(r)) next.push(r);
      });
      return next;
    });
    setNewSpareReg("");
    setNewSpareType("");
    setSpareCatalogTick((v) => v + 1);
    showToast(
      lbl(`تم إضافة: ${regs.join(" / ")}`, `Added: ${regs.join(" / ")}`),
      "success"
    );
  };

  const toggleFlightSelection = (flightToToggle) => {
    if (!flightToToggle?.id) return;
    setSelectedFlightIds((prev) => {
      if (prev.includes(flightToToggle.id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((id) => id !== flightToToggle.id);
      }
      return [...prev, flightToToggle.id];
    });
  };

  const systemAutoData = useMemo(() => {
    const base = buildSystemAutoData({
      flight: activeFlight,
      selectedFlights,
      fleet,
      camoList,
      crew,
      settings,
      user,
    });
    return base;
  }, [activeFlight, selectedFlights, fleet, camoList, crew, settings, user]);

  const [manualInputs, setManualInputs] = useState({});

  useEffect(() => {
    setManualInputs({});
  }, [form?.id, activeFlight?.id, selectedFlightIds.join(",")]);

  const isPdfForm = useMemo(() => {
    if (form?.format === "pdf") return true;
    return (form?.attachments || []).some(
      (a) =>
        a.type === "application/pdf" ||
        String(a.name || "").toLowerCase().endsWith(".pdf")
    );
  }, [form]);

  const pdfAttachment = useMemo(
    () =>
      (form?.attachments || []).find(
        (a) =>
          a.type === "application/pdf" ||
          String(a.name || "").toLowerCase().endsWith(".pdf")
      ),
    [form]
  );

  const [remoteHtmlRaw, setRemoteHtmlRaw] = useState("");

  useEffect(() => {
    if (isPdfForm || form?.htmlContent) {
      setRemoteHtmlRaw("");
      return;
    }
    const htmlAtt = (form?.attachments || []).find(
      (a) =>
        a.isHtml ||
        a.type === "text/html" ||
        a.mime === "text/html" ||
        /\.html?$/i.test(String(a.name || ""))
    );
    if (
      !htmlAtt ||
      htmlAtt.htmlContent ||
      !htmlAtt.url ||
      String(htmlAtt.url).startsWith("data:") ||
      htmlAtt.url === "[Data URL - Local Only]"
    ) {
      setRemoteHtmlRaw("");
      return;
    }
    let cancelled = false;
    fetch(toPreviewFileUrl(htmlAtt.url, htmlAtt.name))
      .then((r) => (r.ok ? r.text() : ""))
      .then((txt) => {
        if (!cancelled && txt) setRemoteHtmlRaw(txt);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [form, isPdfForm]);

  const htmlSource = useMemo(() => {
    if (form?.htmlContent) return form.htmlContent;
    const htmlAtt = (form?.attachments || []).find(
      (a) =>
        a.isHtml ||
        a.type === "text/html" ||
        a.mime === "text/html" ||
        /\.html?$/i.test(String(a.name || ""))
    );
    if (htmlAtt?.htmlContent) return htmlAtt.htmlContent;
    if (htmlAtt?.url && htmlAtt.url.startsWith("data:text/html")) {
      try {
        const commaIdx = htmlAtt.url.indexOf(",");
        if (commaIdx >= 0) {
          const raw = htmlAtt.url.slice(commaIdx + 1);
          return decodeURIComponent(raw);
        }
      } catch {}
    }
    if (remoteHtmlRaw) return remoteHtmlRaw;
    return "";
  }, [form, remoteHtmlRaw]);

  // Resolve HTML template & strictly adhere to stored form.fields when defined
  const htmlBundle = useMemo(() => {
    if (isPdfForm || !htmlSource) return { annotatedHtml: "", fields: [] };
    const { annotatedHtml, fields: autoFields } =
      recognizeHtmlTemplateFields(htmlSource);

    if (Array.isArray(form?.fields)) {
      const resolvedSaved = form.fields.map((sf) => {
        const matchedAuto = autoFields.find(
          (af) =>
            (sf.token && af.token === sf.token) ||
            (sf.slotId && af.slotId === sf.slotId) ||
            af.key === sf.key ||
            (sf.rawLabel && af.rawLabel === sf.rawLabel)
        );
        return matchedAuto
          ? {
              ...matchedAuto,
              ...sf,
              slotId: sf.slotId || matchedAuto.slotId,
              token: sf.token || matchedAuto.token,
            }
          : sf;
      });
      return { annotatedHtml, fields: resolvedSaved };
    }

    return { annotatedHtml, fields: autoFields };
  }, [isPdfForm, htmlSource, form?.fields]);

  // PDF AcroForm & live preview state
  const [acroFields, setAcroFields] = useState([]);
  const [filledPdfUrl, setFilledPdfUrl] = useState("");
  const [filledPdfBytes, setFilledPdfBytes] = useState(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [pdfPreviewError, setPdfPreviewError] = useState("");

  useEffect(() => {
    if (!isPdfForm || !pdfAttachment?.url) return;
    let cancelled = false;
    extractPDFFormFields(pdfAttachment.url)
      .then((detected) => {
        if (!cancelled) setAcroFields(detected);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isPdfForm, pdfAttachment?.url]);

  const storedPdfFields = useMemo(() => {
    if (!isPdfForm) return [];
    if (Array.isArray(form?.fields)) return form.fields;
    return acroFields;
  }, [isPdfForm, form?.fields, acroFields]);

  const coordinatePdfFields = useMemo(
    () =>
      storedPdfFields.filter(
        (f) => f && f.x !== undefined && f.y !== undefined && !f.isAcro
      ),
    [storedPdfFields]
  );

  const effectiveAcroMappings = useMemo(() => {
    if (!isPdfForm) return [];
    if (Array.isArray(form?.fields) && form.fields.length > 0) {
      const fromSaved = form.fields
        .filter((f) => f?.acroName)
        .map((f) => ({
          acroName: f.acroName,
          key: f.systemKey || f.key,
        }));
      if (fromSaved.length > 0) return fromSaved;
    }
    return acroFields;
  }, [isPdfForm, form?.fields, acroFields]);

  const activeTemplateFields = isPdfForm ? storedPdfFields : htmlBundle.fields;

  // Compute ONLY empty/unfilled fields that require user entry according to stored form
  const { emptyFieldsToFill, manualOnlyKeys } = useMemo(() => {
    const seen = new Map();
    const manualKeys = new Set();

    (activeTemplateFields || []).forEach((f) => {
      if (!f) return;
      if (f.isStaticText || (f.staticText !== undefined && String(f.staticText).trim() !== "")) {
        return;
      }
      const rawSysKey = f.systemKey || "";
      const rawKey = f.key || "";
      const candidateKey = rawSysKey || rawKey;
      if (!candidateKey || NON_TEXT_SYSTEM_KEYS.has(candidateKey)) return;

      const catBySys = rawSysKey ? CATALOG_MAP.get(rawSysKey) : null;
      const catByKey = !catBySys && rawKey ? CATALOG_MAP.get(rawKey) : null;
      const catalogItem = catBySys || catByKey || null;

      const resolvedCatalogKey =
        catalogItem?.key ||
        (rawSysKey && Object.prototype.hasOwnProperty.call(systemAutoData, rawSysKey)
          ? rawSysKey
          : Object.prototype.hasOwnProperty.call(systemAutoData, rawKey)
          ? rawKey
          : "");
      const sysVal = resolvedCatalogKey ? systemAutoData[resolvedCatalogKey] : "";
      const hasNonEmptySysVal =
        sysVal !== undefined &&
        sysVal !== null &&
        String(sysVal).trim() !== "" &&
        String(sysVal).trim() !== "—";

      const isManualDesignated =
        f.auto === false ||
        catalogItem?.auto === false ||
        !resolvedCatalogKey;

      const isExplicitlyUnlinked =
        !hasNonEmptySysVal &&
        f.auto === false &&
        (!rawSysKey || (!catBySys && !resolvedCatalogKey));

      if (isExplicitlyUnlinked) {
        if (rawKey) manualKeys.add(rawKey);
        if (rawSysKey && !catBySys) manualKeys.add(rawSysKey);
      }

      // Show ONLY user-designated manual fields (or empty editable fields without JL data)
      if (!isManualDesignated || f.hideWhenEmpty || hasNonEmptySysVal) return;

      const targetKey = resolvedCatalogKey || rawSysKey || rawKey;
      if (
        isPermitMode &&
        (targetKey === "rqstPermitType" ||
          targetKey === "rqstTargetState" ||
          targetKey === "rqstSpareAcft")
      ) {
        return;
      }

      if (!seen.has(targetKey)) {
        const cleanLabel = String(
          f.label || f.rawLabel || catalogItem?.label || targetKey
        )
          .replace(/\(موقع\s*\d+\)/g, "")
          .trim();

        seen.set(targetKey, {
          key: targetKey,
          rawKey,
          rawLabel: f.rawLabel || "",
          label: localizeBiLabel(cleanLabel || targetKey, langMode),
        });
      }
    });

    return {
      emptyFieldsToFill: Array.from(seen.values()),
      manualOnlyKeys: manualKeys,
    };
  }, [activeTemplateFields, systemAutoData, isPermitMode, langMode]);

  const formData = useMemo(() => {
    const merged = { ...systemAutoData };
    manualOnlyKeys.forEach((k) => {
      const v = merged[k];
      if (v === undefined || v === null || String(v).trim() === "") {
        merged[k] = "";
      }
    });
    if (isPermitMode) {
      const spareValue =
        selectedSpareAcfts.length > 0 ? selectedSpareAcfts.join(" / ") : "NONE";
      merged.rqstPermitType = permitTypeOverride;
      merged.permitType = permitTypeOverride;
      merged.rqstTargetState = String(targetStateOverride || "").toUpperCase();
      merged.targetCountry = targetStateOverride;
      merged.rqstSpareAcft = spareValue;
      merged.spareAircraft = spareValue;
    }
    Object.entries(manualInputs).forEach(([k, v]) => {
      merged[k] = v;
    });
    (activeTemplateFields || []).forEach((f) => {
      if (f && (f.isStaticText || (f.staticText !== undefined && String(f.staticText) !== "")) && f.key) {
        merged[f.key] = String(f.staticText ?? "");
      }
    });
    return merged;
  }, [
    systemAutoData,
    manualOnlyKeys,
    manualInputs,
    isPermitMode,
    permitTypeOverride,
    targetStateOverride,
    selectedSpareAcfts,
  ]);

  const handleManualFieldChange = (item, value) => {
    setManualInputs((prev) => {
      const next = { ...prev, [item.key]: value };
      if (item.rawKey && item.rawKey !== item.key) {
        next[item.rawKey] = value;
      }
      if (
        item.rawLabel &&
        item.rawLabel !== item.key &&
        !CATALOG_MAP.has(item.rawLabel)
      ) {
        next[item.rawLabel] = value;
      }
      return next;
    });
  };

  const refreshPdfPreview = useCallback(async () => {
    if (!isPdfForm || !pdfAttachment?.url) return;
    setGeneratingPdf(true);
    setPdfPreviewError("");
    try {
      const bytes = await fillPermitPDF(
        pdfAttachment.url,
        coordinatePdfFields,
        formData,
        effectiveAcroMappings,
        { stampUrl: "" }
      );
      setFilledPdfBytes(bytes);
      const blob = new Blob([bytes], { type: "application/pdf" });
      const nextUrl = URL.createObjectURL(blob);
      setFilledPdfUrl((prev) => {
        if (prev) setTimeout(() => URL.revokeObjectURL(prev), 1000);
        return nextUrl;
      });
    } catch (e) {
      console.warn("Operational form PDF preview warning:", e);
      setPdfPreviewError(
        e.message || lbl("فشل إعداد معاينة ملف PDF المعبأ", "Failed to prepare filled PDF preview")
      );
    } finally {
      setGeneratingPdf(false);
    }
  }, [
    isPdfForm,
    pdfAttachment?.url,
    coordinatePdfFields,
    formData,
    effectiveAcroMappings,
    lbl,
  ]);

  useEffect(() => {
    if (!isPdfForm || !pdfAttachment?.url) return;
    const t = setTimeout(refreshPdfPreview, 350);
    return () => clearTimeout(t);
  }, [isPdfForm, pdfAttachment?.url, refreshPdfPreview]);

  useEffect(() => {
    return () => {
      if (filledPdfUrl) URL.revokeObjectURL(filledPdfUrl);
    };
  }, [filledPdfUrl]);

  const hasEmptyFields = emptyFieldsToFill.length > 0;

  const filledHtmlPreviewDoc = useMemo(() => {
    if (isPdfForm || !htmlBundle.annotatedHtml) return "";
    const filled = fillHtmlTemplate(
      htmlBundle.annotatedHtml,
      htmlBundle.fields,
      formData,
      { highlightEmpty: hasEmptyFields }
    );
    return buildPrintableHtmlDocument(
      filled,
      `${form?.name || "Form"} — ${formData.flightNo || ""}`,
      { stampUrl: "" }
    );
  }, [isPdfForm, htmlBundle, formData, form?.name, hasEmptyFields]);

  const getCleanHtmlDoc = useCallback(() => {
    if (isPdfForm || !htmlBundle.annotatedHtml) return "";
    const filled = fillHtmlTemplate(
      htmlBundle.annotatedHtml,
      htmlBundle.fields,
      formData,
      { highlightEmpty: false }
    );
    return buildPrintableHtmlDocument(
      filled,
      `${form?.name || "Form"} — ${formData.flightNo || ""}`,
      { stampUrl: "" }
    );
  }, [isPdfForm, htmlBundle, formData, form?.name]);

  const localizedFormName =
    getLocalizedFormName(form, langMode) ||
    (isPermitMode
      ? lbl("نموذج تصريح طيران", "Flight Permit Form")
      : lbl("نموذج تشغيلي", "Operational Form"));

  const handleOpenFullPreview = async () => {
    const docTitle = `${localizedFormName} — ${formData.flightNo || ""}`;
    if (isPdfForm && pdfAttachment?.url) {
      try {
        const bytes =
          filledPdfBytes ||
          (await fillPermitPDF(
            pdfAttachment.url,
            coordinatePdfFields,
            formData,
            effectiveAcroMappings,
            { stampUrl: "" }
          ));
        openPDF(bytes, docTitle);
      } catch (err) {
        showToast(
          lbl("تعذر فتح معاينة ملف PDF: ", "Failed to open PDF preview: ") + err.message,
          "error"
        );
      }
      return;
    }

    const cleanDoc = getCleanHtmlDoc();
    if (cleanDoc) {
      openPreviewModal({
        title: docTitle,
        html: cleanDoc,
      });
    }
  };

  const handlePrint = async () => {
    const docTitle = `${localizedFormName} — ${formData.flightNo || ""}`;
    if (isPdfForm && pdfAttachment?.url) {
      try {
        if (
          !generatingPdf &&
          filledPdfUrl &&
          pdfIframeRef.current?.contentWindow
        ) {
          try {
            pdfIframeRef.current.contentWindow.focus();
            pdfIframeRef.current.contentWindow.print();
            return;
          } catch {
            // Fall through to fresh blob iframe print
          }
        }
        const bytes =
          filledPdfBytes ||
          (await fillPermitPDF(
            pdfAttachment.url,
            coordinatePdfFields,
            formData,
            effectiveAcroMappings,
            { stampUrl: "" }
          ));
        printPdfBytesIframeSafe(bytes, docTitle);
      } catch (err) {
        showToast(
          lbl("تعذر طباعة ملف PDF: ", "Failed to print PDF: ") + err.message,
          "error"
        );
      }
      return;
    }

    const cleanDoc = getCleanHtmlDoc();
    if (cleanDoc) {
      printHTMLContent(
        cleanDoc,
        `${localizedFormName}_${formData.flightNo || "Flight"}`
      );
    }
  };

  const [downloading, setDownloading] = useState(false);

  const handleDownload = async () => {
    const safeName = `${String(localizedFormName || "Form").replace(/[^\w\u0600-\u06FF-]+/g, "_")}_${
      formData.flightNo || "Flight"
    }`;
    setDownloading(true);
    try {
      if (isPdfForm && pdfAttachment?.url) {
        const bytes =
          filledPdfBytes ||
          (await fillPermitPDF(
            pdfAttachment.url,
            coordinatePdfFields,
            formData,
            effectiveAcroMappings,
            { stampUrl: "" }
          ));
        downloadPDF(bytes, `${safeName}.pdf`);
        showToast(lbl("تم تحميل ملف PDF بنجاح", "PDF downloaded successfully"), "success");
        return;
      }

      const cleanDoc = getCleanHtmlDoc();
      if (!cleanDoc) return;

      const jspdfModule = await import("jspdf");
      const html2canvasModule = await import("html2canvas");
      const jsPDF = jspdfModule.jsPDF || jspdfModule.default;
      const html2canvas = html2canvasModule.default || html2canvasModule;

      const iframe = document.createElement("iframe");
      iframe.style.cssText =
        "position:fixed;left:-9999px;top:0;width:210mm;min-height:297mm;border:0;visibility:hidden;background:#fff;";
      document.body.appendChild(iframe);
      iframe.contentDocument.open();
      iframe.contentDocument.write(cleanDoc);
      iframe.contentDocument.close();
      await new Promise((r) => setTimeout(r, 700));

      const targetEl = iframe.contentDocument.body;
      const canvas = await html2canvas(targetEl, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: "#ffffff",
        logging: false,
      });
      document.body.removeChild(iframe);

      const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = pdf.internal.pageSize.getHeight();
      const imgH = (canvas.height * pdfW) / canvas.width;
      let yOffset = 0;
      const imgData = canvas.toDataURL("image/jpeg", 0.96);
      pdf.addImage(imgData, "JPEG", 0, 0, pdfW, imgH);
      let remaining = imgH - pdfH;
      while (remaining > 5) {
        yOffset -= pdfH;
        pdf.addPage();
        pdf.addImage(imgData, "JPEG", 0, yOffset, pdfW, imgH);
        remaining -= pdfH;
      }
      pdf.save(`${safeName}.pdf`);
      showToast(lbl("تم تحميل النموذج بصيغة PDF", "Form downloaded as PDF"), "success");
    } catch (err) {
      showToast(
        lbl("تعذر تحميل النموذج: ", "Failed to download form: ") + (err?.message || err),
        "error"
      );
    } finally {
      setDownloading(false);
    }
  };

  const filledEmptyCount = useMemo(
    () =>
      emptyFieldsToFill.filter((f) =>
        Boolean(String(formData[f.key] ?? "").trim())
      ).length,
    [emptyFieldsToFill, formData]
  );

  const showSidebar = isPermitMode || hasEmptyFields;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-2 md:p-3 backdrop-blur-xs"
      style={{ backgroundColor: "rgba(0,0,0,0.75)" }}
      onClick={onClose}
    >
      <div
        dir={langMode === "en" ? "ltr" : "rtl"}
        className="rounded-2xl w-[96vw] max-w-[1680px] h-[95vh] flex flex-col overflow-hidden shadow-2xl border"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ═══ CLEAN HEADER ═══ */}
        <div
          className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
              style={{
                background: isPermitMode
                  ? "linear-gradient(135deg, #4f46e5 0%, #0ea5e9 100%)"
                  : "var(--brand-gradient)",
              }}
            >
              {isPermitMode ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <FileText className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h2
                  className="text-sm md:text-base font-bold truncate"
                  style={{ color: "var(--text-primary)" }}
                >
                  {localizedFormName}
                </h2>
                {isPermitMode && targetStateOverride && (
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30 shrink-0">
                    {targetStateOverride}
                  </span>
                )}
              </div>
              <div
                className="text-xs font-mono tabular-nums truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {activeFlight ? (
                  <>
                    {formData.flightNo || activeFlight.flightNo || "—"} ·{" "}
                    {formData.departure || activeFlight.dep || "—"} →{" "}
                    {formData.arrival || activeFlight.arr || "—"}
                    {formData.aircraft ? ` · ${formData.aircraft}` : ""}
                    {formData.date ? ` · ${formData.date}` : ""}
                    {(formData.actualStd || formData.sec1_offBk || formData.tflNo) && (
                      <span className="ms-2 text-emerald-600 dark:text-emerald-400 font-bold">
                        · {lbl("مربوط بالسجل", "JL SYNCED")}{formData.tflNo ? ` (#${formData.tflNo})` : ""}
                      </span>
                    )}
                  </>
                ) : (
                  lbl("معاينة المستند", "Document Preview")
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isPermitMode && (
              <button
                type="button"
                onClick={handleOpenFullPreview}
                disabled={isPdfForm && generatingPdf && !filledPdfUrl}
                className="px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 whitespace-nowrap shrink-0 transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                <Eye className="w-4 h-4 text-sky-500" />
                {lbl("معاينة مستقلة", "Full Preview")}
              </button>
            )}

            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading || (isPdfForm && generatingPdf && !filledPdfBytes)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm transition disabled:opacity-50 cursor-pointer ${
                !hasEmptyFields
                  ? "bg-sky-600 hover:bg-sky-700 ring-2 ring-sky-400/40"
                  : "bg-sky-600 hover:bg-sky-700"
              }`}
              title={
                !hasEmptyFields
                  ? lbl("تحميل مباشر للنموذج المكتمل آلياً بدون إدخال يدوي", "Direct PDF download (auto-filled)")
                  : lbl("تحميل ملف PDF", "Download PDF")
              }
            >
              {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>
                {!hasEmptyFields
                  ? lbl("تحميل مباشر (PDF)", "Direct PDF")
                  : lbl("تحميل PDF", "Download PDF")}
              </span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={isPdfForm && generatingPdf && !filledPdfBytes}
              className={`px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm transition disabled:opacity-50 cursor-pointer ${
                !hasEmptyFields
                  ? "bg-emerald-600 hover:bg-emerald-700 ring-2 ring-emerald-400/40"
                  : "bg-emerald-600 hover:bg-emerald-700"
              }`}
              title={!hasEmptyFields ? lbl("طباعة مباشرة فورية", "Direct Print") : lbl("طباعة النموذج", "Print Form")}
            >
              <Printer className="w-4 h-4" />
              <span>{!hasEmptyFields ? lbl("طباعة مباشرة", "Direct Print") : lbl("طباعة", "Print")}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border transition hover:opacity-80 cursor-pointer"
              style={{
                borderColor: "var(--border-default)",
                color: "var(--text-muted)",
              }}
              title={lbl("إغلاق", "Close")}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ═══ MULTI-FLIGHT BAR (Permit mode only when multiple flights available) ═══ */}
        {isPermitMode && flights && flights.length > 1 && (
          <div
            className="px-4 py-2 border-b flex items-center justify-between flex-wrap gap-2 text-xs shrink-0"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
          >
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <span
                className="font-bold flex items-center gap-1.5 shrink-0"
                style={{ color: "var(--text-primary)" }}
              >
                <Plane className="w-3.5 h-3.5 text-sky-500" />
                {lbl("الرحلات المدرجة بالتصريح:", "Included Flights:")}
              </span>

              {selectedFlights.map((flt, idx) => (
                <span
                  key={flt.id || idx}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono font-bold text-xs shadow-xs"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--brand-primary, #0ea5e9)",
                    color: "var(--text-primary)",
                  }}
                >
                  <span>{flt.flightNo}</span>
                  <span className="text-slate-400 font-normal">
                    ({flt.dep} → {flt.arr})
                  </span>
                  {selectedFlights.length > 1 && (
                    <button
                      type="button"
                      onClick={() => toggleFlightSelection(flt)}
                      className="p-0.5 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setFlightPickerOpen((v) => !v)}
                  className="px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 transition hover:opacity-90 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{lbl("إضافة رحلة", "Add Flight")}</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>

                {flightPickerOpen && (
                  <div
                    className="absolute z-50 top-full mt-1 start-0 min-w-[260px] max-h-60 overflow-y-auto rounded-xl border shadow-2xl p-1.5 space-y-1"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    {flights.map((f) => {
                      const isSelected = selectedFlightIds.includes(f.id);
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => toggleFlightSelection(f)}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium text-start transition cursor-pointer ${
                            isSelected
                              ? "bg-sky-500/15 text-sky-600 dark:text-sky-300 font-bold"
                              : "hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-bold">{f.flightNo}</span>
                            <span className="text-[11px] text-slate-400 truncate">
                              {f.dep} → {f.arr}
                            </span>
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-sky-500 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ═══ BODY: Preview-only for ready forms, Sidebar + Preview for manual/permit forms ═══ */}
        <div
          className={`flex-1 overflow-hidden ${
            showSidebar ? "grid grid-cols-1 lg:grid-cols-12" : "flex flex-col"
          }`}
        >
          {showSidebar && (
            <div
              className="lg:col-span-3 overflow-y-auto p-3.5 space-y-3 border-b lg:border-b-0 lg:border-e"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-default)",
              }}
            >
              {/* Permit Constants Panel (Only in Permit Mode) */}
              {isPermitMode && (
                <div
                  className="p-3 rounded-xl border space-y-3"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                  }}
                >
                  <div className="flex items-center gap-2 pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
                    <ShieldCheck className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                      {lbl("ثوابت التصريح", "Permit Constants")}
                    </span>
                  </div>

                  {/* 1. Operation Type: Landing / Overflight */}
                  <div>
                    <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-muted)" }}>
                      {lbl("نوع التصريح (هبوط / عبور)", "Permit Type (Landing / Overflight)")}
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      {[
                        { id: "LANDING", label: lbl("هبوط", "Landing") },
                        { id: "OVERFLIGHT", label: lbl("عبور", "Overflight") },
                        { id: "LND / PPR", label: "LND / PPR" },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPermitTypeOverride(opt.id)}
                          className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                            permitTypeOverride === opt.id
                              ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                              : "hover:opacity-90"
                          }`}
                          style={
                            permitTypeOverride === opt.id
                              ? undefined
                              : {
                                  backgroundColor: "var(--bg-card)",
                                  borderColor: "var(--border-default)",
                                  color: "var(--text-primary)",
                                }
                          }
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 2. Target Country */}
                  <div>
                    <label className="flex items-center gap-1 text-[11px] font-bold mb-1" style={{ color: "var(--text-muted)" }}>
                      <Globe className="w-3 h-3 text-sky-500" />
                      <span>{lbl("الدولة المخاطبة بالتصريح", "Target CAA State")}</span>
                    </label>
                    <Select
                      value={targetStateOverride}
                      onChange={(e) => setTargetStateOverride(e.target.value)}
                    >
                      <option value="">{lbl("— اختر الدولة —", "— Select State —")}</option>
                      {availablePermitCountries.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                  </div>

                  {/* 3. Multi Spare Aircraft Selection + Inline Manual Add */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <label className="text-[11px] font-bold" style={{ color: "var(--text-muted)" }}>
                        {lbl("الطائرات البديلة (متعدد)", "Spare Aircraft (Multi)")}
                      </label>
                      {selectedSpareAcfts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedSpareAcfts([])}
                          className="text-[10px] font-bold text-rose-500 hover:underline cursor-pointer"
                        >
                          {lbl("تعيين NONE", "Set NONE")} ({selectedSpareAcfts.length})
                        </button>
                      )}
                    </div>

                    {/* Selected Spare Chips */}
                    <div
                      className="min-h-[30px] p-1.5 rounded-lg border flex flex-wrap items-center gap-1"
                      style={{
                        backgroundColor: "var(--bg-card)",
                        borderColor: "var(--border-default)",
                      }}
                    >
                      {selectedSpareAcfts.length === 0 ? (
                        <span className="text-[11px] font-mono" style={{ color: "var(--text-muted)" }}>
                          {lbl(
                            "NONE — لا توجد طائرة بديلة (اختر من القائمة أو أضف يدوياً)",
                            "NONE — Pick from list or add manually"
                          )}
                        </span>
                      ) : (
                        selectedSpareAcfts.map((reg) => (
                          <span
                            key={reg}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 font-mono font-bold text-[10.5px]"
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
                        className="max-h-28 overflow-y-auto rounded-lg border p-1 grid grid-cols-1 gap-1"
                        style={{
                          backgroundColor: "var(--bg-card)",
                          borderColor: "var(--border-default)",
                        }}
                      >
                        {spareAircraftCatalog.map((a) => {
                          const regUp = String(a.reg || "").toUpperCase();
                          const isChecked = selectedSpareAcfts.includes(regUp);
                          return (
                            <label
                              key={regUp}
                              className={`flex items-center justify-between gap-2 px-2 py-1 rounded text-[11px] cursor-pointer transition border ${
                                isChecked
                                  ? "bg-indigo-500/12 border-indigo-500/40 font-bold"
                                  : "border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/70"
                              }`}
                            >
                              <span className="flex items-center gap-1.5 min-w-0 font-mono">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleSpareAcftSelection(regUp)}
                                  className="w-3.5 h-3.5 rounded accent-indigo-600 cursor-pointer shrink-0"
                                />
                                <span style={{ color: "var(--text-primary)" }}>{regUp}</span>
                                {a.type && (
                                  <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                                    ({a.type})
                                  </span>
                                )}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {/* Manual Add (Supports single or comma/slash separated regs) */}
                    <div
                      className="p-1.5 rounded-lg border space-y-1.5"
                      style={{
                        backgroundColor: "var(--bg-card)",
                        borderColor: "var(--border-default)",
                      }}
                    >
                      <div className="grid grid-cols-12 gap-1">
                        <Input
                          value={newSpareReg}
                          onChange={(e) => setNewSpareReg(e.target.value.toUpperCase())}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleSaveInlineSpareAcft();
                            }
                          }}
                          placeholder={lbl("إضافة يدوية: 5A-ONE, 5A-TWO", "Manual add: 5A-ONE, 5A-TWO")}
                          className="col-span-7 h-7 font-mono text-[11px]"
                        />
                        <Input
                          value={newSpareType}
                          onChange={(e) => setNewSpareType(e.target.value.toUpperCase())}
                          placeholder={lbl("الطراز", "Type")}
                          className="col-span-3 h-7 font-mono text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={handleSaveInlineSpareAcft}
                          className="col-span-2 h-7 rounded bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold flex items-center justify-center cursor-pointer"
                          title={lbl("إضافة وتحديد", "Add & Select")}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Manual Inputs ONLY for empty fields */}
              {hasEmptyFields && (
                <>
                  <div
                    className="flex items-center justify-between gap-2 pb-2 border-b"
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <PenLine className="w-4 h-4 text-amber-500 shrink-0" />
                      <h3
                        className="text-xs font-bold truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {lbl("الإدخال اليدوي للحقول", "Manual Field Input")}
                      </h3>
                    </div>
                    <span
                      className="text-xs font-mono font-bold tabular-nums px-2 py-0.5 rounded-md border shrink-0"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        borderColor: "var(--border-default)",
                        color:
                          filledEmptyCount === emptyFieldsToFill.length
                            ? "#16a34a"
                            : "#d97706",
                      }}
                    >
                      {filledEmptyCount}/{emptyFieldsToFill.length}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {emptyFieldsToFill.map((f) => {
                      const val = formData[f.key] ?? "";
                      const isFilled = Boolean(String(val).trim());
                      return (
                        <Field
                          key={f.key}
                          label={
                            <span className="inline-flex items-center gap-1.5">
                              {isFilled ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              ) : (
                                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                              )}
                              <span>{f.label}</span>
                            </span>
                          }
                        >
                          <Input
                            value={val}
                            onChange={(e) =>
                              handleManualFieldChange(f, e.target.value)
                            }
                            placeholder={lbl(`أدخل ${f.label}...`, `Enter ${f.label}...`)}
                          />
                        </Field>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* LIVE PREVIEW AREA */}
          <div
            className={`${
              showSidebar ? "lg:col-span-9" : "w-full flex-1"
            } flex flex-col overflow-hidden`}
            style={{ backgroundColor: "var(--bg-app)" }}
          >
            <div className="flex-1 overflow-hidden p-2 flex flex-col min-h-0">
              {!hasEmptyFields && !isPermitMode && (
                <div className="px-3.5 py-2 mb-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      {lbl(
                        "النموذج مكتمل 100% — كافة الحقول مستوفاة آلياً من المنظومة، جاهز للتحميل المباشر أو الطباعة الفورية",
                        "100% Complete — All fields auto-filled from system, ready for direct PDF download or print"
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownload}
                      disabled={downloading || (isPdfForm && generatingPdf && !filledPdfBytes)}
                      className="px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold flex items-center gap-1 shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" /> {lbl("تحميل مباشر", "Direct Download")}
                    </button>
                    <button
                      type="button"
                      onClick={handlePrint}
                      disabled={isPdfForm && generatingPdf && !filledPdfBytes}
                      className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      <Printer className="w-3.5 h-3.5" /> {lbl("طباعة مباشرة", "Direct Print")}
                    </button>
                  </div>
                </div>
              )}
              {isPdfForm ? (
                filledPdfUrl || filledPdfBytes ? (
                  <PdfCanvasViewer
                    pdfData={filledPdfUrl || filledPdfBytes}
                    title={`${localizedFormName} — ${formData.flightNo || ""}`}
                    fileName={`${localizedFormName}_${formData.flightNo || "Flight"}.pdf`}
                    onPrint={handlePrint}
                    maxHeight="100%"
                    className="w-full h-full min-h-[520px]"
                  />
                ) : pdfPreviewError ? (
                  <div className="h-full min-h-[360px] flex flex-col items-center justify-center gap-3 p-6 text-center bg-rose-500/10 rounded-xl border border-rose-500/30">
                    <AlertTriangle className="w-10 h-10 text-rose-500" />
                    <div className="text-sm font-bold text-rose-600 dark:text-rose-400">
                      {pdfPreviewError}
                    </div>
                    <button
                      type="button"
                      onClick={refreshPdfPreview}
                      className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> {lbl("إعادة إعداد المعاينة", "Retry Preview")}
                    </button>
                  </div>
                ) : (
                  <div className="h-full min-h-[360px] flex flex-col items-center justify-center gap-2">
                    <Loader2
                      className="w-8 h-8 animate-spin"
                      style={{ color: "var(--brand-primary)" }}
                    />
                    <span
                      className="text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {lbl("جاري تجهيز المعاينة...", "Preparing preview...")}
                    </span>
                  </div>
                )
              ) : filledHtmlPreviewDoc ? (
                <iframe
                  title="Operational HTML Form Preview"
                  srcDoc={filledHtmlPreviewDoc}
                  className="w-full h-full min-h-[540px] rounded-xl border bg-white shadow-sm"
                  style={{ borderColor: "var(--border-default)" }}
                />
              ) : (
                <div
                  className="h-full flex items-center justify-center text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  {lbl("لا يوجد محتوى للمعاينة", "No preview content available")}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default OperationalFormFillModal;
