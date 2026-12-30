/* ═══════════════════════════════════════════════════════════
 * CREW PORTAL VOICE AI ASSISTANT MODAL
 * Bilingual (Arabic & English) department-scoped Voice Command AI Assistant
 * powered by /api/ai/voice-assistant
 * - Crew: upcoming/matched flight details, routes & airports
 * - Weather: live METAR & airport conditions (/api/airport-intel/:icao)
 * - Dispatch/Admin: multi-turn voice flight creation with missing-field prompts
 * - Ground Handling: live turnaround & ground services status
 * - FTL: crew cumulative duty/flight hours summary
 * - Flight Forms: extract, multi-turn voice/text field FILLING (with missing-field
 *   follow-up), view/preview, download PDF & send via WhatsApp strictly gated by
 *   the responsible user's permissions
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  X,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  Loader2,
  Plane,
  Cloud,
  Wind,
  Eye,
  Thermometer,
  Gauge,
  FileText,
  Download,
  MessageCircle,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Clock,
  Wrench,
  Sparkles,
  RotateCcw,
  Plus,
  Edit3,
} from "lucide-react";
import { flightsAPI, toPreviewFileUrl } from "../api";
import { showToast, openPreviewModal } from "../utils/dialog";
import { alertSuccess, alertWarning } from "../utils/sounds";
import {
  previewGenDec,
  downloadGenDec,
  buildGenDecPdfBlob,
} from "../utils/gendecHTML";
import {
  fetchOperationalForms,
  listOperationalFormsSync,
  getLocalizedFormName,
  getLocalizedFormCategory,
  JOURNEY_LOG_FORM_ID,
  PERMIT_RQST_FORM_ID,
  CREW_ALLOWANCE_RECEIPT_FORM_ID,
} from "../utils/operationalFormsService";
import {
  buildSystemAutoData,
  recognizeHtmlTemplateFields,
  fillHtmlTemplate,
  buildPrintableHtmlDocument,
} from "../utils/htmlTemplateEngine";
import { fillPermitPDF, downloadPDF } from "../utils/pdfFiller";
import { getCrewCumulativeSummary } from "../utils/multiSectorFtl";
import { FormWhatsAppModal } from "./FormWhatsAppModal";
import { useBiText, useLangMode } from "../contexts";

const EMPTY_DRAFT = {
  flightNo: "",
  date: "",
  dep: "",
  arr: "",
  std: "",
  sta: "",
  acft: "",
  pax: 0,
  flightNature: "",
  status: "SCHEDULED",
  notes: "",
};

const FIELD_LABELS = {
  flightNo: { ar: "رقم الرحلة", en: "Flight No." },
  date: { ar: "التاريخ", en: "Date" },
  dep: { ar: "مطار الإقلاع (DEP)", en: "DEP ICAO" },
  arr: { ar: "مطار الهبوط (ARR)", en: "ARR ICAO" },
  std: { ar: "وقت الإقلاع (STD)", en: "STD Time" },
  sta: { ar: "وقت الوصول (STA)", en: "STA Time" },
  acft: { ar: "الطائرة", en: "Aircraft" },
  pax: { ar: "عدد الركاب", en: "PAX" },
  flightNature: { ar: "طبيعة الرحلة", en: "Nature" },
  notes: { ar: "ملاحظات", en: "Notes" },
};

const FORM_FIELD_LABELS = {
  handlingAgent: { ar: "الوكيل الأرضي", en: "Handling Agent" },
  entryPoint: { ar: "نقطة الدخول", en: "Entry Point" },
  exitPoint: { ar: "نقطة الخروج", en: "Exit Point" },
  atsRoute: { ar: "مسار الرحلة (ATS Route)", en: "ATS Route" },
  permitNo: { ar: "رقم التصريح", en: "Permit Number" },
  purpose: { ar: "غرض الرحلة", en: "Flight Purpose" },
  receivingParty: { ar: "الجهة المستقبلة", en: "Receiving Party" },
  billingAddress: { ar: "عنوان الفوترة", en: "Billing Address" },
  contactPerson: { ar: "شخص التواصل", en: "Contact Person" },
  preparedBy: { ar: "أُعد بواسطة", en: "Prepared By" },
  pax: { ar: "عدد الركاب (PAX)", en: "PAX" },
  cargo: { ar: "الشحن (Cargo)", en: "Cargo" },
  baggage: { ar: "الأمتعة (Baggage)", en: "Baggage" },
  blockFuel: { ar: "وقود الإقلاع (Block Fuel)", en: "Block Fuel" },
  fuelUsed: { ar: "الوقود المستهلك", en: "Fuel Used" },
  fuelRemaining: { ar: "الوقود المتبقي", en: "Fuel Remaining" },
  delayCode: { ar: "رمز التأخير", en: "Delay Code" },
  jlRemarks: { ar: "ملاحظات سجل الرحلة", en: "Journey Log Remarks" },
  permitsNotes: { ar: "ملاحظات التصريح", en: "Permit Notes" },
  notes: { ar: "ملاحظات", en: "Notes" },
};

const REQUIRED_DRAFT_KEYS = ["flightNo", "date", "dep", "arr", "std", "acft"];

function toIsoDateTime(dateStr, timeStr) {
  if (!dateStr || !timeStr) return "";
  return `${dateStr}T${timeStr}`;
}

function getFlightDateMs(f) {
  const raw = f?.actual?.std || f?.std || f?.date || 0;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function matchFlight(flightsList, flightNoQuery) {
  const list = Array.isArray(flightsList) ? flightsList : [];
  if (list.length === 0) return null;
  const q = String(flightNoQuery || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (q) {
    const exact = list.find(
      (f) => String(f?.flightNo || "").toUpperCase().replace(/[^A-Z0-9]/g, "") === q
    );
    if (exact) return exact;
    const partial = list.find((f) =>
      String(f?.flightNo || "").toUpperCase().replace(/[^A-Z0-9]/g, "").includes(q)
    );
    if (partial) return partial;
  }
  const now = Date.now() - 3 * 3600 * 1000;
  const upcoming = [...list]
    .filter((f) => getFlightDateMs(f) >= now && String(f?.status || "").toUpperCase() !== "CANCELLED")
    .sort((a, b) => getFlightDateMs(a) - getFlightDateMs(b));
  if (upcoming.length > 0) return upcoming[0];
  return [...list].sort((a, b) => getFlightDateMs(b) - getFlightDateMs(a))[0] || null;
}

function formatFlightShortTime(iso) {
  if (!iso) return "—";
  const s = String(iso);
  if (s.includes("T")) return `${s.slice(0, 10)} ${s.slice(11, 16)}`;
  return s.slice(0, 16);
}

function getFlightCategoryTone(cat) {
  const c = String(cat || "").toUpperCase();
  if (c === "VFR") return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
  if (c === "MVFR") return "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30";
  if (c === "IFR") return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
  if (c === "LIFR") return "bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30";
  return "bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30";
}

function buildFormsWaText(flight, docTitle, extraLabel = "") {
  const flNo = flight?.flightNo || "N/A";
  const route = flight?.dep && flight?.arr ? `${flight.dep} → ${flight.arr}` : flight?.route || "—";
  const stdStr = formatFlightShortTime(flight?.std);
  const acft = flight?.acft || "—";
  return [
    `📄 *${docTitle}*${extraLabel ? ` (${extraLabel})` : ""}`,
    `✈️ *Flight:* ${flNo}`,
    `🛫 *Route:* ${route}`,
    `🛩️ *Aircraft:* ${acft}`,
    `🕐 *STD:* ${stdStr}`,
    ``,
    `Sent via AeroOps Voice AI Assistant.`,
  ].join("\n");
}

function safeEscapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sanitizeOverrideMap(fieldsArr) {
  const out = {};
  for (const fld of Array.isArray(fieldsArr) ? fieldsArr : []) {
    if (!fld?.key) continue;
    const val = String(fld.value ?? "").replace(/[<>]/g, "").trim();
    if (val !== "") {
      out[fld.key] = val;
    }
  }
  return out;
}

function parseMaybeJsonArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function extractEntityDocs(...records) {
  const out = [];
  const seen = new Set();
  for (const rec of records) {
    if (!rec || typeof rec !== "object") continue;
    const sources = [
      ...parseMaybeJsonArray(rec.docs),
      ...parseMaybeJsonArray(rec.documents),
      ...parseMaybeJsonArray(rec.attachments),
      ...parseMaybeJsonArray(rec.certificates),
      ...parseMaybeJsonArray(rec.files),
    ];
    for (let i = 0; i < sources.length; i++) {
      const d = sources[i];
      if (!d || typeof d !== "object") continue;
      const rawUrl = String(d.url || d.fileUrl || d.dataUrl || d.link || "").trim();
      if (!rawUrl || seen.has(rawUrl)) continue;
      seen.add(rawUrl);
      out.push({
        id: d.id || `doc_${out.length}_${i}`,
        name: String(d.name || d.title || d.label || d.fileName || d.type || `Document ${out.length + 1}`).trim(),
        url: rawUrl,
        expiry: d.expiry || d.expiryDate || d.validUntil || "",
        category: d.category || d.type || "",
      });
    }
  }
  return out;
}

function normReg(v) {
  return String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

async function renderHtmlToPdfBlob(fullDoc, fileName) {
  const jspdfModule = await import("jspdf");
  const html2canvasModule = await import("html2canvas");
  const jsPDF = jspdfModule.jsPDF || jspdfModule.default;
  const html2canvas = html2canvasModule.default || html2canvasModule;

  const iframe = document.createElement("iframe");
  iframe.style.cssText =
    "position:fixed;left:-12000px;top:0;width:794px;min-height:1123px;border:0;opacity:1;visibility:visible;background:#fff;pointer-events:none;";
  document.body.appendChild(iframe);
  try {
    iframe.contentDocument.open();
    iframe.contentDocument.write(fullDoc);
    iframe.contentDocument.close();
    await new Promise((r) => setTimeout(r, 650));
    const canvas = await html2canvas(iframe.contentDocument.body, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: "#ffffff",
      logging: false,
    });
    const imgData = canvas.toDataURL("image/jpeg", 0.94);
    const pdf = new jsPDF({ orientation: "p", unit: "mm", format: "a4" });
    const pdfW = pdf.internal.pageSize.getWidth();
    const pdfH = pdf.internal.pageSize.getHeight();
    const ratio = canvas.width / canvas.height;
    const renderH = pdfW / ratio;
    if (renderH <= pdfH) {
      pdf.addImage(imgData, "JPEG", 0, 0, pdfW, renderH);
    } else {
      let y = 0;
      const totalH = renderH;
      while (y < totalH) {
        if (y > 0) pdf.addPage();
        pdf.addImage(imgData, "JPEG", 0, -y, pdfW, totalH);
        y += pdfH;
      }
    }
    return { blob: pdf.output("blob"), fileName };
  } finally {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  }
}

export function PortalVoiceAiModal({
  open,
  onClose,
  flights = [],
  setFlights,
  reloadFlights,
  fleet = [],
  camoList = [],
  crew = [],
  myCrewMember = null,
  settings = {},
  user = null,
  perms = {},
  THEME = {},
  darkMode = false,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();
  const isEn = langMode === "en";

  const canUse = Boolean(perms.canUseVoiceAi);
  const canCrew = Boolean(perms.canVoiceCrew);
  const canWeather = Boolean(perms.canVoiceWeather);
  const canDispatch = Boolean(perms.canVoiceDispatch);
  const canHandling = Boolean(perms.canVoiceHandling);
  const canFtl = Boolean(perms.canVoiceFtl);
  const canForms = Boolean(perms.canVoiceForms);
  const canFormsDownload = Boolean(perms.canVoiceFormsDownload);
  const canFormsWhatsApp = Boolean(perms.canVoiceFormsWhatsApp);
  const canPrintWithStamp = Boolean(perms.canPrintWithStamp);
  const canPrintWithoutStamp = Boolean(perms.canPrintWithoutStamp);
  const canSeeFleet = Boolean(perms.canSeeFleet);
  const canDownloadFleetDocs = Boolean(perms.canDownloadFleetDocs);
  const canSeeCrewDocs = Boolean(perms.canSeeCrew);
  const canDownloadCrewDocs = Boolean(perms.canDownloadCrewDocs);

  // Independent voice recognition language (AR / EN) so user can speak EITHER language freely
  const [voiceLang, setVoiceLang] = useState(isEn ? "en" : "ar");

  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(true);
  const [micError, setMicError] = useState("");

  // Multi-turn flight creation draft state
  const [draftFlight, setDraftFlight] = useState(null);
  const [missingFields, setMissingFields] = useState([]);
  const [savingFlight, setSavingFlight] = useState(false);

  // Multi-turn flight form filling draft state
  const [activeFormDraft, setActiveFormDraft] = useState(null);
  const [missingFormFields, setMissingFormFields] = useState([]);

  // Operational forms cache
  const [opForms, setOpForms] = useState(() => {
    try {
      return listOperationalFormsSync() || [];
    } catch {
      return [];
    }
  });
  const [busyFormKey, setBusyFormKey] = useState("");
  const [waShare, setWaShare] = useState(null);
  const [formFlightOverrides, setFormFlightOverrides] = useState({});

  const recognitionRef = useRef(null);
  const chatEndRef = useRef(null);

  useEffect(() => {
    if (!open || !canForms) return;
    fetchOperationalForms()
      .then((res) => {
        if (Array.isArray(res) && res.length > 0) setOpForms(res);
      })
      .catch(() => {});
  }, [open, canForms]);

  useEffect(() => {
    if (!open) return;
    setMessages((prev) => {
      if (prev.length > 0) return prev;
      return [
        {
          id: "welcome",
          role: "assistant",
          text: isEn
            ? "Hello! I understand voice & text commands in both English and Arabic. You can ask for flights, METAR, fill & export flight forms, or add a flight based on your permissions."
            : "مرحباً! أفهم الأوامر الصوتية والنصية بالعربية والإنجليزية معاً. يمكنك الاستعلام عن الرحلات وميتار، أو تعبئة وتجهيز وإرسال نماذج الرحلة، أو إضافة رحلة حسب صلاحياتك.",
        },
      ];
    });
  }, [open, isEn]);

  useEffect(() => {
    if (!open) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
      setInterimText("");
      try {
        window.speechSynthesis?.cancel();
      } catch {}
    }
  }, [open]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, draftFlight, activeFormDraft, isSending, interimText]);

  const speakText = useCallback(
    (txt, targetLang = null) => {
      if (!speakReplies || !txt || typeof window === "undefined" || !window.speechSynthesis) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(String(txt).slice(0, 380));
        const useEn = targetLang ? targetLang === "en" : !/[\u0600-\u06FF]/.test(String(txt));
        utter.lang = useEn ? "en-US" : "ar-SA";
        utter.rate = 1.02;
        window.speechSynthesis.speak(utter);
      } catch {}
    },
    [speakReplies]
  );

  const fleetRegs = useMemo(
    () =>
      (Array.isArray(fleet) ? fleet : [])
        .map((a) => String(a?.reg || a?.registration || a?.tail || "").trim())
        .filter(Boolean),
    [fleet]
  );

  const crewNames = useMemo(
    () =>
      (Array.isArray(crew) ? crew : [])
        .slice(0, 40)
        .map((c) => `${c?.fullName || ""}${c?.empNo ? ` (#${c.empNo})` : ""}`.trim())
        .filter(Boolean),
    [crew]
  );

  const upcomingFlightsSorted = useMemo(() => {
    const now = Date.now() - 4 * 3600 * 1000;
    return [...(Array.isArray(flights) ? flights : [])]
      .filter((f) => String(f?.status || "").toUpperCase() !== "CANCELLED")
      .sort((a, b) => {
        const aFuture = getFlightDateMs(a) >= now ? 0 : 1;
        const bFuture = getFlightDateMs(b) >= now ? 0 : 1;
        if (aFuture !== bFuture) return aFuture - bFuture;
        return getFlightDateMs(a) - getFlightDateMs(b);
      });
  }, [flights]);

  const buildFormsListForCard = useCallback(
    (formType = "all", formQuery = "") => {
      const items = [];
      const q = String(formQuery || "").toLowerCase().trim();
      const wantAll = !formType || formType === "all";

      if (wantAll || formType === "gendec") {
        items.push({
          key: "gendec",
          kind: "gendec",
          name: isEn ? "General Declaration (GD)" : "الإقرار العام للرحلة (GenDec)",
          category: "GD",
          useStamp: canPrintWithStamp && !canPrintWithoutStamp ? true : canPrintWithStamp,
          canToggleStamp: canPrintWithStamp && canPrintWithoutStamp,
          raw: null,
        });
      }

      const activeForms = (Array.isArray(opForms) ? opForms : []).filter(
        (fm) => fm && fm.enabled !== false && fm.status !== "archived"
      );
      for (const fm of activeForms) {
        const nm = getLocalizedFormName(fm, langMode) || fm.name || "Form";
        const cat = getLocalizedFormCategory(fm.category || "Operations", langMode);
        const nmLow = `${nm} ${fm.name || ""} ${fm.nameAr || ""} ${fm.category || ""}`.toLowerCase();
        let include = wantAll;
        if (!include) {
          if (formType === "journey_log" && (fm.id === JOURNEY_LOG_FORM_ID || nmLow.includes("journey") || nmLow.includes("سجل"))) {
            include = true;
          } else if (formType === "permit" && (fm.id === PERMIT_RQST_FORM_ID || nmLow.includes("permit") || nmLow.includes("تصريح"))) {
            include = true;
          } else if (formType === "crew_allowance" && (fm.id === CREW_ALLOWANCE_RECEIPT_FORM_ID || nmLow.includes("allowance") || nmLow.includes("بدل"))) {
            include = true;
          } else if (formType === "custom" && q && nmLow.includes(q)) {
            include = true;
          }
        }
        if (include) {
          items.push({
            key: `form_${fm.id}`,
            kind: "operational",
            name: nm,
            category: cat,
            raw: fm,
          });
        }
      }
      if (items.length === 0 && activeForms.length > 0) {
        for (const fm of activeForms.slice(0, 5)) {
          items.push({
            key: `form_${fm.id}`,
            kind: "operational",
            name: getLocalizedFormName(fm, langMode) || fm.name || "Form",
            category: getLocalizedFormCategory(fm.category || "Operations", langMode),
            raw: fm,
          });
        }
      }
      return items.slice(0, 8);
    },
    [opForms, isEn, langMode, canPrintWithStamp, canPrintWithoutStamp]
  );

  // Build editable field list for ANY form merged with live flight autoData
  const buildFormDraftForItem = useCallback(
    (item, flight, initialUpdates = []) => {
      if (!item || !flight) return null;
      const autoData = buildSystemAutoData({
        flight,
        selectedFlights: [flight],
        fleet,
        camoList,
        crew,
        settings,
        user,
      });

      const updateMap = new Map(
        (Array.isArray(initialUpdates) ? initialUpdates : []).map((u) => [
          String(u.key || "").toLowerCase(),
          String(u.value ?? ""),
        ])
      );

      const seen = new Set();
      const fields = [];
      const addField = (key, label, required = false, defaultVal = "") => {
        const cleanKey = String(key || "").trim();
        if (!cleanKey || seen.has(cleanKey.toLowerCase())) return;
        seen.add(cleanKey.toLowerCase());
        const autoVal = autoData?.[cleanKey] != null ? String(autoData[cleanKey]) : "";
        const spokenVal = updateMap.get(cleanKey.toLowerCase());
        const niceLabel =
          label ||
          (FORM_FIELD_LABELS[cleanKey]
            ? isEn
              ? FORM_FIELD_LABELS[cleanKey].en
              : FORM_FIELD_LABELS[cleanKey].ar
            : cleanKey);
        fields.push({
          key: cleanKey,
          label: niceLabel,
          value: spokenVal !== undefined ? spokenVal : autoVal || String(defaultVal || ""),
          required: Boolean(required),
        });
      };

      if (item.kind === "gendec") {
        addField("pax", null, true, flight?.pax || "");
        addField("cargo", null, false, flight?.cargo || "");
        addField("baggage", null, false, flight?.baggage || "");
        addField("notes", null, false, flight?.notes || "");
      } else {
        const tpl = item.raw || {};
        const isPermit =
          tpl.id === PERMIT_RQST_FORM_ID ||
          /permit|تصريح/i.test(`${tpl.name || ""} ${tpl.category || ""}`);
        const isJl =
          tpl.id === JOURNEY_LOG_FORM_ID ||
          /journey|سجل/i.test(`${tpl.name || ""} ${tpl.category || ""}`);

        // First collect actual fields defined on the template or recognized from HTML
        const rawHtml = tpl?.htmlContent || tpl?.html || "";
        const recognized = rawHtml ? recognizeHtmlTemplateFields(rawHtml) : [];
        const savedFields = Array.isArray(tpl?.fields) ? tpl.fields : [];
        const combined = [...savedFields, ...recognized];

        const skipKeys = new Set([
          "logoUrl",
          "sectorsTableHtml",
          "crewTableHtml",
          "operatorName",
          "operatorNameAr",
          "operatorCode",
          "operatorCountry",
          "address",
          "phone",
          "fax",
          "email",
          "sita",
        ]);

        for (const f of combined) {
          const k = f?.systemKey || f?.key;
          if (!k || skipKeys.has(k)) continue;
          const autoVal = autoData?.[k] != null ? String(autoData[k]).trim() : "";
          // Include empty fields and key editable fields (limit total for clean mobile UI)
          const isImportant =
            !autoVal ||
            [
              "handlingAgent",
              "entryPoint",
              "exitPoint",
              "atsRoute",
              "permitNo",
              "purpose",
              "receivingParty",
              "contactPerson",
              "preparedBy",
              "pax",
              "cargo",
              "notes",
              "permitsNotes",
              "jlRemarks",
              "blockFuel",
              "fuelUsed",
              "fuelRemaining",
              "delayCode",
            ].includes(k);
          if (isImportant && fields.length < 12) {
            addField(k, f?.label || "", !autoVal && !f?.optional);
          }
        }

        // Ensure essential domain fields are available for Permit / Journey Log even if template has minimal markers
        if (isPermit) {
          addField("handlingAgent", null, true);
          addField("purpose", null, true);
          addField("entryPoint", null, false);
          addField("exitPoint", null, false);
          addField("atsRoute", null, false);
          addField("permitNo", null, false);
          addField("receivingParty", null, false);
          addField("permitsNotes", null, false);
        } else if (isJl) {
          addField("blockFuel", null, true);
          addField("fuelUsed", null, false);
          addField("fuelRemaining", null, false);
          addField("delayCode", null, false);
          addField("jlRemarks", null, false);
        } else if (fields.length === 0) {
          addField("pax", null, false);
          addField("handlingAgent", null, false);
          addField("purpose", null, false);
          addField("notes", null, false);
        }

        // Include any extra keys the user already supplied via voice
        for (const u of Array.isArray(initialUpdates) ? initialUpdates : []) {
          if (u?.key && !seen.has(u.key.toLowerCase())) {
            addField(u.key, null, false, u.value);
          }
        }
      }

      const missing = fields
        .filter((f) => f.required && !String(f.value || "").trim())
        .map((f) => f.key);

      return {
        formKey: item.key,
        formName: item.name,
        item,
        flightId: flight.id,
        flightNo: flight.flightNo || "",
        fields,
        missing,
      };
    },
    [fleet, camoList, crew, settings, user, isEn]
  );

  const prepareOperationalFormOutput = useCallback(
    async (item, flight, overrideData = {}) => {
      const tpl = item.raw;
      const baseAutoData = buildSystemAutoData({
        flight,
        selectedFlights: [flight],
        fleet,
        camoList,
        crew,
        settings,
        user,
      });
      const autoData = { ...baseAutoData, ...(overrideData || {}) };

      const pdfUrlRaw =
        tpl?.pdfUrl || tpl?.sourceFileUrl || tpl?.attachmentUrl || tpl?.fileUrl || "";
      const isPdfOverlay = Boolean(
        pdfUrlRaw && (tpl?.format === "original" || tpl?.format === "pdf" || /\.pdf(\?|$)/i.test(pdfUrlRaw))
      );

      if (isPdfOverlay) {
        const resolvedUrl = toPreviewFileUrl(pdfUrlRaw) || pdfUrlRaw;
        const fields = Array.isArray(tpl?.fields) ? tpl.fields : [];
        const acroMappings = Array.isArray(tpl?.acroMappings) ? tpl.acroMappings : [];
        const bytes = await fillPermitPDF(resolvedUrl, fields, autoData, acroMappings, {
          autoFillDefaults: true,
        });
        const safeName = `${String(tpl?.name || "Form").replace(/[^\w\-]+/g, "_")}_${flight?.flightNo || "FL"}.pdf`;
        return { type: "pdf_bytes", bytes, fileName: safeName };
      }

      const rawHtml = tpl?.htmlContent || tpl?.html || "";
      const autoFields = recognizeHtmlTemplateFields(rawHtml || "");
      const savedFields = Array.isArray(tpl?.fields) ? tpl.fields : [];
      const effectiveFields = savedFields.length > 0 ? savedFields : autoFields;
      const filledHtml = rawHtml
        ? fillHtmlTemplate(rawHtml, effectiveFields, autoData, { highlightEmpty: false })
        : `<div style="font-family:sans-serif;padding:24px;"><h2>${safeEscapeHtml(item.name)}</h2><p>Flight: <b>${safeEscapeHtml(flight?.flightNo || "—")}</b></p><p>Route: <b>${safeEscapeHtml(flight?.dep || "—")} → ${safeEscapeHtml(flight?.arr || "—")}</b></p><p>Aircraft: <b>${safeEscapeHtml(flight?.acft || "—")}</b></p><p>STD: <b>${safeEscapeHtml(formatFlightShortTime(flight?.std))}</b></p>${Object.entries(overrideData || {}).map(([k, v]) => `<p>${safeEscapeHtml(k)}: <b>${safeEscapeHtml(v)}</b></p>`).join("")}</div>`;
      const fullDoc = buildPrintableHtmlDocument(
        filledHtml,
        `${item.name} — ${flight?.flightNo || ""}`,
        { stampUrl: "" }
      );
      const safeName = `${String(item.name || "Form").replace(/[^\w\-]+/g, "_")}_${flight?.flightNo || "FL"}.pdf`;
      return { type: "html", fullDoc, fileName: safeName };
    },
    [fleet, camoList, crew, settings, user]
  );

  const handleFormAction = useCallback(
    async (action, item, flight, forceStamp = null, overrideData = {}) => {
      if (!flight) {
        showToast(lbl("يرجى اختيار رحلة أولاً", "Please select a flight first"), "warning");
        return;
      }
      // Merge active draft overrides if this action targets the active draft form
      const mergedOverrides =
        activeFormDraft &&
        activeFormDraft.formKey === item.key &&
        String(activeFormDraft.flightId) === String(flight.id)
          ? { ...sanitizeOverrideMap(activeFormDraft.fields), ...(overrideData || {}) }
          : overrideData || {};

      // Build patched flight object for GenDec overrides (pax, cargo, baggage, notes)
      const effectiveFlight =
        item.kind === "gendec" && Object.keys(mergedOverrides).length > 0
          ? {
              ...flight,
              ...(mergedOverrides.pax !== undefined ? { pax: Number(mergedOverrides.pax) || flight.pax } : {}),
              ...(mergedOverrides.cargo !== undefined ? { cargo: Number(mergedOverrides.cargo) || flight.cargo } : {}),
              ...(mergedOverrides.baggage !== undefined ? { baggage: Number(mergedOverrides.baggage) || flight.baggage } : {}),
              ...(mergedOverrides.notes !== undefined ? { notes: mergedOverrides.notes } : {}),
            }
          : flight;

      const busyId = `${action}_${item.key}_${flight.id}`;
      setBusyFormKey(busyId);
      try {
        if (item.kind === "gendec") {
          const useStamp =
            forceStamp !== null
              ? forceStamp
              : canPrintWithStamp && !canPrintWithoutStamp
              ? true
              : Boolean(settings?.portalShowStampDefault && canPrintWithStamp);

          if (action === "view") {
            await previewGenDec(effectiveFlight, crew, settings, { showStamp: useStamp });
          } else if (action === "download") {
            if (!canFormsDownload) {
              showToast(lbl("لا تملك صلاحية تحميل النماذج", "No permission to download forms"), "warning");
              return;
            }
            await downloadGenDec(effectiveFlight, crew, settings, { showStamp: useStamp });
          } else if (action === "whatsapp") {
            if (!canFormsWhatsApp) {
              showToast(lbl("لا تملك صلاحية إرسال النماذج عبر واتساب", "No permission to send forms via WhatsApp"), "warning");
              return;
            }
            const stampText = useStamp ? lbl("بالختم", "Stamped") : lbl("بدون ختم", "No Stamp");
            setWaShare({
              title: `General Declaration (GD) · ${stampText}`,
              subtitle: effectiveFlight.flightNo || "",
              message: buildFormsWaText(effectiveFlight, "General Declaration (GD)", useStamp ? "Stamped" : "No Stamp"),
              pdfFile: null,
              pdfFileName: "",
              generating: true,
              onDownload: () => downloadGenDec(effectiveFlight, crew, settings, { showStamp: useStamp }),
            });
            try {
              const { blob, fileName } = await buildGenDecPdfBlob(effectiveFlight, crew, settings, {
                showStamp: useStamp,
              });
              const pdfFile = new File([blob], fileName, { type: "application/pdf" });
              setWaShare((prev) =>
                prev ? { ...prev, pdfFile, pdfFileName: fileName, generating: false } : prev
              );
            } catch {
              setWaShare((prev) => (prev ? { ...prev, generating: false } : prev));
            }
          }
          return;
        }

        // Operational Form (HTML or PDF Overlay) with voice/manual overrides injected!
        const out = await prepareOperationalFormOutput(item, effectiveFlight, mergedOverrides);
        if (action === "view") {
          if (out.type === "pdf_bytes") {
            const blob = new Blob([out.bytes], { type: "application/pdf" });
            const url = URL.createObjectURL(blob);
            openPreviewModal({
              title: `${item.name} — ${effectiveFlight.flightNo || ""}`,
              blobUrl: url,
              fileName: out.fileName,
            });
          } else {
            openPreviewModal({
              title: `${item.name} — ${effectiveFlight.flightNo || ""}`,
              html: out.fullDoc,
              fileName: out.fileName,
            });
          }
        } else if (action === "download") {
          if (!canFormsDownload) {
            showToast(lbl("لا تملك صلاحية تحميل النماذج", "No permission to download forms"), "warning");
            return;
          }
          if (out.type === "pdf_bytes") {
            downloadPDF(out.bytes, out.fileName);
          } else {
            const { blob, fileName } = await renderHtmlToPdfBlob(out.fullDoc, out.fileName);
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 4000);
          }
          showToast(lbl("تم تجهيز وتحميل النموذج", "Form downloaded"), "success");
        } else if (action === "whatsapp") {
          if (!canFormsWhatsApp) {
            showToast(lbl("لا تملك صلاحية إرسال النماذج عبر واتساب", "No permission to send forms via WhatsApp"), "warning");
            return;
          }
          setWaShare({
            title: item.name,
            subtitle: effectiveFlight.flightNo || "",
            message: buildFormsWaText(effectiveFlight, item.name, item.category),
            pdfFile: null,
            pdfFileName: "",
            generating: true,
            onDownload: () => handleFormAction("download", item, effectiveFlight, forceStamp, mergedOverrides),
          });
          try {
            let blob;
            if (out.type === "pdf_bytes") {
              blob = new Blob([out.bytes], { type: "application/pdf" });
            } else {
              const built = await renderHtmlToPdfBlob(out.fullDoc, out.fileName);
              blob = built.blob;
            }
            const pdfFile = new File([blob], out.fileName, { type: "application/pdf" });
            setWaShare((prev) =>
              prev ? { ...prev, pdfFile, pdfFileName: out.fileName, generating: false } : prev
            );
          } catch {
            setWaShare((prev) => (prev ? { ...prev, generating: false } : prev));
          }
        }
      } catch (err) {
        console.error("[VoiceAI FormAction]", err);
        showToast(
          lbl("تعذر تجهيز النموذج حالياً", "Could not generate the form"),
          "error"
        );
      } finally {
        setBusyFormKey("");
      }
    },
    [
      activeFormDraft,
      lbl,
      canPrintWithStamp,
      canPrintWithoutStamp,
      canFormsDownload,
      canFormsWhatsApp,
      crew,
      settings,
      prepareOperationalFormOutput,
    ]
  );

  const handleShareStoredDocWhatsApp = useCallback(
    async (doc, contextTitle = "") => {
      if (!canFormsWhatsApp) {
        showToast(
          lbl("لا تملك صلاحية الإرسال عبر واتساب", "No permission to send via WhatsApp"),
          "warning"
        );
        return;
      }
      const docUrl = toPreviewFileUrl(doc.url, doc.name) || doc.url;
      const isHttp = /^https?:\/\//i.test(docUrl);
      const msgLines = [
        `📄 *${doc.name}*`,
        contextTitle ? `ℹ️ ${contextTitle}` : "",
        doc.expiry ? `📅 *Expiry:* ${String(doc.expiry).slice(0, 10)}` : "",
        isHttp ? `🔗 ${docUrl}` : "",
        ``,
        `Sent via AeroOps Voice AI Assistant.`,
      ].filter(Boolean);
      setWaShare({
        title: doc.name,
        subtitle: contextTitle,
        message: msgLines.join("\n"),
        pdfFile: null,
        pdfFileName: doc.name,
        generating: false,
        onDownload: () => {
          const a = document.createElement("a");
          a.href = docUrl;
          a.download = doc.name || "document";
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          document.body.appendChild(a);
          a.click();
          a.remove();
        },
      });
    },
    [canFormsWhatsApp, lbl]
  );

  const handlePreviewStoredDoc = useCallback((doc, contextTitle = "") => {
    const resolved = toPreviewFileUrl(doc.url, doc.name) || doc.url;
    openPreviewModal({
      title: contextTitle ? `${doc.name} — ${contextTitle}` : doc.name,
      blobUrl: resolved,
      fileName: doc.name,
    });
  }, []);

  const startFillingForm = useCallback(
    (item, flight) => {
      if (!canForms || !item || !flight) return;
      const draft = buildFormDraftForItem(item, flight);
      if (!draft) return;
      setActiveFormDraft(draft);
      setMissingFormFields(draft.missing);
      const missingNames = draft.fields
        .filter((f) => f.required && !String(f.value || "").trim())
        .map((f) => f.label);
      const msg =
        missingNames.length > 0
          ? voiceLang === "en"
            ? `Opened ${item.name} for flight ${flight.flightNo}. Missing fields: ${missingNames.join(", ")}. Please say or type them to fill the form.`
            : `تم فتح نموذج «${item.name}» للرحلة ${flight.flightNo}. الحقول الناقصة هي: ${missingNames.join("، ")}. تفضل بقولها أو كتابتها لتعبئتها.`
          : voiceLang === "en"
          ? `${item.name} for flight ${flight.flightNo} is already complete and ready to view, download, or send on WhatsApp.`
          : `نموذج «${item.name}» للرحلة ${flight.flightNo} مكتمل وجاهز للعرض أو التحميل أو الإرسال عبر واتساب.`;
      setMessages((prev) => [
        ...prev,
        { id: `fd_${Date.now()}`, role: "assistant", text: msg },
      ]);
      speakText(msg, voiceLang);
    },
    [canForms, buildFormDraftForItem, voiceLang, speakText]
  );

  const sendCommand = useCallback(
    async (rawText) => {
      const text = String(rawText || "").trim();
      if (!text || isSending || !canUse) return;

      setInputText("");
      setInterimText("");
      setMicError("");
      const userMsg = { id: `u_${Date.now()}`, role: "user", text };
      setMessages((prev) => [...prev, userMsg]);
      setIsSending(true);

      try {
        const res = await fetch("/api/ai/voice-assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            lang: voiceLang,
            draftFlight: draftFlight || undefined,
            activeFormDraft: activeFormDraft
              ? {
                  formKey: activeFormDraft.formKey,
                  formName: activeFormDraft.formName,
                  flightId: activeFormDraft.flightId,
                  flightNo: activeFormDraft.flightNo,
                  fields: activeFormDraft.fields,
                }
              : undefined,
            conversation: messages
              .slice(-6)
              .map((m) => ({ role: m.role, text: m.text })),
            permissions: {
              canUse,
              canCrew,
              canWeather,
              canDispatch,
              canHandling,
              canFtl,
              canForms,
              canFormsDownload,
              canFormsWhatsApp,
              canSeeFleet,
              canSeeCrewDocs,
            },
            contextSummary: {
              today: new Date().toISOString().slice(0, 10),
              userName: user?.fullName || user?.username || "",
              userRole: user?.role || "",
              fleetRegs,
              crewNames,
              upcomingFlights: upcomingFlightsSorted.slice(0, 12).map((f) => ({
                id: f.id,
                flightNo: f.flightNo,
                dep: f.dep,
                arr: f.arr,
                std: f.std,
                sta: f.sta,
                acft: f.acft,
                status: f.status,
              })),
              availableForms: opForms
                .filter((fm) => fm && fm.enabled !== false)
                .slice(0, 20)
                .map((fm) => ({
                  id: fm.id,
                  name: getLocalizedFormName(fm, langMode) || fm.name,
                  category: fm.category || "Operations",
                })),
            },
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.ok) {
          const errMsg =
            data?.error ||
            lbl("تعذر الاتصال بمساعد الذكاء الاصطناعي حالياً.", "Unable to reach Voice AI Assistant right now.");
          setMessages((prev) => [
            ...prev,
            { id: `e_${Date.now()}`, role: "assistant", text: errMsg, isError: true },
          ]);
          alertWarning();
          return;
        }

        const aiMsg = {
          id: `a_${Date.now()}`,
          role: "assistant",
          text: data.reply || "",
          intent: data.intent,
          card: null,
        };

        if (data.intent === "query_metar" || data.intent === "query_airport") {
          let icao = data.airportCode || "";
          if (!icao) {
            const nextFl = matchFlight(upcomingFlightsSorted, data.flightNo);
            icao = nextFl?.dep || "";
          }
          if (icao && canWeather) {
            try {
              const wxRes = await fetch(`/api/airport-intel/${encodeURIComponent(icao)}`);
              const wxData = await wxRes.json();
              if (wxData) {
                aiMsg.card = { type: "metar", icao, data: wxData };
              }
            } catch {
              aiMsg.card = { type: "metar_error", icao };
            }
          }
        } else if (data.intent === "query_flight" && canCrew) {
          const fl = matchFlight(upcomingFlightsSorted, data.flightNo);
          if (fl) {
            aiMsg.card = { type: "flight", flight: fl };
          }
        } else if (data.intent === "query_handling" && canHandling) {
          const fl = matchFlight(upcomingFlightsSorted, data.flightNo);
          if (fl) {
            aiMsg.card = { type: "handling", flight: fl };
          }
        } else if (data.intent === "query_ftl" && canFtl) {
          if (myCrewMember?.id) {
            const summary = getCrewCumulativeSummary(
              myCrewMember.id,
              new Date().toISOString().slice(0, 10),
              flights,
              { settings, crewMember: myCrewMember, crewList: crew }
            );
            aiMsg.card = { type: "ftl", summary, crewName: myCrewMember.fullName };
          }
        } else if (data.intent === "query_forms" && canForms) {
          const fl = matchFlight(upcomingFlightsSorted, data.flightNo);
          const formsList = buildFormsListForCard(data.formType || "all", data.formQuery || "");
          aiMsg.card = {
            type: "forms",
            flightId: fl?.id || "",
            flightNo: data.flightNo || fl?.flightNo || "",
            formType: data.formType || "all",
            formAction: data.formAction || "list",
            forms: formsList,
          };
          if (
            fl &&
            formsList.length === 1 &&
            (data.formAction === "view" ||
              (data.formAction === "download" && canFormsDownload) ||
              (data.formAction === "whatsapp" && canFormsWhatsApp))
          ) {
            setTimeout(() => {
              handleFormAction(data.formAction, formsList[0], fl);
            }, 350);
          }
        } else if (data.intent === "fill_form" && canForms) {
          const updates = Array.isArray(data.formFieldUpdates) ? data.formFieldUpdates : [];
          let targetDraft = activeFormDraft;
          const requestedFlight = matchFlight(
            upcomingFlightsSorted,
            data.flightNo || targetDraft?.flightNo
          );

          // If user requested a specific new form or no form draft exists yet, initialize it
          const requestedForms =
            data.formType || data.formQuery
              ? buildFormsListForCard(data.formType || "all", data.formQuery || "")
              : [];
          const shouldSwitch =
            !targetDraft ||
            (requestedForms.length > 0 &&
              data.formType &&
              data.formType !== "all" &&
              requestedForms[0].key !== targetDraft.formKey);

          if (shouldSwitch && requestedFlight) {
            const pickItem = requestedForms[0] || buildFormsListForCard("permit", "")[0] || buildFormsListForCard("all", "")[0];
            if (pickItem) {
              targetDraft = buildFormDraftForItem(pickItem, requestedFlight, updates);
            }
          } else if (targetDraft) {
            const updateMap = new Map(
              updates.map((u) => [String(u.key).toLowerCase(), String(u.value ?? "")])
            );
            const nextFields = [...targetDraft.fields].map((f) => {
              const nv = updateMap.get(f.key.toLowerCase());
              return nv !== undefined ? { ...f, value: nv } : f;
            });
            for (const u of updates) {
              if (!nextFields.some((f) => f.key.toLowerCase() === u.key.toLowerCase())) {
                const labelObj = FORM_FIELD_LABELS[u.key];
                nextFields.push({
                  key: u.key,
                  label: labelObj ? (data.replyLang === "en" ? labelObj.en : labelObj.ar) : u.key,
                  value: u.value,
                  required: false,
                });
              }
            }
            const nextMissing = nextFields
              .filter((f) => f.required && !String(f.value || "").trim())
              .map((f) => f.key);
            targetDraft = { ...targetDraft, fields: nextFields, missing: nextMissing };
          }

          if (targetDraft) {
            setActiveFormDraft(targetDraft);
            setMissingFormFields(targetDraft.missing || []);
            if ((targetDraft.missing || []).length === 0) {
              alertSuccess();
              // If user also requested immediate view/download/whatsapp once ready
              const flObj =
                upcomingFlightsSorted.find((f) => String(f.id) === String(targetDraft.flightId)) ||
                requestedFlight;
              if (
                flObj &&
                (data.formAction === "view" ||
                  (data.formAction === "download" && canFormsDownload) ||
                  (data.formAction === "whatsapp" && canFormsWhatsApp))
              ) {
                const overrideData = sanitizeOverrideMap(targetDraft.fields);
                setTimeout(() => {
                  handleFormAction(data.formAction, targetDraft.item, flObj, null, overrideData);
                }, 350);
              }
            }
          }
        } else if (data.intent === "query_fleet_docs" && canSeeFleet) {
          const qReg = normReg(data.aircraftReg);
          const fleetArr = Array.isArray(fleet) ? fleet : [];
          const camoArr = Array.isArray(camoList) ? camoList : [];
          let targetAc = null;
          if (qReg) {
            targetAc =
              fleetArr.find((a) => normReg(a?.reg || a?.registration || a?.tail) === qReg) ||
              fleetArr.find((a) => normReg(a?.reg || a?.registration || a?.tail).includes(qReg));
          }
          if (!targetAc) {
            const nextFl = matchFlight(upcomingFlightsSorted, data.flightNo);
            const flReg = normReg(nextFl?.acft);
            if (flReg) {
              targetAc = fleetArr.find((a) => normReg(a?.reg || a?.registration || a?.tail) === flReg);
            }
          }
          if (!targetAc && fleetArr.length > 0) targetAc = fleetArr[0];
          if (targetAc) {
            const regKey = normReg(targetAc?.reg || targetAc?.registration || targetAc?.tail);
            const camoItem = camoArr.find((c) => normReg(c?.reg || c?.registration) === regKey);
            const docs = extractEntityDocs(targetAc, camoItem);
            aiMsg.card = {
              type: "fleet_docs",
              aircraft: targetAc,
              camoItem: camoItem || null,
              docs,
            };
          }
        } else if (data.intent === "query_crew_docs" && canSeeCrewDocs) {
          const qName = String(data.crewName || "").toLowerCase().trim();
          const crewArr = Array.isArray(crew) ? crew : [];
          let targetCrew = null;
          if (qName) {
            targetCrew = crewArr.find(
              (c) =>
                String(c?.fullName || "").toLowerCase().includes(qName) ||
                String(c?.empNo || "").toLowerCase() === qName
            );
          }
          if (!targetCrew) targetCrew = myCrewMember || crewArr[0] || null;
          if (targetCrew) {
            const docs = extractEntityDocs(targetCrew);
            aiMsg.card = {
              type: "crew_docs",
              member: targetCrew,
              docs,
            };
          }
        } else if (data.intent === "create_flight" && canDispatch) {
          const nextDraft = { ...EMPTY_DRAFT, ...(data.flightDraft || {}) };
          setDraftFlight(nextDraft);
          setMissingFields(Array.isArray(data.missingFields) ? data.missingFields : []);
          if (data.readyToCreate) {
            alertSuccess();
          }
        } else if (data.intent === "denied") {
          alertWarning();
        }

        setMessages((prev) => [...prev, aiMsg]);
        speakText(aiMsg.text, data.replyLang || voiceLang);
      } catch (err) {
        console.error("[VoiceAI]", err);
        setMessages((prev) => [
          ...prev,
          {
            id: `e_${Date.now()}`,
            role: "assistant",
            text: lbl("حدث خطأ في الشبكة أثناء تنفيذ الأمر.", "Network error while processing voice command."),
            isError: true,
          },
        ]);
      } finally {
        setIsSending(false);
      }
    },
    [
      isSending,
      canUse,
      voiceLang,
      draftFlight,
      activeFormDraft,
      messages,
      canCrew,
      canWeather,
      canDispatch,
      canHandling,
      canFtl,
      canForms,
      canFormsDownload,
      canFormsWhatsApp,
      canSeeFleet,
      canSeeCrewDocs,
      user,
      fleetRegs,
      crewNames,
      fleet,
      camoList,
      upcomingFlightsSorted,
      opForms,
      langMode,
      lbl,
      myCrewMember,
      flights,
      settings,
      crew,
      buildFormsListForCard,
      buildFormDraftForItem,
      handleFormAction,
      speakText,
    ]
  );

  const toggleListening = () => {
    setMicError("");
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
      return;
    }

    const SpeechRec =
      typeof window !== "undefined"
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : null;

    if (!SpeechRec) {
      setMicError(
        lbl(
          "المتصفح الحالي لا يدعم الإدخال الصوتي المباشر — يمكنك الكتابة في الحقل بالأسفل.",
          "Your browser does not support Speech Recognition — please type your command below."
        )
      );
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = voiceLang === "en" ? "en-US" : "ar-SA";
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      let finalTranscript = "";
      recognition.onstart = () => {
        setIsListening(true);
        setInterimText("");
      };
      recognition.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) {
            finalTranscript += piece + " ";
          } else {
            interim += piece;
          }
        }
        setInterimText((finalTranscript + interim).trim());
      };
      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setMicError(
            lbl(
              "تم رفض إذن الميكروفون. فعّل إذن الميكروفون أو اكتب الأمر يدوياً.",
              "Microphone permission denied. Allow mic access or type below."
            )
          );
        } else if (event.error !== "no-speech" && event.error !== "aborted") {
          setMicError(
            lbl("تعذر التقاط الصوت، حاول مرة أخرى أو اكتب الأمر.", "Could not capture audio. Try again or type below.")
          );
        }
      };
      recognition.onend = () => {
        setIsListening(false);
        const captured = finalTranscript.trim();
        setInterimText("");
        if (captured) {
          sendCommand(captured);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setMicError(
        lbl("تعذر تشغيل الميكروفون على هذا الجهاز.", "Could not start microphone on this device.")
      );
    }
  };

  const handleSaveDraftFlight = async () => {
    if (!draftFlight || !canDispatch || savingFlight) return;
    const missing = REQUIRED_DRAFT_KEYS.filter((k) => !String(draftFlight[k] || "").trim());
    setMissingFields(missing);
    if (missing.length > 0) {
      alertWarning();
      showToast(
        lbl(
          `توجد بيانات ناقصة: ${missing.map((k) => FIELD_LABELS[k]?.ar || k).join("، ")}`,
          `Missing required fields: ${missing.map((k) => FIELD_LABELS[k]?.en || k).join(", ")}`
        ),
        "warning"
      );
      return;
    }

    setSavingFlight(true);
    try {
      const stdIso = toIsoDateTime(draftFlight.date, draftFlight.std);
      let staIso = "";
      if (draftFlight.sta) {
        staIso = toIsoDateTime(draftFlight.date, draftFlight.sta);
        if (staIso < stdIso) {
          const d = new Date(`${draftFlight.date}T00:00:00Z`);
          d.setUTCDate(d.getUTCDate() + 1);
          staIso = toIsoDateTime(d.toISOString().slice(0, 10), draftFlight.sta);
        }
      }

      const payload = {
        flightNo: String(draftFlight.flightNo).toUpperCase().trim(),
        dep: String(draftFlight.dep).toUpperCase().trim(),
        arr: String(draftFlight.arr).toUpperCase().trim(),
        std: stdIso,
        sta: staIso,
        acft: String(draftFlight.acft).toUpperCase().trim(),
        status: draftFlight.status || "SCHEDULED",
        flightNature: draftFlight.flightNature || "commercial",
        pax: Math.max(0, Math.min(600, Number(draftFlight.pax) || 0)),
        notes: String(draftFlight.notes || "").trim(),
        route: `${String(draftFlight.dep).toUpperCase()}/${String(draftFlight.arr).toUpperCase()}`,
        crewSlots: [],
      };

      const res = await flightsAPI.create(payload);
      const created = { ...payload, id: res?.id || `fl_${Date.now()}` };
      setFlights?.((prev) => [...(Array.isArray(prev) ? prev : []), created]);
      if (typeof reloadFlights === "function") {
        reloadFlights().catch(() => {});
      }

      alertSuccess();
      showToast(
        lbl(`تمت إضافة الرحلة ${created.flightNo} بنجاح`, `Flight ${created.flightNo} created successfully`),
        "success"
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `saved_${Date.now()}`,
          role: "assistant",
          text: lbl(
            `✅ تم حفظ الرحلة ${created.flightNo} (${created.dep} → ${created.arr}) بنجاح في جدول الرحلات.`,
            `✅ Flight ${created.flightNo} (${created.dep} → ${created.arr}) saved to the schedule.`
          ),
          card: { type: "flight", flight: created },
        },
      ]);
      setDraftFlight(null);
      setMissingFields([]);
    } catch (err) {
      console.error("[VoiceAI create flight]", err);
      showToast(
        err?.message || lbl("فشل حفظ الرحلة الجديدة", "Failed to save new flight"),
        "error"
      );
    } finally {
      setSavingFlight(false);
    }
  };

  if (!open) return null;

  const deptBadges = [
    canCrew && { k: "crew", ar: "الطاقم والرحلات", en: "Crew & Flights" },
    canWeather && { k: "wx", ar: "الطقس METAR", en: "Weather METAR" },
    canForms && { k: "forms", ar: "نماذج وتعبئة", en: "Forms & Fill" },
    canSeeFleet && { k: "fleet", ar: "مستندات الأسطول", en: "Fleet Docs" },
    canSeeCrewDocs && { k: "cdocs", ar: "مستندات الأطقم", en: "Crew Docs" },
    canDispatch && { k: "dispatch", ar: "الترحيل الجوي (+رحلة)", en: "Dispatch (+Flight)" },
    canHandling && { k: "handling", ar: "الخدمات الأرضية", en: "Handling" },
    canFtl && { k: "ftl", ar: "حدود FTL", en: "FTL" },
  ].filter(Boolean);

  const quickChips = [
    canCrew && { ar: "معلومات رحلتي القادمة", en: "My next flight details" },
    canWeather && { ar: "ميتار HLLT", en: "METAR HLLT" },
    canForms && { ar: "أخرج نماذج الرحلة القادمة", en: "Show forms for next flight" },
    canForms && { ar: "عبّي نموذج التصريح للرحلة القادمة", en: "Fill permit form for next flight" },
    canSeeFleet && { ar: "مستندات وشهادات الطائرة", en: "Aircraft documents & certs" },
    canSeeCrewDocs && { ar: "مستنداتي وشهادات الطاقم", en: "Crew documents & certs" },
    canForms && canFormsWhatsApp && { ar: "أرسل الجي دي على الواتس", en: "Send GenDec on WhatsApp" },
    canHandling && { ar: "حالة الخدمات الأرضية للرحلة", en: "Ground handling status" },
    canFtl && { ar: "ملخص ساعاتي وحدود FTL", en: "My FTL summary" },
    canDispatch && { ar: "أضف رحلة من HLLM إلى LTFM غداً الساعة 10", en: "Add flight HLLM to LTFM tomorrow 10:00" },
  ].filter(Boolean);

  const bgSurface = darkMode ? "bg-slate-900 border-slate-700/70 text-slate-100" : "bg-white border-slate-200 text-slate-900";
  const subSurface = darkMode ? "bg-slate-800/80 border-slate-700/60" : "bg-slate-50 border-slate-200";

  const activeFormFlight = activeFormDraft
    ? upcomingFlightsSorted.find((f) => String(f.id) === String(activeFormDraft.flightId)) ||
      matchFlight(upcomingFlightsSorted, activeFormDraft.flightNo)
    : null;

  return (
    <>
      <div
        className="fixed inset-0 z-[10050] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
      >
        <div
          dir={isEn ? "ltr" : "rtl"}
          className={`w-full sm:max-w-2xl h-[92vh] sm:h-[85vh] flex flex-col rounded-t-3xl sm:rounded-3xl border shadow-2xl overflow-hidden ${bgSurface}`}
        >
          {/* Header */}
          <div
            className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
            style={{
              borderColor: darkMode ? "rgba(148,163,184,0.2)" : "rgba(148,163,184,0.3)",
              background: darkMode
                ? "linear-gradient(135deg, rgba(14,116,144,0.22), rgba(15,23,42,0.95))"
                : "linear-gradient(135deg, rgba(14,165,233,0.10), rgba(255,255,255,0.98))",
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shadow-md shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${THEME?.accent || "#0284c7"}, #0f766e)`,
                }}
              >
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold truncate">
                  {lbl("المساعد الصوتي الذكي", "Voice AI Assistant")}
                </h2>
                <p className="text-[11px] opacity-70 truncate">
                  {lbl(
                    "عربي / English · تعبئة النماذج والأوامر حسب القسم",
                    "Arabic / English · Form filling & commands by role"
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSpeakReplies((v) => {
                    if (v) {
                      try {
                        window.speechSynthesis?.cancel();
                      } catch {}
                    }
                    return !v;
                  });
                }}
                className={`p-2 rounded-xl border transition-colors ${subSurface}`}
                title={
                  speakReplies
                    ? lbl("إيقاف قراءة الردود صوتياً", "Mute spoken replies")
                    : lbl("تفعيل قراءة الردود صوتياً", "Enable spoken replies")
                }
              >
                {speakReplies ? (
                  <Volume2 className="w-4 h-4 text-sky-500" />
                ) : (
                  <VolumeX className="w-4 h-4 opacity-50" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMessages([
                    {
                      id: `reset_${Date.now()}`,
                      role: "assistant",
                      text: voiceLang === "en"
                        ? "New conversation started. Speak or type in English or Arabic."
                        : "تم بدء محادثة جديدة. تحدث أو اكتب بالعربية أو الإنجليزية.",
                    },
                  ]);
                  setDraftFlight(null);
                  setMissingFields([]);
                  setActiveFormDraft(null);
                  setMissingFormFields([]);
                  setMicError("");
                }}
                className={`p-2 rounded-xl border transition-colors ${subSurface}`}
                title={lbl("محادثة جديدة", "New conversation")}
              >
                <RotateCcw className="w-4 h-4 opacity-70" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className={`p-2 rounded-xl border transition-colors ${subSurface}`}
                aria-label={lbl("إغلاق", "Close")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Enabled Department Badges */}
          <div className={`px-3 py-2 border-b flex items-center gap-1.5 overflow-x-auto shrink-0 ${subSurface}`}>
            <span className="text-[10px] font-bold opacity-60 shrink-0">
              {lbl("صلاحياتك:", "Access:")}
            </span>
            {deptBadges.length > 0 ? (
              deptBadges.map((b) => (
                <span
                  key={b.k}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/12 text-sky-600 dark:text-sky-300 border border-sky-500/25 shrink-0 whitespace-nowrap"
                >
                  {isEn ? b.en : b.ar}
                </span>
              ))
            ) : (
              <span className="text-[10px] font-bold text-amber-500">
                {lbl("لا توجد صلاحيات أقسام مفعلة", "No department permissions enabled")}
              </span>
            )}
          </div>

          {/* Conversation Body */}
          <div className="flex-1 overflow-y-auto px-3 sm:px-4 py-3 space-y-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                } gap-2`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed shadow-sm ${
                    msg.role === "user"
                      ? "bg-sky-600 text-white rounded-ee-sm"
                      : msg.isError
                      ? "bg-rose-500/10 text-rose-600 dark:text-rose-300 border border-rose-500/30 rounded-es-sm"
                      : msg.intent === "denied"
                      ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 rounded-es-sm"
                      : `${subSurface} border rounded-es-sm`
                  }`}
                >
                  {msg.intent === "denied" && (
                    <div className="flex items-center gap-1.5 text-[11px] font-bold mb-1 opacity-90">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      {lbl("مقيد حسب الصلاحيات", "Restricted by Permissions")}
                    </div>
                  )}
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                </div>

                {/* ── LIVE METAR / AIRPORT CARD ── */}
                {msg.card?.type === "metar" && msg.card.data && (
                  <div className={`w-full max-w-[95%] rounded-2xl border p-3 space-y-2 ${subSurface}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Cloud className="w-4 h-4 text-sky-500 shrink-0" />
                        <span className="font-extrabold font-mono text-sm">
                          {msg.card.icao}
                        </span>
                        <span className="text-xs opacity-70 truncate">
                          {msg.card.data?.airport?.name || msg.card.data?.metar?.name || ""}
                        </span>
                      </div>
                      {msg.card.data?.metar?.fltCat && (
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${getFlightCategoryTone(
                            msg.card.data.metar.fltCat
                          )}`}
                        >
                          {msg.card.data.metar.fltCat}
                        </span>
                      )}
                    </div>
                    {msg.card.data?.metar?.rawOb ? (
                      <>
                        <div className="font-mono text-[11px] leading-relaxed p-2 rounded-xl bg-slate-950/90 text-emerald-300 break-all" dir="ltr">
                          {msg.card.data.metar.rawOb}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                          <div className="flex items-center gap-1.5">
                            <Wind className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                            <span dir="ltr">{msg.card.data.metar.windStr || "—"}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Eye className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                            <span dir="ltr">{msg.card.data.metar.visib ?? "—"}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Thermometer className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span dir="ltr">
                              {msg.card.data.metar.temp != null
                                ? `${msg.card.data.metar.temp}°C`
                                : "—"}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Gauge className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            <span dir="ltr">
                              {msg.card.data.metar.altim != null
                                ? `${msg.card.data.metar.altim} hPa`
                                : "—"}
                            </span>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="text-xs opacity-70">
                        {lbl("لا يوجد تقرير METAR مباشر متاح حالياً لهذا المطار.", "No live METAR available right now for this airport.")}
                      </div>
                    )}
                  </div>
                )}

                {/* ── LIVE FLIGHT CARD (+ ATTACHED DOCS / QUICK FORMS) ── */}
                {msg.card?.type === "flight" && msg.card.flight && (() => {
                  const fl = msg.card.flight;
                  const flDocs = extractEntityDocs(fl);
                  return (
                    <div className={`w-full max-w-[95%] rounded-2xl border p-3 space-y-2 ${subSurface}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Plane className="w-4 h-4 text-sky-500" />
                          <span className="font-extrabold font-mono text-sm">
                            {fl.flightNo || "—"}
                          </span>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-300">
                          {fl.status || "SCHEDULED"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 text-xs sm:text-sm font-mono font-bold" dir="ltr">
                        <span>{fl.dep || "—"}</span>
                        <span className="flex-1 h-px bg-sky-500/35" />
                        <span className="text-[11px] font-sans opacity-75">
                          {fl.acft || "—"}
                        </span>
                        <span className="flex-1 h-px bg-sky-500/35" />
                        <span>{fl.arr || "—"}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] opacity-80">
                        <span>STD: <b className="font-mono" dir="ltr">{formatFlightShortTime(fl.std)}</b></span>
                        {fl.sta && (
                          <span>STA: <b className="font-mono" dir="ltr">{formatFlightShortTime(fl.sta)}</b></span>
                        )}
                        {fl.pax > 0 && (
                          <span>PAX: <b>{fl.pax}</b></span>
                        )}
                      </div>

                      {flDocs.length > 0 && (
                        <div className="pt-2 border-t border-slate-500/20 space-y-1">
                          <div className="text-[10px] font-bold opacity-70">
                            {lbl("مستندات الرحلة المرفقة", "Attached Flight Documents")}
                          </div>
                          {flDocs.map((doc) => {
                            const href = toPreviewFileUrl(doc.url, doc.name) || doc.url;
                            return (
                              <div
                                key={doc.id}
                                className={`flex items-center justify-between gap-2 p-1.5 rounded-lg border text-[11px] ${
                                  darkMode ? "bg-slate-900/70 border-slate-700" : "bg-white border-slate-200"
                                }`}
                              >
                                <span className="font-semibold truncate flex-1">{doc.name}</span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handlePreviewStoredDoc(doc, fl.flightNo)}
                                    className="p-1 rounded-md bg-sky-500/15 text-sky-600 dark:text-sky-300"
                                    title={lbl("عرض", "View")}
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  {canFormsDownload && (
                                    <a
                                      href={href}
                                      download={doc.name}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-1 rounded-md bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"
                                      title={lbl("تحميل", "Download")}
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                  {canFormsWhatsApp && (
                                    <button
                                      type="button"
                                      onClick={() => handleShareStoredDocWhatsApp(doc, fl.flightNo)}
                                      className="p-1 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                                      title={lbl("واتساب", "WhatsApp")}
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* ── LIVE FLEET / AIRCRAFT INFO & DOCUMENTS CARD ── */}
                {msg.card?.type === "fleet_docs" && msg.card.aircraft && (() => {
                  const ac = msg.card.aircraft;
                  const camo = msg.card.camoItem;
                  const docs = msg.card.docs || [];
                  const reg = ac.reg || ac.registration || ac.tail || "—";
                  const certs = [
                    { label: "COA", d: ac.coaExpiry || camo?.coaExpiry },
                    { label: "INS", d: ac.insuranceExpiry || camo?.insuranceExpiry },
                    { label: "NOISE", d: ac.noiseCertExpiry || camo?.noiseCertExpiry },
                    { label: "ARC", d: camo?.nextCheckDate },
                  ].filter((x) => x.d);
                  return (
                    <div className={`w-full max-w-[98%] rounded-2xl border p-3 space-y-2 ${subSurface}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Plane className="w-4 h-4 text-emerald-500" />
                          <span className="font-extrabold font-mono text-sm">{reg}</span>
                          {ac.type && <span className="text-[11px] opacity-70">{ac.type}</span>}
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                          {ac.status || "AIRWORTHY"}
                        </span>
                      </div>

                      {certs.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                          {certs.map((c) => (
                            <span
                              key={c.label}
                              className={`px-2 py-0.5 rounded-lg border ${
                                darkMode ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200"
                              }`}
                            >
                              <b>{c.label}:</b> {String(c.d).slice(0, 10)}
                            </span>
                          ))}
                        </div>
                      )}

                      {docs.length === 0 ? (
                        <div className="text-[11px] opacity-70">
                          {lbl("لا توجد مستندات مرفوعة لهذه الطائرة حالياً.", "No documents uploaded for this aircraft yet.")}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {docs.map((doc) => {
                            const href = toPreviewFileUrl(doc.url, doc.name) || doc.url;
                            return (
                              <div
                                key={doc.id}
                                className={`flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl border text-xs ${
                                  darkMode ? "bg-slate-900/70 border-slate-700" : "bg-white border-slate-200"
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="font-bold truncate">{doc.name}</div>
                                  {doc.expiry && (
                                    <div className="text-[10px] font-mono opacity-65">
                                      {String(doc.expiry).slice(0, 10)}
                                    </div>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handlePreviewStoredDoc(doc, reg)}
                                    className="px-2 py-1 rounded-lg text-[11px] font-bold bg-sky-500/12 text-sky-600 dark:text-sky-300 flex items-center gap-1"
                                  >
                                    <Eye className="w-3 h-3" />
                                    {lbl("عرض", "View")}
                                  </button>
                                  {canDownloadFleetDocs && (
                                    <a
                                      href={href}
                                      download={doc.name}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2 py-1 rounded-lg text-[11px] font-bold bg-indigo-500/12 text-indigo-600 dark:text-indigo-300 flex items-center gap-1"
                                    >
                                      <Download className="w-3 h-3" />
                                      {lbl("تحميل", "Download")}
                                    </a>
                                  )}
                                  {canFormsWhatsApp && (
                                    <button
                                      type="button"
                                      onClick={() => handleShareStoredDocWhatsApp(doc, reg)}
                                      className="px-2 py-1 rounded-lg text-[11px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 flex items-center gap-1"
                                    >
                                      <MessageCircle className="w-3 h-3" />
                                      {lbl("واتساب", "WhatsApp")}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* ── LIVE CREW MEMBER INFO & DOCUMENTS CARD ── */}
                {msg.card?.type === "crew_docs" && msg.card.member && (() => {
                  const m = msg.card.member;
                  const docs = msg.card.docs || [];
                  const expDates = [
                    { label: lbl("الرخصة", "LIC"), d: m.licenseExpiry },
                    { label: lbl("الطبي", "MED"), d: m.medicalExpiry },
                    { label: lbl("الجواز", "PP"), d: m.passportExpiry },
                  ].filter((x) => x.d);
                  return (
                    <div className={`w-full max-w-[98%] rounded-2xl border p-3 space-y-2 ${subSurface}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-extrabold text-sm truncate">{m.fullName || "—"}</div>
                          <div className="text-[11px] font-mono opacity-70">
                            {m.role || "CREW"}{m.empNo ? ` · #${m.empNo}` : ""}
                          </div>
                        </div>
                      </div>

                      {expDates.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                          {expDates.map((c) => (
                            <span
                              key={c.label}
                              className={`px-2 py-0.5 rounded-lg border ${
                                darkMode ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200"
                              }`}
                            >
                              <b>{c.label}:</b> {String(c.d).slice(0, 10)}
                            </span>
                          ))}
                        </div>
                      )}

                      {docs.length === 0 ? (
                        <div className="text-[11px] opacity-70">
                          {lbl("لا توجد مستندات مرفوعة لهذا الطاقم حالياً.", "No documents uploaded for this crew member yet.")}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {docs.map((doc) => {
                            const href = toPreviewFileUrl(doc.url, doc.name) || doc.url;
                            return (
                              <div
                                key={doc.id}
                                className={`flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl border text-xs ${
                                  darkMode ? "bg-slate-900/70 border-slate-700" : "bg-white border-slate-200"
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="font-bold truncate">{doc.name}</div>
                                  {doc.expiry && (
                                    <div className="text-[10px] font-mono opacity-65">
                                      {String(doc.expiry).slice(0, 10)}
                                    </div>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handlePreviewStoredDoc(doc, m.fullName)}
                                    className="px-2 py-1 rounded-lg text-[11px] font-bold bg-sky-500/12 text-sky-600 dark:text-sky-300 flex items-center gap-1"
                                  >
                                    <Eye className="w-3 h-3" />
                                    {lbl("عرض", "View")}
                                  </button>
                                  {canDownloadCrewDocs && (
                                    <a
                                      href={href}
                                      download={doc.name}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2 py-1 rounded-lg text-[11px] font-bold bg-indigo-500/12 text-indigo-600 dark:text-indigo-300 flex items-center gap-1"
                                    >
                                      <Download className="w-3 h-3" />
                                      {lbl("تحميل", "Download")}
                                    </a>
                                  )}
                                  {canFormsWhatsApp && (
                                    <button
                                      type="button"
                                      onClick={() => handleShareStoredDocWhatsApp(doc, m.fullName)}
                                      className="px-2 py-1 rounded-lg text-[11px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 flex items-center gap-1"
                                    >
                                      <MessageCircle className="w-3 h-3" />
                                      {lbl("واتساب", "WhatsApp")}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* ── LIVE GROUND HANDLING CARD ── */}
                {msg.card?.type === "handling" && msg.card.flight && (
                  <div className={`w-full max-w-[95%] rounded-2xl border p-3 space-y-1.5 ${subSurface}`}>
                    <div className="flex items-center gap-2 font-bold text-xs">
                      <Wrench className="w-4 h-4 text-emerald-500" />
                      {lbl("حالة الخدمات الأرضية", "Ground Handling Status")} —{" "}
                      <span className="font-mono">{msg.card.flight.flightNo}</span>
                    </div>
                    <div className="text-[11px] opacity-80">
                      {msg.card.flight.groundServices?.supervisorName
                        ? `${lbl("المشرف:", "Supervisor:")} ${msg.card.flight.groundServices.supervisorName}`
                        : lbl("لم يُسجّل مشرف خدمات أرضية بعد لهذه الرحلة.", "No ground handling supervisor recorded yet.")}
                    </div>
                    {Array.isArray(msg.card.flight.groundServices?.events) &&
                      msg.card.flight.groundServices.events.length > 0 && (
                        <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          {lbl("آخر إجراء:", "Latest action:")}{" "}
                          {(() => {
                            const last =
                              msg.card.flight.groundServices.events[
                                msg.card.flight.groundServices.events.length - 1
                              ];
                            return `${last?.label || last?.type || "—"} ${last?.time ? `(${last.time})` : ""}`;
                          })()}
                        </div>
                      )}
                  </div>
                )}

                {/* ── LIVE FTL CARD ── */}
                {msg.card?.type === "ftl" && msg.card.summary && (
                  <div className={`w-full max-w-[95%] rounded-2xl border p-3 space-y-2 ${subSurface}`}>
                    <div className="flex items-center gap-2 font-bold text-xs">
                      <Clock className="w-4 h-4 text-indigo-500" />
                      {lbl("ملخص FTL", "FTL Summary")} — {msg.card.crewName}
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                      <div className="rounded-xl p-2 bg-sky-500/10">
                        <div className="opacity-70">{lbl("7 أيام", "7 Days")}</div>
                        <div className="font-mono font-extrabold text-sky-600 dark:text-sky-300">
                          {msg.card.summary.flight7dHM || msg.card.summary.duty7dHM || "—"}
                        </div>
                      </div>
                      <div className="rounded-xl p-2 bg-indigo-500/10">
                        <div className="opacity-70">{lbl("28 يوم", "28 Days")}</div>
                        <div className="font-mono font-extrabold text-indigo-600 dark:text-indigo-300">
                          {msg.card.summary.flight28dHM || msg.card.summary.duty28dHM || "—"}
                        </div>
                      </div>
                      <div className="rounded-xl p-2 bg-emerald-500/10">
                        <div className="opacity-70">{lbl("السنة", "Year")}</div>
                        <div className="font-mono font-extrabold text-emerald-600 dark:text-emerald-300">
                          {msg.card.summary.flight365dHM || msg.card.summary.flightYearHM || "—"}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── FLIGHT FORMS ACTION CARD (Fill / View / Download / WhatsApp) ── */}
                {msg.card?.type === "forms" && canForms && (() => {
                  const chosenId = formFlightOverrides[msg.id] || msg.card.flightId;
                  const targetFlight =
                    upcomingFlightsSorted.find((f) => String(f.id) === String(chosenId)) ||
                    matchFlight(upcomingFlightsSorted, msg.card.flightNo);

                  return (
                    <div className={`w-full max-w-[98%] rounded-2xl border p-3 space-y-2.5 ${subSurface}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-extrabold">
                          <FileText className="w-4 h-4 text-sky-500 shrink-0" />
                          <span>{lbl("نماذج الرحلة الجاهزة", "Ready Flight Forms")}</span>
                        </div>

                        {upcomingFlightsSorted.length > 0 && (
                          <select
                            value={targetFlight?.id || ""}
                            onChange={(e) =>
                              setFormFlightOverrides((prev) => ({
                                ...prev,
                                [msg.id]: e.target.value,
                              }))
                            }
                            className={`text-[11px] font-mono font-bold px-2 py-1 rounded-lg border outline-none ${
                              darkMode
                                ? "bg-slate-900 border-slate-600 text-slate-100"
                                : "bg-white border-slate-300 text-slate-800"
                            }`}
                          >
                            {upcomingFlightsSorted.slice(0, 20).map((fl) => (
                              <option key={fl.id} value={fl.id}>
                                {fl.flightNo || "—"} ({fl.dep}→{fl.arr}) {String(fl.std || "").slice(0, 10)}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      {!targetFlight ? (
                        <div className="text-xs opacity-70">
                          {lbl("لا توجد رحلة متاحة لاستخراج النماذج.", "No flight available to generate forms.")}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {(msg.card.forms || []).map((item) => {
                            const busyView = busyFormKey === `view_${item.key}_${targetFlight.id}`;
                            const busyDl = busyFormKey === `download_${item.key}_${targetFlight.id}`;
                            const busyWa = busyFormKey === `whatsapp_${item.key}_${targetFlight.id}`;
                            return (
                              <div
                                key={item.key}
                                className={`flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl border ${
                                  darkMode ? "bg-slate-900/70 border-slate-700/70" : "bg-white border-slate-200"
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-bold truncate">{item.name}</div>
                                  <div className="text-[10px] opacity-60 truncate">
                                    {item.category} · {targetFlight.flightNo} ({targetFlight.dep}→{targetFlight.arr})
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => startFillingForm(item, targetFlight)}
                                    className="px-2 py-1 rounded-lg text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 flex items-center gap-1 transition-colors"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    {lbl("تعبئة", "Fill")}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={busyView}
                                    onClick={() => handleFormAction("view", item, targetFlight)}
                                    className="px-2 py-1 rounded-lg text-[11px] font-bold bg-sky-500/12 text-sky-600 dark:text-sky-300 hover:bg-sky-500/20 flex items-center gap-1 transition-colors"
                                  >
                                    {busyView ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Eye className="w-3 h-3" />
                                    )}
                                    {lbl("عرض", "View")}
                                  </button>

                                  {canFormsDownload && (
                                    <button
                                      type="button"
                                      disabled={busyDl}
                                      onClick={() => handleFormAction("download", item, targetFlight)}
                                      className="px-2 py-1 rounded-lg text-[11px] font-bold bg-indigo-500/12 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/20 flex items-center gap-1 transition-colors"
                                    >
                                      {busyDl ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Download className="w-3 h-3" />
                                      )}
                                      {lbl("تحميل", "PDF")}
                                    </button>
                                  )}

                                  {canFormsWhatsApp && (
                                    <button
                                      type="button"
                                      disabled={busyWa}
                                      onClick={() => handleFormAction("whatsapp", item, targetFlight)}
                                      className="px-2 py-1 rounded-lg text-[11px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/25 flex items-center gap-1 transition-colors"
                                    >
                                      {busyWa ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <MessageCircle className="w-3 h-3" />
                                      )}
                                      {lbl("واتساب", "WhatsApp")}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            ))}

            {/* ── MULTI-TURN FORM FIELD FILLING DRAFT CARD ── */}
            {activeFormDraft && canForms && activeFormFlight && (
              <div
                className={`rounded-2xl border p-3.5 space-y-3 shadow-sm ${
                  missingFormFields.length === 0
                    ? "bg-emerald-500/8 border-emerald-500/40"
                    : "bg-amber-500/8 border-amber-500/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold min-w-0">
                    {missingFormFields.length === 0 ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                    )}
                    <span className="truncate">
                      {activeFormDraft.formName} · {activeFormFlight.flightNo}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFormDraft(null);
                      setMissingFormFields([]);
                    }}
                    className="p-1 rounded-lg hover:bg-black/10 opacity-70"
                    title={lbl("إغلاق النموذج", "Close form draft")}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="text-[11px] font-semibold opacity-80">
                  {missingFormFields.length === 0
                    ? lbl(
                        "جميع الحقول الأساسية مكتملة — جاهز للعرض أو التحميل أو الإرسال عبر واتساب.",
                        "All required fields are filled — ready to View, Download PDF, or send on WhatsApp."
                      )
                    : lbl(
                        `توجد (${missingFormFields.length}) حقول مطلوبة ناقصة — انطقها أو اكتبها لإكمال النموذج.`,
                        `${missingFormFields.length} required field(s) missing — speak or type them to complete.`
                      )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activeFormDraft.fields.map((fld) => {
                    const isMiss = fld.required && !String(fld.value || "").trim();
                    return (
                      <label key={fld.key} className="flex flex-col gap-0.5 text-[10px] font-bold">
                        <span className={isMiss ? "text-amber-600 dark:text-amber-400" : "opacity-75"}>
                          {fld.label}
                          {fld.required ? " *" : ""}
                        </span>
                        <input
                          type="text"
                          value={fld.value ?? ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            setActiveFormDraft((prev) => {
                              if (!prev) return prev;
                              const nextFields = prev.fields.map((x) =>
                                x.key === fld.key ? { ...x, value: val } : x
                              );
                              const nextMiss = nextFields
                                .filter((x) => x.required && !String(x.value || "").trim())
                                .map((x) => x.key);
                              setMissingFormFields(nextMiss);
                              return { ...prev, fields: nextFields, missing: nextMiss };
                            });
                          }}
                          className={`px-2.5 py-1.5 rounded-xl border text-xs outline-none ${
                            isMiss
                              ? "border-amber-500/70 bg-amber-500/10"
                              : darkMode
                              ? "border-slate-600 bg-slate-900 text-slate-100"
                              : "border-slate-300 bg-white text-slate-900"
                          }`}
                        />
                      </label>
                    );
                  })}
                </div>

                <div className="flex flex-wrap justify-end gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={Boolean(busyFormKey)}
                    onClick={() =>
                      handleFormAction(
                        "view",
                        activeFormDraft.item,
                        activeFormFlight,
                        null,
                        sanitizeOverrideMap(activeFormDraft.fields)
                      )
                    }
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {lbl("عرض النموذج", "Preview")}
                  </button>

                  {canFormsDownload && (
                    <button
                      type="button"
                      disabled={Boolean(busyFormKey)}
                      onClick={() =>
                        handleFormAction(
                          "download",
                          activeFormDraft.item,
                          activeFormFlight,
                          null,
                          sanitizeOverrideMap(activeFormDraft.fields)
                        )
                      }
                      className="px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {lbl("تحميل PDF", "Download PDF")}
                    </button>
                  )}

                  {canFormsWhatsApp && (
                    <button
                      type="button"
                      disabled={Boolean(busyFormKey)}
                      onClick={() =>
                        handleFormAction(
                          "whatsapp",
                          activeFormDraft.item,
                          activeFormFlight,
                          null,
                          sanitizeOverrideMap(activeFormDraft.fields)
                        )
                      }
                      className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      {lbl("إرسال واتساب", "Send WhatsApp")}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* ── MULTI-TURN NEW FLIGHT DRAFT CARD (DISPATCH) ── */}
            {draftFlight && canDispatch && (
              <div
                className={`rounded-2xl border p-3.5 space-y-3 shadow-sm ${
                  missingFields.length === 0
                    ? "bg-emerald-500/8 border-emerald-500/40"
                    : "bg-amber-500/8 border-amber-500/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold">
                    {missingFields.length === 0 ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                    )}
                    <span>
                      {missingFields.length === 0
                        ? lbl("مسودة الرحلة مكتملة وجاهزة للحفظ", "Flight draft complete — ready to save")
                        : lbl(
                            `بيانات الرحلة ناقصة (${missingFields.length}) — أكمل بالصوت أو يدوياً`,
                            `Missing ${missingFields.length} required field(s) — speak or fill below`
                          )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftFlight(null);
                      setMissingFields([]);
                    }}
                    className="p-1 rounded-lg hover:bg-black/10 opacity-70"
                    title={lbl("إلغاء المسودة", "Discard draft")}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {["flightNo", "date", "dep", "arr", "std", "sta", "acft", "pax", "flightNature"].map(
                    (key) => {
                      const isReq = REQUIRED_DRAFT_KEYS.includes(key);
                      const isMiss = isReq && !String(draftFlight[key] || "").trim();
                      return (
                        <label key={key} className="flex flex-col gap-0.5 text-[10px] font-bold">
                          <span className={isMiss ? "text-amber-600 dark:text-amber-400" : "opacity-70"}>
                            {isEn ? FIELD_LABELS[key].en : FIELD_LABELS[key].ar}
                            {isReq ? " *" : ""}
                          </span>
                          <input
                            type={key === "date" ? "date" : key === "std" || key === "sta" ? "time" : key === "pax" ? "number" : "text"}
                            value={draftFlight[key] ?? ""}
                            onChange={(e) => {
                              const val =
                                key === "pax"
                                  ? Math.max(0, Number(e.target.value) || 0)
                                  : ["flightNo", "dep", "arr", "acft"].includes(key)
                                  ? e.target.value.toUpperCase()
                                  : e.target.value;
                              setDraftFlight((prev) => {
                                const next = { ...(prev || EMPTY_DRAFT), [key]: val };
                                setMissingFields(
                                  REQUIRED_DRAFT_KEYS.filter((rk) => !String(next[rk] || "").trim())
                                );
                                return next;
                              });
                            }}
                            className={`px-2.5 py-1.5 rounded-xl border text-xs font-mono outline-none ${
                              isMiss
                                ? "border-amber-500/70 bg-amber-500/10"
                                : darkMode
                                ? "border-slate-600 bg-slate-900 text-slate-100"
                                : "border-slate-300 bg-white text-slate-900"
                            }`}
                          />
                        </label>
                      );
                    }
                  )}
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={missingFields.length > 0 || savingFlight}
                    onClick={handleSaveDraftFlight}
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white flex items-center gap-1.5 shadow-sm transition-all ${
                      missingFields.length > 0
                        ? "bg-slate-400 cursor-not-allowed opacity-70"
                        : "bg-emerald-600 hover:bg-emerald-700"
                    }`}
                  >
                    {savingFlight ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    {lbl("تأكيد وحفظ الرحلة", "Confirm & Save Flight")}
                  </button>
                </div>
              </div>
            )}

            {/* Live interim transcript */}
            {(isListening || interimText) && (
              <div className="flex items-center gap-2 text-xs text-sky-600 dark:text-sky-300 px-3 py-2 rounded-2xl bg-sky-500/10 border border-sky-500/30">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping shrink-0" />
                <span className="font-medium truncate">
                  {interimText ||
                    (voiceLang === "en"
                      ? "Listening in English… speak now"
                      : "جارٍ الاستماع بالعربية… تحدث الآن")}
                </span>
              </div>
            )}

            {isSending && (
              <div className="flex items-center gap-2 text-xs opacity-75 px-2">
                <Loader2 className="w-4 h-4 animate-spin text-sky-500" />
                <span>{lbl("جارٍ معالجة الأمر…", "Processing command…")}</span>
              </div>
            )}

            {micError && (
              <div className="text-[11px] font-medium px-3 py-2 rounded-xl bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                {micError}
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Quick Suggestion Chips */}
          {quickChips.length > 0 && (
            <div className={`px-3 py-2 border-t flex items-center gap-1.5 overflow-x-auto shrink-0 ${subSurface}`}>
              {quickChips.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={isSending}
                  onClick={() => sendCommand(voiceLang === "en" ? chip.en : chip.ar)}
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border shrink-0 whitespace-nowrap transition-colors ${
                    darkMode
                      ? "bg-slate-900 border-slate-700 hover:border-sky-500 text-slate-200"
                      : "bg-white border-slate-300 hover:border-sky-500 text-slate-700"
                  }`}
                >
                  {voiceLang === "en" ? chip.en : chip.ar}
                </button>
              ))}
            </div>
          )}

          {/* Voice & Text Input Footer with AR / EN Toggle */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendCommand(inputText);
            }}
            className="px-3 py-2.5 border-t flex items-center gap-2 shrink-0"
            style={{
              borderColor: darkMode ? "rgba(148,163,184,0.2)" : "rgba(148,163,184,0.3)",
            }}
          >
            {/* Bilingual Voice Recognition Switcher */}
            <button
              type="button"
              onClick={() => {
                if (isListening) {
                  try {
                    recognitionRef.current?.stop();
                  } catch {}
                  setIsListening(false);
                }
                setVoiceLang((prev) => (prev === "ar" ? "en" : "ar"));
              }}
              className={`h-11 px-2.5 rounded-2xl border text-[11px] font-extrabold font-mono shrink-0 transition-colors ${
                darkMode
                  ? "bg-slate-800 border-slate-600 text-sky-300 hover:border-sky-400"
                  : "bg-slate-100 border-slate-300 text-sky-700 hover:border-sky-500"
              }`}
              title={lbl("تبديل لغة الميكروفون (عربي / إنجليزي)", "Switch voice language (AR / EN)")}
            >
              {voiceLang === "ar" ? "AR" : "EN"}
            </button>

            <button
              type="button"
              onClick={toggleListening}
              disabled={isSending}
              className={`w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0 transition-all shadow-md ${
                isListening
                  ? "bg-rose-500 animate-pulse scale-105"
                  : "bg-sky-600 hover:bg-sky-700"
              }`}
              title={
                isListening
                  ? lbl("إيقاف التسجيل", "Stop listening")
                  : voiceLang === "en"
                  ? "Tap to speak (English)"
                  : "اضغط للتحدث (العربية)"
              }
            >
              {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                voiceLang === "en"
                  ? "Speak or type (e.g., Fill permit form, METAR HLLT, add flight...)"
                  : "تحدث أو اكتب بالعربية أو الإنجليزية (مثال: عبّي نموذج التصريح، ميتار HLLT...)"
              }
              className={`flex-1 min-w-0 px-3 py-2.5 rounded-2xl border text-xs sm:text-sm outline-none focus:border-sky-500 ${
                darkMode
                  ? "bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-400"
                  : "bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400"
              }`}
            />

            <button
              type="submit"
              disabled={!inputText.trim() || isSending}
              className="w-11 h-11 rounded-2xl flex items-center justify-center bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white shrink-0 transition-colors shadow-sm"
              aria-label={lbl("إرسال", "Send")}
            >
              <Send className={`w-4 h-4 ${isEn ? "" : "rotate-180"}`} />
            </button>
          </form>
        </div>
      </div>

      {/* Reuse existing AeroOps FormWhatsAppModal */}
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
    </>
  );
}

export default PortalVoiceAiModal;
