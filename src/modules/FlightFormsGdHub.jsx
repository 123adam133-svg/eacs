/* ═══════════════════════════════════════════════════════════
 * FLIGHT FORMS & GENDEC HUB — النماذج التشغيلية والإقرار العام (GD)
 * - Simplified, well-organized flight-linked forms workspace
 * - Step 1: Quick Flight Selector bar (search + today/all/date filter)
 * - Step 2: Direct General Declaration (GenDec) PDF & Print controls
 * - Step 3: Clean grid of Flight-Linked Operational & Permit Forms with
 *           one-click direct PDF download (PDF AcroForm/Coord or HTML->A4 PDF)
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo } from "react";
import {
  FileText,
  Download,
  Eye,
  Printer,
  Plane,
  Search,
  Stamp,
  FileX,
  Lock,
  Users,
  Loader2,
  ClipboardList,
  CheckCircle2,
  Coins,
  MessageCircle,
} from "lucide-react";
import { Input } from "../components/ui/Input";
import { OperationalFormFillModal } from "../components/OperationalFormFillModal";
import { FormWhatsAppModal } from "../components/FormWhatsAppModal";
import {
  listOperationalFormsSync,
  fetchOperationalForms,
  JOURNEY_LOG_FORM_ID,
  PERMIT_RQST_FORM_ID,
  CREW_ALLOWANCE_RECEIPT_FORM_ID,
  getLocalizedFormName,
  getLocalizedFormCategory,
} from "../utils/operationalFormsService";
import {
  getFlightContextMenuConfig,
  getPermitPopupDisplayConfig,
  FLIGHT_CONTEXT_MENU_EVENT,
} from "../utils/flightContextMenuConfig";
import { toPreviewFileUrl } from "../api";
import {
  previewGenDec,
  printGenDec,
  downloadGenDec,
  downloadMultiGenDec,
  buildGenDecPdfBlob,
} from "../utils/gendecHTML";
import {
  buildSystemAutoData,
  recognizeHtmlTemplateFields,
  fillHtmlTemplate,
  buildPrintableHtmlDocument,
} from "../utils/htmlTemplateEngine";
import {
  extractPDFFormFields,
  fillPermitPDF,
  downloadPDF,
} from "../utils/pdfFiller";
import { getCountryFromAirport } from "../config/airportCountries";
import { can as checkPerm } from "../config/permissions";
import { todayISO, safeArray } from "../utils/helpers";
import { showToast } from "../utils/dialog";
import { useBiText, useLangMode } from "../contexts";

const cardStyle = {
  backgroundColor: "var(--bg-card)",
  border: "1px solid var(--border-default)",
  boxShadow: "var(--shadow-sm)",
};

const innerStyle = {
  backgroundColor: "var(--bg-app)",
  border: "1px solid var(--border-default)",
};

function buildFallbackPermitHtml(tpl, autoData, flight) {
  const esc = (v) =>
    String(v ?? "—")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  const rows = [
    ["Call Sign / Flight No", autoData.flightNo || flight?.flightNo],
    ["Date of Flight", autoData.date],
    ["Aircraft Reg / Type", `${autoData.aircraft || "—"} (${autoData.aircraftType || "—"})`],
    ["Route / Sectors", autoData.route],
    ["STD / STA (UTC)", `${autoData.std || "—"} / ${autoData.sta || "—"}`],
    ["Purpose of Flight", autoData.purpose || autoData.flightNature || "Charter / Commercial"],
    ["PIC (Captain)", autoData.picName],
    ["PAX Count", autoData.pax ?? 0],
    ["Operator", autoData.operatorName || autoData.companyName],
    ["COA Expiry", autoData.coaExpiry],
    ["Insurance Expiry", autoData.insuranceExpiry],
  ];

  return `
    <div style="font-family:Arial,Helvetica,sans-serif;color:#0f172a;padding:24px;max-width:780px;margin:0 auto;">
      <div style="border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:18px;display:flex;justify-content:space-between;align-items:flex-end;">
        <div>
          <div style="font-size:18px;font-weight:700;">${esc(tpl?.name || "Flight Permit Request")}</div>
          <div style="font-size:12px;color:#475569;margin-top:4px;">${esc(
            tpl?.country ? `${tpl.country} · ${tpl.type || "PERMIT"}` : tpl?.category || "Aviation Form"
          )}</div>
        </div>
        <div style="font-size:12px;font-family:monospace;font-weight:700;">${esc(autoData.flightNo || "")}</div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <tbody>
          ${rows
            .map(
              ([k, v]) => `
            <tr>
              <td style="border:1px solid #cbd5e1;background:#f8fafc;padding:7px 10px;font-weight:700;width:36%;">${esc(k)}</td>
              <td style="border:1px solid #cbd5e1;padding:7px 10px;font-family:monospace;">${esc(v || "—")}</td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

export function FlightFormsGdHub({
  flights = [],
  fleet = [],
  camoList = [],
  crew = [],
  settings = {},
  user = null,
  previewMode = false,
  initialFlightId = null,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();

  const [opForms, setOpForms] = useState(() => listOperationalFormsSync());
  const [loadingForms, setLoadingForms] = useState(false);

  const [flightSearch, setFlightSearch] = useState("");
  const [dateFilterMode, setDateFilterMode] = useState("all"); // all | today | custom
  const [customDate, setCustomDate] = useState(todayISO());
  const [selectedFlightId, setSelectedFlightId] = useState(
    initialFlightId ? String(initialFlightId) : ""
  );

  const [formSearch, setFormSearch] = useState("");
  const [menuConfig, setMenuConfig] = useState(() => getFlightContextMenuConfig());
  const [popupCfg, setPopupCfg] = useState(() => getPermitPopupDisplayConfig());

  const [busyKey, setBusyKey] = useState("");
  const [activeOpFormModal, setActiveOpFormModal] = useState(null);
  const [waShare, setWaShare] = useState(null); // { title, subtitle, message, pdfFile, pdfFileName, generating, onDownload }

  const canGenDecStamp =
    previewMode ||
    checkPerm(user, "schedule.gendec_stamp") ||
    checkPerm(user, "portal.print_with_stamp");
  const canGenDecNoStamp =
    previewMode ||
    checkPerm(user, "schedule.gendec_no_stamp") ||
    checkPerm(user, "portal.print_without_stamp") ||
    checkPerm(user, "portal.flight_forms");
  const canAnyGenDec =
    canGenDecStamp ||
    canGenDecNoStamp ||
    checkPerm(user, "schedule.gendec_view") ||
    checkPerm(user, "portal.flight_forms");
  const canViewForms =
    previewMode ||
    checkPerm(user, "portal.flight_forms") ||
    checkPerm(user, "portal.flight_forms_download") ||
    checkPerm(user, "forms.view");
  const canDownloadForms =
    previewMode ||
    checkPerm(user, "portal.flight_forms_download") ||
    checkPerm(user, "forms.print_with_stamp") ||
    checkPerm(user, "forms.print_without_stamp") ||
    checkPerm(user, "forms.edit");

  useEffect(() => {
    if (initialFlightId) {
      setSelectedFlightId(String(initialFlightId));
    }
  }, [initialFlightId]);

  useEffect(() => {
    let mounted = true;
    setLoadingForms(true);
    fetchOperationalForms()
      .catch(() => listOperationalFormsSync())
      .then((ops) => {
        if (!mounted) return;
        setOpForms(Array.isArray(ops) ? ops : listOperationalFormsSync());
      })
      .finally(() => {
        if (mounted) setLoadingForms(false);
      });

    const onSync = () => setOpForms(listOperationalFormsSync());
    const onMenuCfgSync = () => {
      setMenuConfig(getFlightContextMenuConfig());
      setPopupCfg(getPermitPopupDisplayConfig());
    };
    window.addEventListener("aeroops:forms-updated", onSync);
    window.addEventListener(FLIGHT_CONTEXT_MENU_EVENT, onMenuCfgSync);
    window.addEventListener("aeroops:prefsChanged", onMenuCfgSync);
    return () => {
      mounted = false;
      window.removeEventListener("aeroops:forms-updated", onSync);
      window.removeEventListener(FLIGHT_CONTEXT_MENU_EVENT, onMenuCfgSync);
      window.removeEventListener("aeroops:prefsChanged", onMenuCfgSync);
    };
  }, []);

  const filteredFlights = useMemo(() => {
    const q = flightSearch.trim().toLowerCase();
    const today = todayISO();
    return [...(flights || [])]
      .sort((a, b) => String(b.std || "").localeCompare(String(a.std || "")))
      .filter((f) => {
        const fDate = f.std ? String(f.std).slice(0, 10) : "";
        if (dateFilterMode === "today" && fDate !== today) return false;
        if (dateFilterMode === "custom" && customDate && fDate !== customDate) {
          return false;
        }
        if (!q) return true;
        return `${f.flightNo || ""} ${f.dep || ""} ${f.arr || ""} ${f.acft || ""}`
          .toLowerCase()
          .includes(q);
      });
  }, [flights, flightSearch, dateFilterMode, customDate]);

  useEffect(() => {
    if (
      (!selectedFlightId || !flights.some((f) => String(f.id) === String(selectedFlightId))) &&
      filteredFlights.length > 0
    ) {
      setSelectedFlightId(String(filteredFlights[0].id));
    }
  }, [filteredFlights, flights, selectedFlightId]);

  const selectedFlight = useMemo(
    () =>
      (flights || []).find((f) => String(f.id) === String(selectedFlightId)) ||
      filteredFlights[0] ||
      null,
    [flights, filteredFlights, selectedFlightId]
  );

  // Extract all sectors + countries for selectedFlight
  const flightSummary = useMemo(() => {
    if (!selectedFlight) {
      return { sectors: [], countries: new Set(), crewList: [] };
    }
    const legs = Array.isArray(selectedFlight.legs) ? selectedFlight.legs : [];
    const sectors = [
      {
        dep: selectedFlight.dep || "",
        arr: selectedFlight.arr || "",
        std: selectedFlight.std ? String(selectedFlight.std).slice(11, 16) : "",
        sta: selectedFlight.sta ? String(selectedFlight.sta).slice(11, 16) : "",
        date: selectedFlight.std ? String(selectedFlight.std).slice(0, 10) : "",
      },
      ...legs.map((l) => ({
        dep: l.dep || "",
        arr: l.arr || "",
        std: l.std ? String(l.std).slice(11, 16) : "",
        sta: l.sta ? String(l.sta).slice(11, 16) : "",
        date: l.date || (l.std ? String(l.std).slice(0, 10) : ""),
      })),
    ];

    const countries = new Set();
    sectors.forEach((s) => {
      const cDep = getCountryFromAirport(s.dep);
      const cArr = getCountryFromAirport(s.arr);
      if (cDep?.country) countries.add(String(cDep.country).toLowerCase());
      if (cArr?.country) countries.add(String(cArr.country).toLowerCase());
    });

    const crewList = safeArray(selectedFlight.crewSlots)
      .map((s) => {
        const m = (crew || []).find((c) => String(c.id) === String(s.crewId));
        return m ? { position: s.position, member: m } : null;
      })
      .filter(Boolean);

    return { sectors, countries, crewList };
  }, [selectedFlight, crew]);

  // Published settings flags (strictly hide unpublished items configured in Settings)
  const isCfgEnabled = (id) => {
    const row = (menuConfig || []).find((m) => m.id === id);
    return row ? row.enabled !== false : true;
  };
  const gdPreviewPublished = isCfgEnabled("gendec");
  const gdStampedPublished = isCfgEnabled("print_gendec_stamped");
  const gdNoStampPublished = isCfgEnabled("print_gendec_nostamp");
  const anyGdPublished = gdPreviewPublished || gdStampedPublished || gdNoStampPublished;
  const formsSectionPublished = isCfgEnabled("operational_forms");

  const isPublishedItem = (item) => {
    if (!item) return false;
    if (item.showInContextMenu === false) return false;
    if (item.published === false) return false;
    if (item.enabled === false) return false;
    if (String(item.id) === JOURNEY_LOG_FORM_ID && settings?.enableJourneyLogForm === false) {
      return false;
    }
    if (String(item.id) === PERMIT_RQST_FORM_ID && settings?.enablePermitRqstForm === false) {
      return false;
    }
    return true;
  };

  // Unified, clean list of ONLY published operational forms
  const combinedForms = useMemo(() => {
    if (!formsSectionPublished) return [];

    const opsItems = (opForms || [])
      .filter(isPublishedItem)
      .map((f) => ({
        uid: `op:${f.id}`,
        kind: "operational",
        raw: f,
        name:
          getLocalizedFormName(f, langMode) ||
          lbl("نموذج تشغيلي", "Operational Form"),
        category: getLocalizedFormCategory(
          f.category || "Ground Ops",
          langMode,
          popupCfg?.formSectionNames
        ),
        format:
          f.format === "pdf" ||
          (f.attachments || []).some(
            (a) =>
              a.type === "application/pdf" ||
              String(a.name || "").toLowerCase().endsWith(".pdf")
          )
            ? "PDF"
            : "HTML",
        routeMatched: false,
        isJourneyLog: /journey|lwa\/fo\/f03/i.test(String(f.name || "")),
        notes: f.notes || "",
      }));

    const q = formSearch.trim().toLowerCase();
    return opsItems
      .filter((item) => {
        if (!q) return true;
        return `${item.name} ${item.raw?.name || ""} ${item.category} ${item.notes}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        if (a.isJourneyLog !== b.isJourneyLog) return a.isJourneyLog ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }, [
    formsSectionPublished,
    opForms,
    formSearch,
    settings?.enableJourneyLogForm,
    settings?.enablePermitRqstForm,
    langMode,
    lbl,
    popupCfg,
  ]);

  /* ═══ GenDec Actions ═══ */
  const handleGenDecDownload = async (showStamp) => {
    if (!selectedFlight) return;
    if (showStamp && !canGenDecStamp) return;
    if (!showStamp && !canGenDecNoStamp) return;
    const key = showStamp ? "gd_stamp" : "gd_nostamp";
    setBusyKey(key);
    try {
      const hasMulti =
        Array.isArray(selectedFlight.legs) && selectedFlight.legs.length > 0;
      if (hasMulti) {
        await downloadMultiGenDec([selectedFlight], crew, settings, {
          showStamp,
        });
      } else {
        await downloadGenDec(selectedFlight, crew, settings, { showStamp });
      }
    } finally {
      setBusyKey("");
    }
  };

  /* ═══ Direct Form PDF Download Helper (AcroForm/Coord PDF or HTML -> A4 PDF) ═══ */
  const handleDirectFormDownload = async (item) => {
    if (!selectedFlight || !canDownloadForms) return;
    if (
      String(item?.raw?.id) === CREW_ALLOWANCE_RECEIPT_FORM_ID ||
      item?.raw?.isBuiltInCrewAllowance
    ) {
      setActiveOpFormModal(item.raw);
      return;
    }
    setBusyKey(item.uid);
    try {
      const tpl = item.raw || {};
      const autoData = buildSystemAutoData({
        flight: selectedFlight,
        selectedFlights: [selectedFlight],
        fleet,
        camoList,
        crew,
        settings,
        user,
      });

      const safeTitle = String(item.name || "Form").replace(
        /[^\w\u0600-\u06FF-]+/g,
        "_"
      );
      const fileName = `${safeTitle}_${selectedFlight.flightNo || "Flight"}.pdf`;

      const pdfAtt = (tpl.attachments || []).find(
        (a) =>
          a.type === "application/pdf" ||
          String(a.name || "").toLowerCase().endsWith(".pdf")
      );

      // 1) Attached PDF Template (coordinate fields & Array acroMappings)
      if (item.format === "PDF" && pdfAtt?.url && pdfAtt.url !== "[Data URL - Local Only]") {
        const storedFields = Array.isArray(tpl.fields) ? tpl.fields : [];
        const coordFields =
          Array.isArray(tpl.pdfFields) && tpl.pdfFields.length > 0
            ? tpl.pdfFields
            : storedFields.filter(
                (f) => f && f.x !== undefined && f.y !== undefined && !f.isAcro
              );

        let acroMappings = storedFields
          .filter((f) => f?.acroName)
          .map((f) => ({
            acroName: f.acroName,
            key: f.systemKey || f.key,
            dateFormat: f.dateFormat,
          }));

        if (Array.isArray(tpl.acroMappings)) {
          acroMappings = [...acroMappings, ...tpl.acroMappings];
        } else if (tpl.acroMappings && typeof tpl.acroMappings === "object") {
          Object.entries(tpl.acroMappings).forEach(([acroName, key]) => {
            if (acroName && key) acroMappings.push({ acroName, key });
          });
        }

        if (acroMappings.length === 0) {
          try {
            const detected = await extractPDFFormFields(pdfAtt.url);
            if (Array.isArray(detected)) acroMappings = detected;
          } catch {}
        }

        const bytes = await fillPermitPDF(
          pdfAtt.url,
          coordFields,
          autoData,
          acroMappings,
          { stampUrl: "" }
        );
        downloadPDF(bytes, fileName);
        showToast(
          lbl(`تم تحميل ${item.name} PDF`, `Downloaded ${item.name} PDF`),
          "success"
        );
        return;
      }

      // 2) HTML Template -> Render & Convert Directly to A4 PDF
      let htmlSource = tpl.htmlContent || "";
      if (!htmlSource) {
        const htmlAtt = (tpl.attachments || []).find(
          (a) =>
            a.isHtml ||
            a.type === "text/html" ||
            a.mime === "text/html" ||
            /\.html?$/i.test(String(a.name || ""))
        );
        if (htmlAtt?.htmlContent) {
          htmlSource = htmlAtt.htmlContent;
        } else if (htmlAtt?.url && htmlAtt.url.startsWith("data:text/html")) {
          const commaIdx = htmlAtt.url.indexOf(",");
          if (commaIdx >= 0) {
            htmlSource = decodeURIComponent(htmlAtt.url.slice(commaIdx + 1));
          }
        } else if (htmlAtt?.url && htmlAtt.url !== "[Data URL - Local Only]") {
          const res = await fetch(toPreviewFileUrl(htmlAtt.url, htmlAtt.name));
          if (res.ok) htmlSource = await res.text();
        }
      }

      let fullDoc = "";
      if (htmlSource) {
        const { annotatedHtml, fields: autoFields } =
          recognizeHtmlTemplateFields(htmlSource);
        const effectiveFields = Array.isArray(tpl.fields)
          ? tpl.fields.map((sf) => {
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
            })
          : autoFields;

        const filledHtml = fillHtmlTemplate(annotatedHtml, effectiveFields, autoData, {
          highlightEmpty: false,
        });
        fullDoc = buildPrintableHtmlDocument(
          filledHtml,
          `${item.name} — ${selectedFlight.flightNo || ""}`,
          { stampUrl: "" }
        );
      } else {
        // Structured PDF fallback for official permit templates without raw HTML/PDF file
        fullDoc = buildPrintableHtmlDocument(
          buildFallbackPermitHtml(tpl, autoData, selectedFlight),
          `${item.name} — ${selectedFlight.flightNo || ""}`,
          { stampUrl: "" }
        );
      }

      const jspdfModule = await import("jspdf");
      const html2canvasModule = await import("html2canvas");
      const jsPDF = jspdfModule.jsPDF || jspdfModule.default;
      const html2canvas = html2canvasModule.default || html2canvasModule;

      const iframe = document.createElement("iframe");
      iframe.style.cssText =
        "position:fixed;left:-9999px;top:0;width:210mm;min-height:297mm;border:0;visibility:hidden;background:#fff;";
      document.body.appendChild(iframe);
      iframe.contentDocument.open();
      iframe.contentDocument.write(fullDoc);
      iframe.contentDocument.close();
      await new Promise((r) => setTimeout(r, 700));

      const canvas = await html2canvas(iframe.contentDocument.body, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: "#ffffff",
        logging: false,
      });
      document.body.removeChild(iframe);

      const pdf = new jsPDF({
        unit: "mm",
        format: "a4",
        orientation: "portrait",
        compress: true,
      });
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = pdf.internal.pageSize.getHeight();
      const imgH = (canvas.height * pdfW) / canvas.width;
      const imgData = canvas.toDataURL("image/jpeg", 0.96);
      pdf.addImage(imgData, "JPEG", 0, 0, pdfW, imgH);
      let yOffset = 0;
      let remaining = imgH - pdfH;
      while (remaining > 5) {
        yOffset -= pdfH;
        pdf.addPage();
        pdf.addImage(imgData, "JPEG", 0, yOffset, pdfW, imgH);
        remaining -= pdfH;
      }
      pdf.save(fileName);
      showToast(
        lbl(`تم تحميل ${fileName}`, `Downloaded ${fileName}`),
        "success"
      );
    } catch (err) {
      console.error("Form download error:", err);
      showToast(
        lbl("تعذر التحميل: ", "Download failed: ") + (err?.message || err),
        "error"
      );
    } finally {
      setBusyKey("");
    }
  };

  /* ═══ WhatsApp Message Formatter & PDF Blob Builders (GD + Forms) ═══ */
  const buildDocumentWhatsAppText = (docTitle, extraNote = "") => {
    if (!selectedFlight) return docTitle || "";
    const sectorsText = flightSummary.sectors
      .map((s) => `${s.dep || "—"} → ${s.arr || "—"}`)
      .join(" / ");
    const dateStr = selectedFlight.std ? String(selectedFlight.std).slice(0, 10) : "—";
    const stdStr = selectedFlight.std ? String(selectedFlight.std).slice(11, 16) : "";
    const crewText = flightSummary.crewList
      .map((c) => `${c.position}: ${c.member?.fullName || "—"}`)
      .join(" | ");
    const lines = [
      `📄 *${docTitle}*${extraNote ? ` (${extraNote})` : ""}`,
      `✈️ Flight: ${selectedFlight.flightNo || "—"} · ${selectedFlight.acft || "—"}`,
      `📅 Date: ${dateStr}${stdStr ? ` · STD ${stdStr}Z` : ""}`,
      `🛫 Route: ${sectorsText || "—"}`,
      `👥 PAX: ${selectedFlight.pax ?? 0}`,
    ];
    if (crewText) lines.push(`🧑‍✈️ Crew: ${crewText}`);
    if (settings?.companyName) lines.push(`🏢 ${settings.companyName}`);
    return lines.join("\n");
  };

  const generateFormPdfBlob = async (item) => {
    const tpl = item.raw || {};
    const autoData = buildSystemAutoData({
      flight: selectedFlight,
      selectedFlights: [selectedFlight],
      fleet,
      camoList,
      crew,
      settings,
      user,
    });
    const safeTitle = String(item.name || "Form").replace(
      /[^\w\u0600-\u06FF-]+/g,
      "_"
    );
    const fileName = `${safeTitle}_${selectedFlight.flightNo || "Flight"}.pdf`;

    const pdfAtt = (tpl.attachments || []).find(
      (a) =>
        a.type === "application/pdf" ||
        String(a.name || "").toLowerCase().endsWith(".pdf")
    );

    if (item.format === "PDF" && pdfAtt?.url && pdfAtt.url !== "[Data URL - Local Only]") {
      const storedFields = Array.isArray(tpl.fields) ? tpl.fields : [];
      const coordFields =
        Array.isArray(tpl.pdfFields) && tpl.pdfFields.length > 0
          ? tpl.pdfFields
          : storedFields.filter(
              (f) => f && f.x !== undefined && f.y !== undefined && !f.isAcro
            );
      let acroMappings = storedFields
        .filter((f) => f?.acroName)
        .map((f) => ({
          acroName: f.acroName,
          key: f.systemKey || f.key,
          dateFormat: f.dateFormat,
        }));
      if (Array.isArray(tpl.acroMappings)) {
        acroMappings = [...acroMappings, ...tpl.acroMappings];
      } else if (tpl.acroMappings && typeof tpl.acroMappings === "object") {
        Object.entries(tpl.acroMappings).forEach(([acroName, key]) => {
          if (acroName && key) acroMappings.push({ acroName, key });
        });
      }
      if (acroMappings.length === 0) {
        try {
          const detected = await extractPDFFormFields(pdfAtt.url);
          if (Array.isArray(detected)) acroMappings = detected;
        } catch {}
      }
      const bytes = await fillPermitPDF(
        pdfAtt.url,
        coordFields,
        autoData,
        acroMappings,
        { stampUrl: "" }
      );
      return {
        blob: new Blob([bytes], { type: "application/pdf" }),
        fileName,
      };
    }

    // HTML / structured permit fallback -> A4 PDF Blob
    let htmlSource = tpl.htmlContent || "";
    if (!htmlSource) {
      const htmlAtt = (tpl.attachments || []).find(
        (a) =>
          a.isHtml ||
          a.type === "text/html" ||
          a.mime === "text/html" ||
          /\.html?$/i.test(String(a.name || ""))
      );
      if (htmlAtt?.htmlContent) {
        htmlSource = htmlAtt.htmlContent;
      } else if (htmlAtt?.url && htmlAtt.url.startsWith("data:text/html")) {
        const commaIdx = htmlAtt.url.indexOf(",");
        if (commaIdx >= 0) {
          htmlSource = decodeURIComponent(htmlAtt.url.slice(commaIdx + 1));
        }
      } else if (htmlAtt?.url && htmlAtt.url !== "[Data URL - Local Only]") {
        const res = await fetch(toPreviewFileUrl(htmlAtt.url, htmlAtt.name));
        if (res.ok) htmlSource = await res.text();
      }
    }

    let fullDoc = "";
    if (htmlSource) {
      const { annotatedHtml, fields: autoFields } =
        recognizeHtmlTemplateFields(htmlSource);
      const effectiveFields = Array.isArray(tpl.fields)
        ? tpl.fields.map((sf) => {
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
          })
        : autoFields;
      const filledHtml = fillHtmlTemplate(annotatedHtml, effectiveFields, autoData, {
        highlightEmpty: false,
      });
      fullDoc = buildPrintableHtmlDocument(
        filledHtml,
        `${item.name} — ${selectedFlight.flightNo || ""}`,
        { stampUrl: "" }
      );
    } else {
      fullDoc = buildPrintableHtmlDocument(
        buildFallbackPermitHtml(tpl, autoData, selectedFlight),
        `${item.name} — ${selectedFlight.flightNo || ""}`,
        { stampUrl: "" }
      );
    }

    const jspdfModule = await import("jspdf");
    const html2canvasModule = await import("html2canvas");
    const jsPDF = jspdfModule.jsPDF || jspdfModule.default;
    const html2canvas = html2canvasModule.default || html2canvasModule;

    const iframe = document.createElement("iframe");
    iframe.style.cssText =
      "position:fixed;left:-9999px;top:0;width:210mm;min-height:297mm;border:0;visibility:hidden;background:#fff;";
    document.body.appendChild(iframe);
    try {
      iframe.contentDocument.open();
      iframe.contentDocument.write(fullDoc);
      iframe.contentDocument.close();
      await new Promise((r) => setTimeout(r, 700));
      const canvas = await html2canvas(iframe.contentDocument.body, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: "#ffffff",
        logging: false,
      });
      const pdf = new jsPDF({
        unit: "mm",
        format: "a4",
        orientation: "portrait",
        compress: true,
      });
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = pdf.internal.pageSize.getHeight();
      const imgH = (canvas.height * pdfW) / canvas.width;
      const imgData = canvas.toDataURL("image/jpeg", 0.96);
      pdf.addImage(imgData, "JPEG", 0, 0, pdfW, imgH);
      let yOffset = 0;
      let remaining = imgH - pdfH;
      while (remaining > 5) {
        yOffset -= pdfH;
        pdf.addPage();
        pdf.addImage(imgData, "JPEG", 0, yOffset, pdfW, imgH);
        remaining -= pdfH;
      }
      return { blob: pdf.output("blob"), fileName };
    } finally {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }
  };

  const handleOpenGdWhatsApp = async () => {
    if (!selectedFlight) return;
    const useStamp = canGenDecStamp && gdStampedPublished;
    const stampLabel = useStamp
      ? lbl("بالختم", "Stamped")
      : lbl("بدون ختم", "No Stamp");
    const msg = buildDocumentWhatsAppText("General Declaration (GD)", useStamp ? "Stamped" : "No Stamp");
    setWaShare({
      title: `General Declaration (GD) · ${stampLabel}`,
      subtitle: selectedFlight.flightNo || "",
      message: msg,
      pdfFile: null,
      pdfFileName: "",
      generating: true,
      onDownload: () => handleGenDecDownload(useStamp),
    });
    try {
      const { blob, fileName } = await buildGenDecPdfBlob(
        selectedFlight,
        crew,
        settings,
        { showStamp: useStamp }
      );
      const pdfFile = new File([blob], fileName, { type: "application/pdf" });
      setWaShare((prev) =>
        prev ? { ...prev, pdfFile, pdfFileName: fileName, generating: false } : prev
      );
    } catch {
      setWaShare((prev) => (prev ? { ...prev, generating: false } : prev));
    }
  };

  const handleOpenFormWhatsApp = async (item) => {
    if (!selectedFlight) return;
    const msg = buildDocumentWhatsAppText(item.name || "Flight Form", item.category || "");
    const isBuiltInAllowance =
      String(item?.raw?.id) === CREW_ALLOWANCE_RECEIPT_FORM_ID ||
      item?.raw?.isBuiltInCrewAllowance;
    setWaShare({
      title: item.name || "Flight Form",
      subtitle: selectedFlight.flightNo || "",
      message: msg,
      pdfFile: null,
      pdfFileName: "",
      generating: !isBuiltInAllowance,
      onDownload: () => handleDirectFormDownload(item),
    });
    if (isBuiltInAllowance) return;
    try {
      const { blob, fileName } = await generateFormPdfBlob(item);
      const pdfFile = new File([blob], fileName, { type: "application/pdf" });
      setWaShare((prev) =>
        prev ? { ...prev, pdfFile, pdfFileName: fileName, generating: false } : prev
      );
    } catch {
      setWaShare((prev) => (prev ? { ...prev, generating: false } : prev));
    }
  };

  return (
    <div
      dir={langMode === "en" ? "ltr" : "rtl"}
      className="w-full p-1.5 sm:p-2.5 space-y-2"
      style={{ color: "var(--text-primary)" }}
    >
      {/* ═══ COMPACT HEADER + QUICK FLIGHT PICKER ═══ */}
      <div className="rounded-xl p-2.5 space-y-2" style={cardStyle}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0"
              style={{ background: "var(--brand-gradient)" }}
            >
              <ClipboardList className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xs sm:text-sm font-bold truncate leading-tight">
                {lbl("النماذج المنشورة والإقرار العام (GD)", "Published Flight Forms & GenDec")}
              </h1>
              <p className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "النماذج والمستندات المنشورة فقط من الإعدادات",
                  "Published forms & GenDec options enabled from Settings"
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            {[
              { id: "all", label: lbl("الكل", "All") },
              { id: "today", label: lbl("اليوم", "Today") },
              { id: "custom", label: lbl("تاريخ", "Date") },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setDateFilterMode(m.id)}
                className={`px-2 py-1 rounded-md text-[10.5px] font-bold transition ${
                  dateFilterMode === m.id
                    ? "bg-sky-600 text-white"
                    : "border hover:opacity-85"
                }`}
                style={
                  dateFilterMode === m.id
                    ? undefined
                    : { ...innerStyle, color: "var(--text-muted)" }
                }
              >
                {m.label}
              </button>
            ))}

            {dateFilterMode === "custom" && (
              <Input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="h-7 w-28 text-[10.5px] font-mono tabular-nums"
              />
            )}

            <div className="relative w-36 sm:w-44">
              <Search className="w-3 h-3 absolute top-1/2 -translate-y-1/2 start-2 text-slate-400" />
              <Input
                value={flightSearch}
                onChange={(e) => setFlightSearch(e.target.value)}
                placeholder={lbl("رحلة / مطار...", "Search flight...")}
                className="ps-7 h-7 text-[10.5px]"
              />
            </div>
          </div>
        </div>

        {/* Horizontal Compact Flight Strip */}
        <div className="flex items-stretch gap-1.5 overflow-x-auto pb-0.5">
          {filteredFlights.length === 0 ? (
            <div className="w-full py-2.5 text-center text-[11px]" style={{ color: "var(--text-muted)" }}>
              {lbl("لا توجد رحلات مطابقة", "No matching flights")}
            </div>
          ) : (
            filteredFlights.slice(0, 30).map((f) => {
              const isSelected = selectedFlight && String(selectedFlight.id) === String(f.id);
              const fDate = f.std ? String(f.std).slice(5, 10) : "—";
              const stdT = f.std ? String(f.std).slice(11, 16) : "";
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedFlightId(String(f.id))}
                  className={`shrink-0 min-w-[144px] px-2 py-1.5 rounded-lg border text-start transition ${
                    isSelected ? "ring-1 ring-sky-500" : "hover:border-sky-400"
                  }`}
                  style={{
                    backgroundColor: isSelected ? "rgba(14,165,233,0.12)" : "var(--bg-app)",
                    borderColor: isSelected ? "#0ea5e9" : "var(--border-default)",
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5 font-mono tabular-nums">
                    <span className="text-[11px] font-bold truncate">{f.flightNo || "—"}</span>
                    <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400 shrink-0">
                      {f.acft || "—"}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono truncate mt-0.5" style={{ color: "var(--text-muted)" }}>
                    <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                      {f.dep || "—"}→{f.arr || "—"}
                    </span>
                    {" · "}
                    <span>{fDate}{stdT ? ` ${stdT}Z` : ""}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {!selectedFlight ? (
        <div
          className="rounded-xl p-6 text-center text-xs"
          style={{ ...cardStyle, color: "var(--text-muted)" }}
        >
          {lbl(
            "اختر رحلة من الشريط أعلاه لعرض النماذج والإقرار العام",
            "Select a flight above to view its GenDec & forms"
          )}
        </div>
      ) : (
        <>
          {/* ═══ SELECTED FLIGHT & PUBLISHED GENDEC COMPACT BAR ═══ */}
          <div className="rounded-xl p-2.5" style={cardStyle}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                  style={innerStyle}
                >
                  <Plane className="w-3.5 h-3.5 text-sky-500" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold font-mono tabular-nums truncate">
                    {selectedFlight.flightNo} ·{" "}
                    {flightSummary.sectors.map((s) => `${s.dep}→${s.arr}`).join(" / ")}
                  </div>
                  <div
                    className="text-[10px] font-mono tabular-nums flex flex-wrap items-center gap-1.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span>
                      {selectedFlight.std ? String(selectedFlight.std).slice(0, 10) : "—"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedFlight.acft || "—"}</span>
                    <span aria-hidden="true">·</span>
                    <span>PAX {selectedFlight.pax ?? 0}</span>
                    {flightSummary.crewList.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 truncate max-w-[260px]">
                          <Users className="w-2.5 h-2.5 text-emerald-500 shrink-0" />
                          {flightSummary.crewList
                            .map((c) => `${c.position}:${c.member.fullName}`)
                            .join(" · ")}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Direct GenDec Controls — Only Published Items */}
              {!anyGdPublished ? (
                <div
                  className="px-2.5 py-1 rounded-lg text-[10.5px] flex items-center gap-1 border"
                  style={{ ...innerStyle, color: "var(--text-muted)" }}
                >
                  <Lock className="w-3 h-3 text-slate-400" />
                  <span>{lbl("الإقرار العام غير منشور", "GD Unpublished")}</span>
                </div>
              ) : !canAnyGenDec ? (
                <div
                  className="px-2.5 py-1 rounded-lg text-[10.5px] flex items-center gap-1 border"
                  style={{ ...innerStyle, color: "var(--text-muted)" }}
                >
                  <Lock className="w-3 h-3 text-amber-500" />
                  <span>{lbl("الإقرار العام مقفل", "GD Locked")}</span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[10px] font-bold flex items-center gap-1 me-0.5" style={{ color: "var(--text-muted)" }}>
                    <Stamp className="w-3 h-3 text-emerald-500" />
                    GD:
                  </span>
                  {gdStampedPublished && (
                    <button
                      type="button"
                      disabled={!canGenDecStamp || busyKey === "gd_stamp"}
                      onClick={() => handleGenDecDownload(true)}
                      className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1 transition disabled:opacity-45"
                    >
                      {busyKey === "gd_stamp" ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      <span>{lbl("بالختم", "Stamped")}</span>
                    </button>
                  )}
                  {gdNoStampPublished && (
                    <button
                      type="button"
                      disabled={!canGenDecNoStamp || busyKey === "gd_nostamp"}
                      onClick={() => handleGenDecDownload(false)}
                      className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-slate-700 hover:bg-slate-800 text-white flex items-center gap-1 transition disabled:opacity-45"
                    >
                      {busyKey === "gd_nostamp" ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <FileX className="w-3 h-3" />
                      )}
                      <span>{lbl("بدون ختم", "No Stamp")}</span>
                    </button>
                  )}
                  {gdPreviewPublished && (
                    <>
                      <button
                        type="button"
                        disabled={!canGenDecStamp && !canGenDecNoStamp}
                        onClick={() =>
                          previewGenDec(selectedFlight, crew, settings, {
                            showStamp: canGenDecStamp && gdStampedPublished,
                          })
                        }
                        className="px-2 py-1 rounded-md text-[11px] font-semibold border flex items-center gap-1 transition hover:opacity-85 disabled:opacity-45"
                        style={innerStyle}
                        title={lbl("معاينة الإقرار العام", "Preview GenDec")}
                      >
                        <Eye className="w-3 h-3 text-sky-500" />
                        <span>{lbl("معاينة", "Preview")}</span>
                      </button>
                      <button
                        type="button"
                        disabled={!canGenDecStamp && !canGenDecNoStamp}
                        onClick={() =>
                          printGenDec(selectedFlight, crew, settings, {
                            showStamp: canGenDecStamp && gdStampedPublished,
                          })
                        }
                        className="p-1.5 rounded-md border flex items-center justify-center transition hover:opacity-85 disabled:opacity-45"
                        style={innerStyle}
                        title={lbl("طباعة الإقرار العام", "Print GenDec")}
                      >
                        <Printer className="w-3 h-3 text-indigo-500" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={!canGenDecStamp && !canGenDecNoStamp}
                    onClick={handleOpenGdWhatsApp}
                    className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-[#25D366] hover:bg-[#1fb858] text-white flex items-center gap-1 transition disabled:opacity-45 cursor-pointer"
                    title={lbl("إرسال الإقرار العام عبر واتساب", "Send GenDec via WhatsApp")}
                  >
                    <MessageCircle className="w-3 h-3" />
                    <span>{lbl("واتس", "WA")}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* ═══ PUBLISHED FLIGHT-LINKED FORMS COMPACT GRID ═══ */}
          {canViewForms && (
            <div className="rounded-xl p-2.5 space-y-2" style={cardStyle}>
              <div
                className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b"
                style={{ borderColor: "var(--border-default)" }}
              >
                <div className="flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-sky-500" />
                  <h2 className="text-xs font-bold">
                    {lbl(
                      `النماذج المنشورة (${combinedForms.length})`,
                      `Published Forms (${combinedForms.length})`
                    )}
                  </h2>
                </div>

                {formsSectionPublished && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <div className="relative w-36 sm:w-44">
                      <Search className="w-3 h-3 absolute top-1/2 -translate-y-1/2 start-2 text-slate-400" />
                      <Input
                        value={formSearch}
                        onChange={(e) => setFormSearch(e.target.value)}
                        placeholder={lbl("تصفية النماذج...", "Filter...")}
                        className="ps-7 h-7 text-[10.5px]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {!formsSectionPublished ? (
                <div className="py-6 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                  {lbl(
                    "النماذج التشغيلية غير مفعلة في القائمة المنسدلة — لن تظهر إلا بعد تفعيلها في الإعدادات",
                    "Operational forms are disabled for flight dropdown menu in Settings"
                  )}
                </div>
              ) : loadingForms ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" />
                  <span>{lbl("جاري التحميل...", "Loading...")}</span>
                </div>
              ) : combinedForms.length === 0 ? (
                <div className="py-6 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                  {lbl("لا توجد نماذج مفعلة للقائمة المنسدلة مطابقة لهذا المسار", "No forms enabled for dropdown menu match this route")}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                  {combinedForms.map((item) => {
                    const isDownloading = busyKey === item.uid;
                    return (
                      <div
                        key={item.uid}
                        className="p-2 rounded-lg border flex flex-col justify-between gap-1.5 transition hover:border-sky-400/70"
                        style={innerStyle}
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <div
                            className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 border mt-0.5"
                            style={{
                              backgroundColor: "var(--bg-card)",
                              borderColor: "var(--border-default)",
                            }}
                          >
                            {String(item.raw?.id) === CREW_ALLOWANCE_RECEIPT_FORM_ID ||
                              item.raw?.isBuiltInCrewAllowance ? (
                              <Coins className="w-3.5 h-3.5 text-amber-500" />
                            ) : (
                              <FileText className="w-3.5 h-3.5 text-sky-500" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[11.5px] font-bold truncate leading-snug" title={item.name}>
                              {item.name}
                            </div>
                            <div
                              className="text-[10px] truncate flex items-center gap-1 mt-0.5"
                              style={{ color: "var(--text-muted)" }}
                            >
                              <span className="truncate">{item.category}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-semibold">{item.format}</span>
                              {item.routeMatched && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold inline-flex items-center gap-0.5 shrink-0">
                                    <CheckCircle2 className="w-2.5 h-2.5" />
                                    {lbl("مسار", "Route")}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-1 pt-1.5 border-t" style={{ borderColor: "var(--border-default)" }}>
                          <button
                            type="button"
                            onClick={() => setActiveOpFormModal(item.raw)}
                            className="px-2 py-1 rounded-md text-[10.5px] font-semibold border flex items-center gap-1 transition hover:opacity-90"
                            style={{
                              backgroundColor: "var(--bg-card)",
                              borderColor: "var(--border-default)",
                              color: "var(--text-primary)",
                            }}
                          >
                            <Eye className="w-3 h-3 text-sky-500" />
                            <span>{lbl("معاينة", "Preview")}</span>
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenFormWhatsApp(item)}
                              className="px-2 py-1 rounded-md text-[10.5px] font-bold bg-[#25D366] hover:bg-[#1fb858] text-white flex items-center gap-1 transition cursor-pointer"
                              title={lbl("إرسال النموذج عبر واتساب", "Send Form via WhatsApp")}
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span className="hidden sm:inline">{lbl("واتس", "WA")}</span>
                            </button>

                            <button
                              type="button"
                              disabled={!canDownloadForms || isDownloading}
                              onClick={() => handleDirectFormDownload(item)}
                              className="px-2.5 py-1 rounded-md text-[10.5px] font-bold bg-sky-600 hover:bg-sky-700 text-white flex items-center gap-1 transition disabled:opacity-45"
                            >
                              {isDownloading ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : !canDownloadForms ? (
                                <Lock className="w-3 h-3" />
                              ) : (
                                <Download className="w-3 h-3" />
                              )}
                              <span>{lbl("PDF", "PDF")}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* MODALS */}
      {activeOpFormModal && selectedFlight && (
        <OperationalFormFillModal
          form={activeOpFormModal}
          flight={selectedFlight}
          selectedFlights={[selectedFlight]}
          flights={flights}
          fleet={fleet}
          camoList={camoList}
          crew={crew}
          settings={settings}
          user={user}
          onClose={() => setActiveOpFormModal(null)}
        />
      )}

      {waShare && (
        <FormWhatsAppModal
          open={Boolean(waShare)}
          title={waShare.title}
          subtitle={waShare.subtitle}
          defaultMessage={waShare.message}
          pdfFile={waShare.pdfFile}
          pdfFileName={waShare.pdfFileName}
          generatingPdf={waShare.generating}
          onDownloadPdf={waShare.onDownload}
          onClose={() => setWaShare(null)}
        />
      )}
    </div>
  );
}

export default FlightFormsGdHub;
