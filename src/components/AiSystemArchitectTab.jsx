/* ═══════════════════════════════════════════════════════════
 * AI SYSTEM ARCHITECT & FULL-SYSTEM ENGINE — مساعد الذكاء الاصطناعي للمنظومة
 * يدعم الأوامر المباشرة بدون قيود: تعديل التصميم وCSS، برمجة الأقسام واللوحات،
 * التعرف على النماذج المرفقة (PDF/صور) وإضافتها وتحديثها مباشرة بالنظام
 * مع صلاحيات دقيقة والتنفيذ الحي بعد الموافقة وإمكانية التراجع الكامل
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useRef, useEffect } from "react";
import {
  Sparkles,
  Send,
  RefreshCw,
  Check,
  Code,
  Undo2,
  Trash2,
  Paperclip,
  FileText,
  X,
  Lock,
  Lightbulb,
  CheckCircle2,
  FileCheck2,
  LayoutDashboard,
  Sliders,
  AlertTriangle,
} from "lucide-react";
import { useBiText, useLangMode } from "../contexts";
import {
  settingsAPI,
  readSheetCache,
  writeSheetCache,
  namedDashboardsAPI,
  uploadFile,
  appConfigAPI,
} from "../api";
import { showToast } from "../utils/dialog";
import { getGlobalTheme } from "../config/constants";
import { can as checkPerm } from "../config/permissions";
import { saveHeaderToolsConfig } from "../utils/headerToolsConfig";
import {
  listOperationalFormsSync,
  saveOperationalForm,
  deleteOperationalForm,
} from "../utils/operationalFormsService";
import {
  getAircraftStatuses,
  saveAircraftStatus,
  deleteAircraftStatus,
} from "../utils/flightSettings";
import {
  getFlightContextMenuConfig,
  saveFlightContextMenuConfig,
} from "../utils/flightContextMenuConfig";
import { applyScheduleDesign, getScheduleDesign } from "../utils/scheduleDesigns";
import { generateAutonomousArchitectResponse } from "../utils/autonomousAiEngine";

const MAX_FILES = 4;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024; // 12MB raw (auto-compressed before upload)
const MAX_PDF_BYTES = 8 * 1024 * 1024; // 8MB max PDF

function buildSafeCurrentSettings(s) {
  if (!s || typeof s !== "object") return {};
  const keys = [
    "globalTheme",
    "portalTheme",
    "darkMode",
    "densityMode",
    "compactDensity",
    "navLayout",
    "portalIconStyle",
    "languageMode",
    "companyName",
    "companyNameAr",
    "operatorCode",
    "timeFormat",
    "utcOffset",
    "dateFormat",
    "defaultPage",
    "enableJourneyLogCamera",
    "enableScheduleJlPhoto",
    "enableJourneyLogForm",
    "enablePermitRqstForm",
    "scheduleDesign",
    "customTabLabels",
    "tabPreferences",
    "headerToolsList",
    "headerToolsLayout",
    "moreMenuConfig",
    "customMenus",
    "tabOrder",
    "navItemsOrder",
    "positions",
  ];
  const out = {};
  for (const k of keys) {
    if (s[k] !== undefined) out[k] = s[k];
  }
  if (typeof s.customCss === "string") {
    out.customCss = s.customCss.length > 24000 ? s.customCss.slice(0, 24000) : s.customCss;
  }
  return out;
}

function readRawFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("تعذر قراءة الملف"));
    reader.readAsDataURL(file);
  });
}

async function readFileAsBase64(file) {
  const dataUrl = await readRawFileAsDataUrl(file);
  const isImage = file.type?.startsWith("image/");

  if (isImage && file.size > 900 * 1024 && typeof document !== "undefined") {
    try {
      const compressedUrl = await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1800;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", 0.86));
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
      });
      const idx = compressedUrl.indexOf(",");
      return {
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name || "image.jpg",
        mimeType: compressedUrl.startsWith("data:image/jpeg")
          ? "image/jpeg"
          : file.type || "image/png",
        size: file.size || 0,
        data: idx >= 0 ? compressedUrl.slice(idx + 1) : compressedUrl,
        dataUrl: compressedUrl,
        previewUrl: compressedUrl,
      };
    } catch {
      // fallback to raw dataUrl below
    }
  }

  const idx = dataUrl.indexOf(",");
  const data = idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
  return {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: file.name || "attachment",
    mimeType: file.type || (file.name?.endsWith(".pdf") ? "application/pdf" : "image/png"),
    size: file.size || 0,
    data,
    dataUrl,
    previewUrl: isImage ? dataUrl : null,
  };
}

function base64AttachmentToFile(att) {
  try {
    const cleanBase64 = String(att.data || "").replace(/^data:[^;]+;base64,/, "");
    const binary = atob(cleanBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new File([bytes], att.name || "form-template", {
      type: att.mimeType || "application/octet-stream",
    });
  } catch {
    return null;
  }
}

function normalizeFormFields(fields) {
  if (!Array.isArray(fields)) return [];
  return fields
    .filter((f) => f && (f.key || f.systemKey || f.label))
    .map((f) => {
      const box = f.box && typeof f.box === "object" ? f.box : null;
      return {
        key: String(f.key || f.systemKey || "").trim(),
        systemKey: String(f.systemKey || "").trim(),
        label: String(f.label || f.key || f.systemKey || ""),
        category: f.category || "manual",
        align: f.align || "center",
        fontSize: Number(f.fontSize) || 10,
        x: box?.x ?? f.x ?? 120,
        y: box?.y ?? f.y ?? 680,
        width: box?.width ?? f.width ?? 140,
        height: box?.height ?? f.height ?? 20,
        page: box?.page ?? f.page ?? 0,
        coordUnit: f.coordUnit || (box ? "pdf_points_595x842" : undefined),
        auto: Boolean(f.systemKey),
      };
    });
}

/**
 * @param {{
 *   settings?: Record<string, any>,
 *   setSettings?: Function,
 *   user?: Record<string, any>,
 *   setSyncStatus?: Function,
 *   setTab?: Function,
 *   flights?: any[],
 *   crew?: any[],
 *   fleet?: any[],
 *   camoList?: any[],
 *   melList?: any[],
 *   roster?: any[],
 *   leave?: any[],
 *   training?: any[],
 *   users?: any[],
 *   roles?: any[],
 * }} props
 */
export function AiSystemArchitectTab({
  settings = {},
  setSettings,
  user,
  setSyncStatus,
  setTab,
  flights,
  crew,
  fleet,
  camoList,
  melList,
  roster,
  leave,
  training,
  users,
  roles,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();
  const isRtl = langMode !== "en";

  const canView = checkPerm(user, "ai.view");
  const canSystemHelp = checkPerm(user, "ai.system_help");
  const canUploadFiles = checkPerm(user, "ai.upload_files");
  const canEditDesign = checkPerm(user, "ai.edit_design");
  const canEditSystem = checkPerm(user, "ai.edit_system");

  const [aiEngine, setAiEngine] = useState("auto");

  const [inputMessage, setInputMessage] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [appliedHistory, setAppliedHistory] = useState([]);

  const chatBottomRef = useRef(null);
  const fileInputRef = useRef(null);

  const [messages, setMessages] = useState(() => [
    {
      id: "msg_init",
      role: "assistant",
      timestamp: new Date().toISOString(),
      content: lbl(
        "مرحباً بك في المساعد التفاعلي الشامل لمنظومة AeroOps. اسألني عن أي جزء في النظام (رحلات اليوم والجدول، جاهزية الطائرات وأعطال MEL/CAMO، الأطقم وصلاحية الرخص وFTL، خطة الطيران واللودشيت وخرائط الطقس، التصاريح، التموين، المستخدمين) أو أرسل أي أمر لتعديل التصميم والنماذج وسأتفاعل معك فوراً ببيانات النظام الحية.",
        "Welcome to the Interactive Full-System AeroOps AI Assistant. Ask anything about live operations (today's flights & schedule, fleet readiness & MEL/CAMO, crew expiries & FTL, Flight Plan/Loadsheet/Weather Charts, permits, catering, users) or request any UI/system/form change."
      ),
      advice: [],
      choices: [],
      proposedAction: null,
      source: "gemini",
    },
  ]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleFilesSelected = async (fileList) => {
    if (!canUploadFiles) {
      showToast(
        lbl("لا تملك صلاحية رفع الملفات للذكاء الاصطناعي", "Upload permission disabled"),
        "error"
      );
      return;
    }
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    const valid = [];
    for (const f of incoming) {
      const isImage = f.type?.startsWith("image/");
      const isPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name || "");
      if (!isImage && !isPdf) {
        showToast(
          lbl(`نوع الملف غير مدعوم (${f.name}) — الصور و PDF فقط`, `Unsupported file (${f.name}) — Images & PDF only`),
          "error"
        );
        continue;
      }
      const limit = isPdf ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
      if (f.size > limit) {
        showToast(
          lbl(
            `حجم الملف ${f.name} يتجاوز الحد المسموح (${Math.round(limit / (1024 * 1024))}MB)`,
            `File ${f.name} exceeds ${Math.round(limit / (1024 * 1024))}MB limit`
          ),
          "error"
        );
        continue;
      }
      valid.push(f);
    }

    if (valid.length === 0) return;

    try {
      const loaded = await Promise.all(valid.map(readFileAsBase64));
      setAttachments((prev) => [...prev, ...loaded].slice(0, MAX_FILES));
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handlePaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files = [];
    for (let i = 0; i < items.length; i += 1) {
      if (items[i].kind === "file") {
        const f = items[i].getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      handleFilesSelected(files);
    }
  };

  const buildLiveSystemContext = () => {
    const forms = listOperationalFormsSync().map((f) => ({
      id: f.id,
      name: f.name,
      category: f.category,
      format: f.format,
      showInContextMenu: f.showInContextMenu !== false,
      fieldsCount: Array.isArray(f.fields) ? f.fields.length : 0,
    }));
    const statuses = getAircraftStatuses().map((s) => ({
      id: s.id,
      code: s.code,
      labelAr: s.labelAr,
      labelEn: s.labelEn,
      color: s.color,
    }));
    const flightMenu = getFlightContextMenuConfig().map((m) => ({
      id: m.id,
      label_ar: m.label_ar,
      enabled: m.enabled,
      order: m.order,
    }));
    const dashboards = (readSheetCache("NamedDashboards", []) || []).map((d) => ({
      id: d.id,
      name: d.name,
      nameAr: d.nameAr,
      scope: d.scope,
      widgetsCount: Array.isArray(d.widgets) ? d.widgets.length : 0,
    }));

    const todayIso = new Date().toISOString().slice(0, 10);
    const nowMs = Date.now();
    const safeList = (propVal, cacheKey) =>
      Array.isArray(propVal) ? propVal : readSheetCache(cacheKey, []) || [];

    const allFlights = safeList(flights, "Flights");
    const allCrew = safeList(crew, "Crew");
    const allFleet = safeList(fleet, "Fleet");
    const allCamo = safeList(camoList, "CAMO");
    const allMel = safeList(melList, "MEL");
    const allRoster = safeList(roster, "Roster");
    const allLeave = safeList(leave, "Leave");
    const allTraining = safeList(training, "Training");
    const allUsers = safeList(users, "Users");
    const allRoles = safeList(roles, "Roles");
    const allPermits = readSheetCache("FlightPermits", []) || [];
    const allCatering = readSheetCache("CateringOrders", []) || [];

    let savedLoadsheetsCount = 0;
    try {
      const lsRaw = localStorage.getItem("aeroops.loadsheetRecords");
      const lsParsed = lsRaw ? JSON.parse(lsRaw) : [];
      if (Array.isArray(lsParsed)) savedLoadsheetsCount = lsParsed.length;
    } catch {}

    const todayFlights = allFlights.filter((f) => String(f?.date || "").startsWith(todayIso));
    const sortedFlights = [...allFlights]
      .sort((a, b) => String(b?.date || "").localeCompare(String(a?.date || "")) || String(a?.std || "").localeCompare(String(b?.std || "")))
      .slice(0, 12)
      .map((f) => ({
        flightNo: f?.flightNo || f?.fltNo || "",
        date: f?.date || "",
        dep: f?.dep || f?.from || "",
        arr: f?.arr || f?.to || "",
        std: f?.std || "",
        sta: f?.sta || "",
        acft: f?.acft || f?.aircraft || f?.reg || "",
        pic: f?.picName || f?.pic || "",
        sic: f?.foName || f?.sic || "",
        pax: f?.pax || 0,
        status: f?.status || f?.jlStatus || "Scheduled",
      }));

    const fleetItems = allFleet.slice(0, 12).map((a) => {
      const reg = a?.reg || a?.registration || "";
      const openMelsForAc = allMel.filter(
        (m) =>
          String(m?.reg || m?.aircraft || "").toUpperCase() === String(reg).toUpperCase() &&
          !/closed|rectified|done|مغلق/i.test(String(m?.status || ""))
      ).length;
      return {
        reg,
        type: a?.type || a?.aircraftType || a?.icaoCode || "",
        status: a?.status || "SERVICEABLE",
        openMelCount: openMelsForAc,
        notes: String(a?.notes || "").slice(0, 60),
      };
    });

    const openMels = allMel
      .filter((m) => !/closed|rectified|done|مغلق/i.test(String(m?.status || "")))
      .slice(0, 10)
      .map((m) => ({
        reg: m?.reg || m?.aircraft || "",
        item: m?.melNo || m?.item || m?.ata || "",
        category: m?.cat || m?.category || "",
        dueDate: m?.dueDate || m?.expiryDate || "",
        description: String(m?.description || m?.defect || "").slice(0, 80),
      }));

    const upcomingCamo = allCamo
      .slice(0, 8)
      .map((c) => ({
        reg: c?.reg || c?.aircraft || "",
        title: c?.title || c?.checkType || c?.item || "",
        dueDate: c?.dueDate || c?.nextDueDate || "",
        remainingHours: c?.remainingHours ?? c?.remHrs ?? "",
        status: c?.status || "",
      }));

    const expiringCrewDocs = [];
    const docKeys = ["licenseExpiry", "medicalExpiry", "passportExpiry", "opcExpiry", "lpcExpiry", "sepExpiry"];
    allCrew.forEach((c) => {
      docKeys.forEach((dk) => {
        const val = c?.[dk];
        if (!val) return;
        const ts = Date.parse(val);
        if (!Number.isNaN(ts)) {
          const daysLeft = Math.ceil((ts - nowMs) / 86400000);
          if (daysLeft <= 60) {
            expiringCrewDocs.push({
              code: c?.code || "",
              name: c?.fullName || c?.name || "",
              role: c?.role || c?.position || "",
              doc: dk.replace("Expiry", ""),
              expiryDate: String(val).slice(0, 10),
              daysLeft,
            });
          }
        }
      });
    });
    expiringCrewDocs.sort((a, b) => a.daysLeft - b.daysLeft);

    return {
      userRole: user?.role,
      userName: user?.fullName || user?.username,
      langMode,
      scheduleDesign: getScheduleDesign(settings?.scheduleDesign),
      operationalForms: forms,
      aircraftStatuses: statuses,
      flightContextMenu: flightMenu,
      namedDashboards: dashboards,
      liveOpsSnapshot: {
        todayUtc: todayIso,
        flightsSummary: {
          totalFlights: allFlights.length,
          todayCount: todayFlights.length,
          recentAndToday: sortedFlights,
        },
        fleetSummary: {
          totalAircraft: allFleet.length,
          operationalCount: fleetItems.filter((a) => !/aog|maint|unserv|خارج|صيانة/i.test(String(a.status))).length,
          aogOrMaintCount: fleetItems.filter((a) => /aog|maint|unserv|خارج|صيانة/i.test(String(a.status))).length,
          aircraft: fleetItems,
        },
        melAndCamo: {
          openMelCount: openMels.length,
          openMels,
          camoItemsCount: allCamo.length,
          upcomingCamo,
        },
        crewSummary: {
          totalCrew: allCrew.length,
          expiringWithin60DaysCount: expiringCrewDocs.length,
          expiringSoon: expiringCrewDocs.slice(0, 25),
        },
        operationsCounts: {
          rosterCount: allRoster.length,
          leaveRequestsTotal: allLeave.length,
          leavePendingCount: allLeave.filter((l) => /pending|انتظار/i.test(String(l?.status || "pending"))).length,
          trainingRecordsCount: allTraining.length,
          permitsCount: allPermits.length,
          cateringOrdersCount: allCatering.length,
          savedLoadsheetsCount,
          usersCount: allUsers.length,
          rolesCount: allRoles.length,
        },
      },
    };
  };

  const handleSendMessage = async (overrideQuery = null, overrideAttachments = null, overrideEngine = null) => {
    const query = String(overrideQuery != null ? overrideQuery : inputMessage || "").trim();
    const outgoingAttachments = overrideAttachments != null ? overrideAttachments : attachments;
    const currentEngine = overrideEngine || aiEngine;
    if ((!query && outgoingAttachments.length === 0) || loading) return;

    const userMsg = {
      id: `user_${Date.now()}`,
      role: "user",
      timestamp: new Date().toISOString(),
      content: query,
      rawAttachments: outgoingAttachments,
      attachments: outgoingAttachments.map((a) => ({
        id: a.id,
        name: a.name,
        mimeType: a.mimeType,
        previewUrl: a.previewUrl,
      })),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (overrideQuery == null) setInputMessage("");
    if (overrideAttachments == null) setAttachments([]);
    setLoading(true);

    const controller = new AbortController();
    const abortTimer = setTimeout(() => controller.abort(), 70000);

    try {
      const resp = await fetch("/api/ai/system-architect", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({
          engine: currentEngine,
          message: query,
          history: messages.slice(-10).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          attachments: outgoingAttachments.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            data: a.data,
          })),
          currentSettings: buildSafeCurrentSettings(settings),
          systemContext: buildLiveSystemContext(),
          permissions: {
            canView,
            canSystemHelp,
            canUploadFiles,
            canEditDesign,
            canEditSystem,
          },
        }),
      });

      const rawRespText = await resp.text();
      let data = null;
      try {
        data = JSON.parse(rawRespText);
      } catch {
        const trimmed = rawRespText.trim().toLowerCase();
        if (trimmed.startsWith("<!doctype") || trimmed.startsWith("<html")) {
          const titleMatch = rawRespText.match(/<title>(.*?)<\/title>/i);
          const detail = titleMatch?.[1]?.trim() || `HTTP ${resp.status}`;
          throw new Error(
            lbl(
              `استجاب الخادم بصفحة HTML بدل JSON (${detail}). يرجى تحديث الصفحة ثم المحاولة مجدداً.`,
              `AI endpoint returned HTML (${detail}) instead of JSON. Please refresh and try again.`
            )
          );
        }
        throw new Error(
          lbl(
            `استجابة غير صالحة من الخادم (${resp.status})`,
            `Invalid server response (${resp.status})`
          )
        );
      }

      if (!resp.ok || !data?.ok) {
        throw new Error(data?.error || "تعذر معالجة الطلب من الذكاء الاصطناعي");
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `bot_${Date.now()}`,
          role: "assistant",
          timestamp: new Date().toISOString(),
          content: data.reply || "",
          advice: Array.isArray(data.advice) ? data.advice : [],
          choices: Array.isArray(data.choices) ? data.choices : [],
          proposedAction: data.proposedAction || null,
          sourceAttachments: outgoingAttachments,
          source: data.source || (currentEngine === "local" ? "aeroops-autonomous-free" : "gemini"),
          fallbackTriggered: Boolean(data.fallbackTriggered),
          fallbackReason: data.fallbackReason || null,
          quotaExceeded: Boolean(data.quotaExceeded),
          originalQuery: query,
          originalAttachments: outgoingAttachments,
          applied: false,
        },
      ]);
    } catch (err) {
      console.warn("AI endpoint error or offline, running autonomous engine fallback:", err);
      try {
        const localData = generateAutonomousArchitectResponse({
          message: query,
          attachments: outgoingAttachments,
          currentSettings: buildSafeCurrentSettings(settings),
          systemContext: buildLiveSystemContext(),
          permissions: {
            canView,
            canSystemHelp,
            canUploadFiles,
            canEditDesign,
            canEditSystem,
          },
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `bot_${Date.now()}`,
            role: "assistant",
            timestamp: new Date().toISOString(),
            content: localData.reply || "",
            advice: Array.isArray(localData.advice) ? localData.advice : [],
            choices: Array.isArray(localData.choices) ? localData.choices : [],
            proposedAction: localData.proposedAction || null,
            sourceAttachments: outgoingAttachments,
            source: "aeroops-autonomous-free",
            fallbackTriggered: false,
            fallbackReason: null,
            originalQuery: query,
            originalAttachments: outgoingAttachments,
            applied: false,
          },
        ]);
      } catch {
        const msg =
          err?.name === "AbortError"
            ? lbl(
                "انتهت مهلة معالجة الطلب. يرجى المحاولة مرة أخرى.",
                "Request timed out. Please try again."
              )
            : err?.message || "تعذر معالجة الطلب";
        setMessages((prev) => [
          ...prev,
          {
            id: `bot_err_${Date.now()}`,
            role: "assistant",
            timestamp: new Date().toISOString(),
            content: `⚠️ ${msg}`,
            advice: [],
            choices: [],
            proposedAction: null,
            isError: true,
            originalQuery: query,
            originalAttachments: outgoingAttachments,
          },
        ]);
        showToast(msg, "error");
      }
    } finally {
      clearTimeout(abortTimer);
      setLoading(false);
    }
  };

  const handleRetryMessage = (retryQuery, retryAttachments = []) => {
    handleSendMessage(retryQuery, retryAttachments, aiEngine);
  };

  const applySettingsEffects = (patch) => {
    if (!patch || typeof window === "undefined") return;

    if (patch.customCss != null) {
      let styleEl = document.getElementById("aeroops-custom-css");
      if (patch.customCss) {
        if (!styleEl) {
          styleEl = document.createElement("style");
          styleEl.id = "aeroops-custom-css";
          document.head.appendChild(styleEl);
        }
        styleEl.textContent = patch.customCss;
      } else if (styleEl) {
        styleEl.textContent = "";
      }
    }

    if (patch.darkMode !== undefined) {
      try {
        localStorage.setItem("aeroops.darkMode", JSON.stringify(Boolean(patch.darkMode)));
      } catch {}
      if (patch.darkMode) document.documentElement.classList.add("dark");
      else document.documentElement.classList.remove("dark");
    }

    if (patch.globalTheme || patch.darkMode !== undefined) {
      const theme = getGlobalTheme(patch.globalTheme || settings?.globalTheme || "modern");
      const isDark = patch.darkMode ?? settings?.darkMode;
      const vars =
        isDark && Object.keys(theme.darkVars || {}).length > 0
          ? { ...theme.vars, ...theme.darkVars }
          : theme.vars;
      Object.entries(vars).forEach(([k, v]) => {
        document.documentElement.style.setProperty(k, v);
      });
      if (patch.globalTheme) {
        document.documentElement.setAttribute("data-theme", patch.globalTheme);
      }
    }

    if (patch.scheduleDesign) {
      applyScheduleDesign(patch.scheduleDesign);
    }

    // System language changes are strictly restricted to SettingsModule.

    if (patch.navLayout) {
      try {
        localStorage.setItem("aeroops.navLayout", patch.navLayout);
      } catch {}
    }

    let prefsTouched = false;
    if (patch.tabPreferences) {
      try {
        localStorage.setItem("aeroops.tabPreferences", JSON.stringify(patch.tabPreferences));
        prefsTouched = true;
      } catch {}
    }
    if (patch.customMenus) {
      try {
        localStorage.setItem("aeroops.customMenus", JSON.stringify(patch.customMenus));
        prefsTouched = true;
      } catch {}
    }
    if (patch.moreMenuConfig) {
      try {
        localStorage.setItem("aeroops.moreMenu", JSON.stringify(patch.moreMenuConfig));
        prefsTouched = true;
      } catch {}
    }
    if (patch.navItemsOrder) {
      try {
        localStorage.setItem("aeroops.navItemsOrder", JSON.stringify(patch.navItemsOrder));
        prefsTouched = true;
      } catch {}
    }
    if (patch.tabOrder) {
      try {
        localStorage.setItem("aeroops.tabOrder", JSON.stringify(patch.tabOrder));
        prefsTouched = true;
      } catch {}
    }
    if (prefsTouched) {
      window.dispatchEvent(new Event("aeroops:prefsChanged"));
    }

    if (Array.isArray(patch.headerToolsList)) {
      saveHeaderToolsConfig(patch.headerToolsList);
    }
    if (patch.headerToolsLayout) {
      try {
        localStorage.setItem("aeroops.headerToolsLayout", patch.headerToolsLayout);
        window.dispatchEvent(new Event("aeroops:headerToolsLayoutChanged"));
      } catch {}
    }

    window.dispatchEvent(new CustomEvent("aeroops:settingsChanged", { detail: patch }));
  };

  const canExecutePatch = (reqPerm, category, operations = []) => {
    const opsArr = Array.isArray(operations) ? operations : [];
    const needsSystemPerm =
      reqPerm === "ai.edit_system" ||
      category === "programming" ||
      category === "sections" ||
      category === "config" ||
      category === "forms" ||
      category === "dashboard" ||
      opsArr.some((o) =>
        [
          "create_or_update_form",
          "delete_form",
          "upsert_aircraft_status",
          "delete_aircraft_status",
          "update_flight_context_menu",
          "create_or_update_dashboard",
          "upsert_flight_position",
        ].includes(String(o?.op || ""))
      );
    if (needsSystemPerm) return canEditSystem;
    if (reqPerm === "ai.edit_design" || category === "design" || category === "css") {
      return canEditDesign;
    }
    return canEditDesign || canEditSystem;
  };

  const resolveAttachmentPayload = async (att) => {
    if (!att) return null;
    const rawFile = base64AttachmentToFile(att);
    if (rawFile) {
      try {
        const uploaded = await uploadFile(rawFile, "operational-forms");
        if (uploaded?.proxyUrl || uploaded?.fileUrl) {
          return {
            name: uploaded.fileName || att.name,
            type: uploaded.mimeType || att.mimeType,
            size: uploaded.size || att.size || 0,
            fileId: uploaded.fileId || "",
            url: uploaded.proxyUrl || uploaded.fileUrl,
            viewUrl: uploaded.viewUrl || uploaded.fileUrl,
          };
        }
      } catch {
        // Fallback smoothly to embedded dataUrl when Drive proxy isn't active
      }
    }
    const fallbackUrl =
      att.dataUrl || `data:${att.mimeType || "application/octet-stream"};base64,${att.data || ""}`;
    return {
      name: att.name || "form-file",
      type: att.mimeType || "application/octet-stream",
      size: att.size || 0,
      url: fallbackUrl,
      previewUrl: att.previewUrl || fallbackUrl,
    };
  };

  const handleApplyAction = async (messageId, action, sourceAttachmentsArg) => {
    if (!action) return;
    const ops = Array.isArray(action.operations) ? action.operations : [];
    const hasPatch = action.patch && Object.keys(action.patch).length > 0;
    if (!hasPatch && action.customCss == null && ops.length === 0) return;

    if (!canExecutePatch(action.requiredPermission, action.category, ops)) {
      showToast(
        lbl("لا تملك صلاحية تنفيذ هذا التعديل من البوت", "Missing AI modification permission"),
        "error"
      );
      return;
    }

    const msgObj = messages.find((m) => m.id === messageId);
    const sourceAttachments = Array.isArray(sourceAttachmentsArg)
      ? sourceAttachmentsArg
      : Array.isArray(msgObj?.sourceAttachments)
      ? msgObj.sourceAttachments
      : [];

    setSyncStatus?.("syncing");
    try {
      const mergedPatch = { ...(action.patch || {}) };
      delete mergedPatch.languageMode;
      if (action.customCss != null) {
        mergedPatch.customCss = action.customCss;
      }

      // Snapshots for clean full-system rollback
      const undoSnapshot = {
        formsBefore: listOperationalFormsSync(),
        statusesBefore: getAircraftStatuses(),
        flightMenuBefore: getFlightContextMenuConfig(),
        dashboardsBefore: readSheetCache("NamedDashboards", []),
        scheduleDesignBefore: getScheduleDesign(settings?.scheduleDesign),
        createdFormIds: [],
        updatedFormsBefore: [],
        dashboardsChanged: false,
        statusesChanged: false,
        flightMenuChanged: false,
      };

      // Execute multi-domain operations
      let targetTabToNavigate = null;
      const existingForms = listOperationalFormsSync();

      for (const op of ops) {
        if (!op || !op.op) continue;

        if (op.op === "update_settings" && op.patch && typeof op.patch === "object") {
          Object.assign(mergedPatch, op.patch);
          delete mergedPatch.languageMode;
        } else if (op.op === "inject_css" && typeof op.css === "string") {
          if (op.mode === "append") {
            const baseCss = String(mergedPatch.customCss ?? settings?.customCss ?? "").trim();
            mergedPatch.customCss = baseCss ? `${baseCss}\n\n${op.css}` : op.css;
          } else {
            mergedPatch.customCss = op.css;
          }
        } else if (op.op === "create_or_update_form" && op.form) {
          const fSpec = op.form;
          const matchExisting =
            (fSpec.id && existingForms.find((ef) => String(ef.id) === String(fSpec.id))) ||
            (fSpec.name &&
              existingForms.find(
                (ef) =>
                  String(ef.name || "").trim().toLowerCase() ===
                  String(fSpec.name || "").trim().toLowerCase()
              ));

          if (matchExisting) {
            undoSnapshot.updatedFormsBefore.push(matchExisting);
          }

          let formAttachments = Array.isArray(fSpec.attachments) ? fSpec.attachments : [];
          if (
            (fSpec.format === "original" || fSpec.attachSourceFileIndex != null) &&
            sourceAttachments.length > 0 &&
            formAttachments.length === 0
          ) {
            const idx = Math.max(
              0,
              Math.min(sourceAttachments.length - 1, Number(fSpec.attachSourceFileIndex) || 0)
            );
            const resolved = await resolveAttachmentPayload(sourceAttachments[idx]);
            if (resolved) formAttachments = [resolved];
          }

          const saved = await saveOperationalForm({
            ...(matchExisting || {}),
            id: matchExisting?.id || fSpec.id || undefined,
            name: fSpec.name || matchExisting?.name || "New Operational Form",
            category: fSpec.category || matchExisting?.category || "Operations",
            format:
              fSpec.format === "original" && formAttachments.length > 0
                ? "original"
                : fSpec.format || (formAttachments.length > 0 ? "original" : "html"),
            htmlContent: fSpec.htmlContent ?? matchExisting?.htmlContent ?? "",
            fields:
              Array.isArray(fSpec.fields) && fSpec.fields.length > 0
                ? normalizeFormFields(fSpec.fields)
                : matchExisting?.fields || [],
            attachments:
              formAttachments.length > 0 ? formAttachments : matchExisting?.attachments || [],
            showInContextMenu: fSpec.showInContextMenu !== false,
            notes: fSpec.notes || fSpec.authority || matchExisting?.notes || "",
          });

          if (!matchExisting && saved?.id) {
            undoSnapshot.createdFormIds.push(saved.id);
          }
        } else if (op.op === "delete_form" && op.idOrName) {
          const target = existingForms.find(
            (ef) =>
              String(ef.id) === String(op.idOrName) ||
              String(ef.name || "").trim().toLowerCase() ===
                String(op.idOrName).trim().toLowerCase()
          );
          if (target) {
            undoSnapshot.updatedFormsBefore.push(target);
            await deleteOperationalForm(target.id);
          }
        } else if (op.op === "upsert_aircraft_status" && op.status) {
          saveAircraftStatus(op.status);
          undoSnapshot.statusesChanged = true;
        } else if (op.op === "delete_aircraft_status" && op.id) {
          deleteAircraftStatus(op.id);
          undoSnapshot.statusesChanged = true;
        } else if (op.op === "update_flight_context_menu" && Array.isArray(op.items)) {
          saveFlightContextMenuConfig(op.items);
          undoSnapshot.flightMenuChanged = true;
        } else if (op.op === "upsert_flight_position" && Array.isArray(op.positions)) {
          mergedPatch.positions = op.positions;
        } else if (op.op === "create_or_update_dashboard" && op.dashboard) {
          const dSpec = op.dashboard;
          const currentList = Array.isArray(undoSnapshot.dashboardsBefore)
            ? [...undoSnapshot.dashboardsBefore]
            : [];
          const now = new Date().toISOString();
          const matchIdx = currentList.findIndex(
            (d) =>
              (dSpec.id && String(d.id) === String(dSpec.id)) ||
              (dSpec.name &&
                String(d.name || "").trim().toLowerCase() ===
                  String(dSpec.name || "").trim().toLowerCase())
          );
          const widgets = Array.isArray(dSpec.widgets)
            ? dSpec.widgets.map((w) => ({
                id: typeof w === "string" ? w : w.id,
                size: (typeof w === "object" && w.size) || "medium",
              }))
            : [];

          if (matchIdx >= 0) {
            currentList[matchIdx] = {
              ...currentList[matchIdx],
              ...dSpec,
              widgets: widgets.length > 0 ? widgets : currentList[matchIdx].widgets,
              updatedAt: now,
            };
          } else {
            currentList.push({
              id:
                dSpec.id ||
                `nd_ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
              name: dSpec.name || dSpec.nameAr || "AI Custom Dashboard",
              nameAr: dSpec.nameAr || dSpec.name || "لوحة مخصصة",
              description: dSpec.description || "",
              scope: dSpec.scope || "main",
              widgets: widgets.length > 0 ? widgets : [{ id: "ops-kpi-overview", size: "large" }],
              visibility: dSpec.visibility === "restricted" ? "restricted" : "all",
              viewRoles: Array.isArray(dSpec.viewRoles)
                ? dSpec.viewRoles
                : ["superAdmin", "dispatcher", "captain", "camo"],
              editRoles: Array.isArray(dSpec.editRoles)
                ? dSpec.editRoles
                : ["superAdmin", "dispatcher"],
              viewUsers: [],
              editUsers: [],
              isDefault: Boolean(dSpec.isDefault),
              createdBy: String(user?.username || "ai-architect"),
              createdAt: now,
              updatedAt: now,
            });
          }
          writeSheetCache("NamedDashboards", currentList);
          namedDashboardsAPI.saveAll(currentList).catch(() => {});
          undoSnapshot.dashboardsChanged = true;
        } else if (op.op === "navigate_tab" && op.tab) {
          targetTabToNavigate = String(op.tab);
        }
      }

      // Deep-merge partial settings objects
      if (mergedPatch.tabPreferences && typeof mergedPatch.tabPreferences === "object") {
        mergedPatch.tabPreferences = {
          ...(settings?.tabPreferences || {}),
          ...mergedPatch.tabPreferences,
        };
      }
      if (mergedPatch.customTabLabels && typeof mergedPatch.customTabLabels === "object") {
        mergedPatch.customTabLabels = {
          ...(settings?.customTabLabels || {}),
          ...mergedPatch.customTabLabels,
        };
      }

      const previousSnapshot = {};
      const hasSettingsToSave = Object.keys(mergedPatch).length > 0;
      if (hasSettingsToSave) {
        Object.keys(mergedPatch).forEach((key) => {
          previousSnapshot[key] = settings?.[key];
        });
        setSettings?.((prev) => ({
          ...(prev || {}),
          ...mergedPatch,
        }));
        await settingsAPI.save(mergedPatch);
        applySettingsEffects(mergedPatch);
      }

      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, applied: true, appliedAction: action } : m))
      );

      setAppliedHistory((prev) => [
        {
          id: `hist_${Date.now()}`,
          messageId,
          action,
          previousSnapshot,
          undoSnapshot,
          timestamp: new Date().toISOString(),
        },
        ...prev,
      ]);

      showToast(
        lbl(`✅ تم التنفيذ: ${action.title}`, `✅ Executed: ${action.title}`),
        "success"
      );
      setSyncStatus?.("saved");

      if (targetTabToNavigate && typeof setTab === "function") {
        setTimeout(() => setTab(targetTabToNavigate), 250);
      }
    } catch (err) {
      showToast(err.message, "error");
      setSyncStatus?.("idle");
    }
  };

  const handleUndoAction = async (historyEntry) => {
    if (!historyEntry) return;
    try {
      const rollbackPatch = historyEntry.previousSnapshot || {};
      if (Object.keys(rollbackPatch).length > 0) {
        setSettings?.((prev) => ({
          ...(prev || {}),
          ...rollbackPatch,
        }));
        await settingsAPI.save(rollbackPatch);
        applySettingsEffects(rollbackPatch);
      }

      const uSnap = historyEntry.undoSnapshot;
      if (uSnap) {
        if (Array.isArray(uSnap.createdFormIds)) {
          for (const createdId of uSnap.createdFormIds) {
            await deleteOperationalForm(createdId).catch(() => {});
          }
        }
        if (Array.isArray(uSnap.updatedFormsBefore)) {
          for (const prevForm of uSnap.updatedFormsBefore) {
            await saveOperationalForm(prevForm).catch(() => {});
          }
        }
        if (uSnap.statusesChanged && Array.isArray(uSnap.statusesBefore)) {
          localStorage.setItem("aeroops.aircraftStatuses", JSON.stringify(uSnap.statusesBefore));
          window.dispatchEvent(new Event("aeroops:aircraftStatusesChanged"));
          appConfigAPI.set("aircraftStatuses", uSnap.statusesBefore).catch(() => {});
        }
        if (uSnap.flightMenuChanged && Array.isArray(uSnap.flightMenuBefore)) {
          saveFlightContextMenuConfig(uSnap.flightMenuBefore);
        }
        if (uSnap.dashboardsChanged && Array.isArray(uSnap.dashboardsBefore)) {
          writeSheetCache("NamedDashboards", uSnap.dashboardsBefore);
          namedDashboardsAPI.saveAll(uSnap.dashboardsBefore).catch(() => {});
        }
        if (uSnap.scheduleDesignBefore) {
          applyScheduleDesign(uSnap.scheduleDesignBefore);
        }
      }

      setMessages((prev) =>
        prev.map((m) => (m.id === historyEntry.messageId ? { ...m, applied: false } : m))
      );
      setAppliedHistory((prev) => prev.filter((h) => h.id !== historyEntry.id));

      showToast(lbl("↩️ تم التراجع الكامل بنجاح", "↩️ Reverted completely"), "info");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleSelectChoice = (messageId, choice) => {
    const ops = Array.isArray(choice.operations) ? choice.operations : [];
    const autoCategory =
      ops.some((o) => o.op === "create_or_update_form" || o.op === "delete_form")
        ? "forms"
        : ops.some((o) => o.op === "create_or_update_dashboard")
        ? "dashboard"
        : choice.requiredPermission === "ai.edit_system"
        ? "programming"
        : "design";

    handleApplyAction(messageId, {
      title: choice.label,
      description: choice.description,
      category: autoCategory,
      requiredPermission: choice.requiredPermission,
      diff: Object.entries(choice.patch || {}).map(([k, val]) => ({
        key: k,
        label: k,
        from: typeof settings?.[k] === "object" ? "…" : String(settings?.[k] ?? "—"),
        to: typeof val === "object" ? JSON.stringify(val).slice(0, 40) : String(val),
      })),
      patch: choice.patch || {},
      customCss: choice.customCss,
      operations: ops,
    });
  };

  if (!canView) {
    return (
      <div
        dir={isRtl ? "rtl" : "ltr"}
        className="flex flex-col items-center justify-center h-full p-6 rounded-xl border text-center gap-2"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <Lock className="w-7 h-7 text-rose-500" />
        <div className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
          {lbl("الدخول إلى الذكاء الاصطناعي غير مصرح به", "AI Assistant Access Restricted")}
        </div>
        <p className="text-xs max-w-md" style={{ color: "var(--text-muted)" }}>
          {lbl(
            "يرجى مراجعة مدير النظام لتفعيل صلاحية (ai.view) لحسابك.",
            "Please contact your administrator to enable (ai.view) permission."
          )}
        </p>
      </div>
    );
  }

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      onDragOver={(e) => {
        if (!canUploadFiles) return;
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer?.files?.length) {
          handleFilesSelected(e.dataTransfer.files);
        }
      }}
      className={`flex flex-col h-full rounded-xl border overflow-hidden relative ${
        isDragging ? "ring-2 ring-sky-500" : ""
      }`}
      style={{
        backgroundColor: "var(--bg-card)",
        borderColor: "var(--border-default)",
      }}
    >
      {/* ═══ Minimal Compact Top Bar ═══ */}
      <div
        className="px-3 py-1.5 border-b flex items-center justify-between gap-2 shrink-0"
        style={{
          borderColor: "var(--border-default)",
          backgroundColor: "var(--bg-app)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 shrink-0" style={{ color: "var(--brand-primary)" }} />
          <span className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
            {lbl("مطور النظام بالذكاء الاصطناعي", "AeroOps AI System Architect")}
          </span>
          <div className="hidden sm:flex items-center gap-1 text-[10px]">
            {canSystemHelp && (
              <span className="px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400">
                {lbl("شرح", "Guide")}
              </span>
            )}
            {canUploadFiles && (
              <span className="px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                {lbl("صور/PDF/نماذج", "OCR/Files")}
              </span>
            )}
            {canEditDesign && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                {lbl("تصميم/CSS", "Design")}
              </span>
            )}
            {canEditSystem && (
              <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">
                {lbl("برمجة شاملة", "Full System")}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div
            className="h-6 p-0.5 rounded-md border flex items-center gap-0.5 text-[10.5px] font-bold"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
            }}
          >
            <button
              type="button"
              onClick={() => setAiEngine("auto")}
              className={`px-2 h-full rounded cursor-pointer transition ${
                aiEngine === "auto"
                  ? "bg-sky-600 text-white"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              {lbl("ذكاء شامل تفاعلي", "Full AI (Gemini)")}
            </button>
            <button
              type="button"
              onClick={() => setAiEngine("local")}
              className={`px-2 h-full rounded cursor-pointer transition ${
                aiEngine === "local"
                  ? "bg-emerald-600 text-white"
                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              {lbl("ذاتي فوري", "Instant Local")}
            </button>
          </div>

          {appliedHistory.length > 0 && (
            <button
              type="button"
              onClick={() => handleUndoAction(appliedHistory[0])}
              className="h-6 px-2 rounded border text-[11px] font-semibold flex items-center gap-1 transition hover:opacity-80 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
              title={lbl("تراجع عن آخر تعديل", "Undo last change")}
            >
              <Undo2 className="w-3 h-3" />
              <span>{lbl("تراجع", "Undo")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMessages([messages[0]]);
              setAttachments([]);
            }}
            className="h-6 px-2 rounded border text-[11px] text-rose-500 hover:bg-rose-500/10 border-rose-500/20 flex items-center gap-1 cursor-pointer"
            title={lbl("مسح المحادثة", "Clear Chat")}
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* ═══ Clean Tight Chat Stream (No Services Showcase) ═══ */}
      <div className="flex-1 px-3 py-2 overflow-y-auto space-y-2.5 min-h-0">
        {messages.map((msg) => {
          const isUser = msg.role === "user";
          const actionOps = Array.isArray(msg.proposedAction?.operations)
            ? msg.proposedAction.operations
            : [];
          const formOps = actionOps.filter((o) => o.op === "create_or_update_form" && o.form);
          const dashOps = actionOps.filter((o) => o.op === "create_or_update_dashboard" && o.dashboard);
          const otherOps = actionOps.filter(
            (o) =>
              o.op !== "create_or_update_form" &&
              o.op !== "create_or_update_dashboard" &&
              o.op !== "update_settings"
          );

          return (
            <div
              key={msg.id}
              className={`flex items-start gap-2 max-w-3xl ${
                isUser ? "ms-auto flex-row-reverse" : "me-auto"
              }`}
            >
              <div
                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 text-white text-[10px] font-bold ${
                  isUser ? "bg-slate-600" : ""
                }`}
                style={!isUser ? { background: "var(--brand-gradient)" } : {}}
              >
                {isUser ? user?.username?.[0]?.toUpperCase() || "U" : <Sparkles className="w-3.5 h-3.5" />}
              </div>

              <div className="space-y-1.5 min-w-0 max-w-2xl">
                {/* Engine Source Badge for Assistant */}
                {!isUser && (
                  <div className="flex items-center gap-1.5 pb-0.5">
                    {msg.source === "aeroops-autonomous-free" ? (
                      <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 inline-flex items-center gap-1">
                        <span>{lbl("الذكاء الداخلي للمنظومة", "Built-in System AI")}</span>
                      </span>
                    ) : (
                      <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 inline-flex items-center gap-1">
                        <span>{lbl("Gemini AI · المساعد التفاعلي الشامل", "Gemini AI · Interactive Full-System")}</span>
                      </span>
                    )}
                  </div>
                )}

                {/* User Attached Thumbnails / PDF Badges */}
                {isUser && Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 justify-end">
                    {msg.attachments.map((att) =>
                      att.previewUrl ? (
                        <img
                          key={att.id}
                          src={att.previewUrl}
                          alt={att.name}
                          className="w-20 h-14 object-cover rounded-lg border"
                          style={{ borderColor: "var(--border-default)" }}
                        />
                      ) : (
                        <div
                          key={att.id}
                          className="px-2 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1"
                          style={{
                            backgroundColor: "var(--bg-app)",
                            borderColor: "var(--border-default)",
                            color: "var(--text-primary)",
                          }}
                        >
                          <FileText className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          <span className="truncate max-w-[140px]">{att.name}</span>
                        </div>
                      )
                    )}
                  </div>
                )}

                {/* Error State with Local Retry */}
                {msg.isError ? (
                  <div
                    className="p-3 rounded-xl border space-y-2 text-xs"
                    style={{
                      backgroundColor: "rgba(239, 68, 68, 0.06)",
                      borderColor: "rgba(239, 68, 68, 0.3)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {msg.content}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleRetryMessage(msg.originalQuery, msg.originalAttachments)}
                      className="px-2.5 py-1 rounded-lg text-white text-[11px] font-bold flex items-center gap-1.5 transition hover:opacity-90 cursor-pointer shadow-xs"
                      style={{ background: "linear-gradient(135deg, #10b981 0%, #059669 100%)" }}
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>{lbl("إعادة المحاولة", "Retry")}</span>
                    </button>
                  </div>
                ) : (
                  <>

                    {/* Text Bubble */}
                    {msg.content && (
                      <div
                        className={`px-3 py-2 rounded-xl text-xs leading-relaxed ${
                          isUser ? "text-white rounded-te-none" : "rounded-ts-none border"
                        }`}
                        style={
                          isUser
                            ? { background: "var(--brand-gradient)" }
                            : {
                                backgroundColor: "var(--bg-app)",
                                borderColor: "var(--border-default)",
                                color: "var(--text-primary)",
                              }
                        }
                      >
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      </div>
                    )}
                  </>
                )}

                {/* Compact Practical Advice Box */}
                {!isUser && Array.isArray(msg.advice) && msg.advice.length > 0 && (
                  <div
                    className="px-2.5 py-1.5 rounded-lg border text-[11px] space-y-0.5"
                    style={{
                      backgroundColor: "rgba(245, 158, 11, 0.06)",
                      borderColor: "rgba(245, 158, 11, 0.25)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <div className="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                      <Lightbulb className="w-3 h-3" />
                      <span>{lbl("نصائح:", "Tips:")}</span>
                    </div>
                    {msg.advice.map((tip, i) => (
                      <div key={i} className="leading-snug">
                        • {tip}
                      </div>
                    ))}
                  </div>
                )}

                {/* Compact Interactive Choices */}
                {!isUser && Array.isArray(msg.choices) && msg.choices.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {msg.choices.map((choice) => {
                      const allowed =
                        choice.allowed !== false &&
                        canExecutePatch(choice.requiredPermission, null, choice.operations);
                      return (
                        <button
                          key={choice.id}
                          type="button"
                          disabled={!allowed}
                          onClick={() => handleSelectChoice(msg.id, choice)}
                          title={choice.description}
                          className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition hover:opacity-85 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                          style={{
                            backgroundColor: "var(--bg-card)",
                            borderColor: "var(--brand-primary)",
                            color: "var(--text-primary)",
                          }}
                        >
                          {allowed ? (
                            <Check className="w-3 h-3" style={{ color: "var(--brand-primary)" }} />
                          ) : (
                            <Lock className="w-3 h-3 text-rose-500" />
                          )}
                          <span>{choice.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Compact Proposed Action Card */}
                {!isUser && msg.proposedAction && (
                  <div
                    className="p-2.5 rounded-lg border space-y-2"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: msg.applied ? "#10b981" : "var(--brand-primary)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs truncate" style={{ color: "var(--text-primary)" }}>
                        {msg.proposedAction.title}
                      </span>
                      {msg.applied && (
                        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 shrink-0">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{lbl("مُطبّق", "Applied")}</span>
                        </span>
                      )}
                    </div>

                    {msg.proposedAction.description && (
                      <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                        {msg.proposedAction.description}
                      </p>
                    )}

                    {/* Form Operations Preview */}
                    {formOps.map((op, i) => {
                      const fm = op.form || {};
                      const flds = Array.isArray(fm.fields) ? fm.fields : [];
                      return (
                        <div
                          key={`form_op_${i}`}
                          className="p-2 rounded border text-[11px] space-y-1"
                          style={{
                            backgroundColor: "var(--bg-app)",
                            borderColor: "var(--border-default)",
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 font-bold" style={{ color: "var(--text-primary)" }}>
                              <FileCheck2 className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                              <span className="truncate">{fm.name || "Operational Form"}</span>
                            </div>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 font-mono">
                              {fm.format === "original" ? "OVERLAY/PDF" : "HTML"} · {fm.category || "Operations"}
                            </span>
                          </div>
                          {flds.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {flds.slice(0, 12).map((fld, fi) => (
                                <span
                                  key={fi}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-mono border"
                                  style={{
                                    backgroundColor: "var(--bg-card)",
                                    borderColor: fld.systemKey ? "rgba(16,185,129,0.4)" : "var(--border-default)",
                                    color: fld.systemKey ? "#059669" : "var(--text-muted)",
                                  }}
                                >
                                  {fld.systemKey ? `{{${fld.systemKey}}}` : fld.label || fld.key}
                                </span>
                              ))}
                              {flds.length > 12 && (
                                <span className="text-[10px] px-1" style={{ color: "var(--text-muted)" }}>
                                  +{flds.length - 12}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Named Dashboards Preview */}
                    {dashOps.map((op, i) => {
                      const d = op.dashboard || {};
                      return (
                        <div
                          key={`dash_op_${i}`}
                          className="p-2 rounded border text-[11px] flex items-center justify-between gap-2"
                          style={{
                            backgroundColor: "var(--bg-app)",
                            borderColor: "var(--border-default)",
                          }}
                        >
                          <div className="flex items-center gap-1.5 font-bold" style={{ color: "var(--text-primary)" }}>
                            <LayoutDashboard className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            <span>{d.nameAr || d.name}</span>
                          </div>
                          <span className="text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>
                            {d.scope || "main"} · {(d.widgets || []).length} widgets
                          </span>
                        </div>
                      );
                    })}

                    {/* Other Operations Badges */}
                    {otherOps.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {otherOps.map((op, i) => (
                          <span
                            key={`other_op_${i}`}
                            className="px-2 py-0.5 rounded border text-[10px] font-mono flex items-center gap-1"
                            style={{
                              backgroundColor: "var(--bg-app)",
                              borderColor: "var(--border-default)",
                              color: "var(--text-primary)",
                            }}
                          >
                            <Sliders className="w-3 h-3 text-amber-500" />
                            <span>
                              {op.op}
                              {op.status?.id ? `: ${op.status.id}` : ""}
                              {op.tab ? `: ${op.tab}` : ""}
                              {op.idOrName ? `: ${op.idOrName}` : ""}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}

                    {Array.isArray(msg.proposedAction.diff) && msg.proposedAction.diff.length > 0 && (
                      <div
                        className="rounded border text-[10.5px] overflow-hidden"
                        style={{ borderColor: "var(--border-default)" }}
                      >
                        {msg.proposedAction.diff.map((df, i) => (
                          <div
                            key={i}
                            className="grid grid-cols-3 px-2 py-1 border-b last:border-b-0 font-mono"
                            style={{ borderColor: "var(--border-default)" }}
                          >
                            <span className="font-bold truncate" style={{ color: "var(--text-primary)" }}>
                              {df.label || df.key}
                            </span>
                            <span className="text-slate-400 truncate">{String(df.from ?? "—")}</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold truncate">
                              ➔ {String(df.to ?? "—")}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {(msg.proposedAction.customCss ||
                      otherOps.some((o) => o.op === "inject_css" && o.css)) && (
                      <pre className="p-2 rounded text-[10px] font-mono overflow-x-auto bg-slate-900 text-sky-300 max-h-24">
                        <Code className="w-3 h-3 inline me-1" />
                        {msg.proposedAction.customCss ||
                          otherOps.find((o) => o.op === "inject_css")?.css}
                      </pre>
                    )}

                    {!msg.applied ? (
                      canExecutePatch(
                        msg.proposedAction.requiredPermission,
                        msg.proposedAction.category,
                        msg.proposedAction.operations
                      ) ? (
                        <button
                          type="button"
                          onClick={() => handleApplyAction(msg.id, msg.proposedAction)}
                          className="w-full py-1.5 px-3 rounded-lg text-xs font-bold text-white flex items-center justify-center gap-1.5 transition hover:opacity-90 cursor-pointer"
                          style={{ background: "var(--brand-gradient)" }}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{lbl("تنفيذ واعتماد الآن", "Confirm & Execute")}</span>
                        </button>
                      ) : (
                        <div className="text-[11px] font-semibold text-rose-500 flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          <span>
                            {lbl(
                              "لا تملك صلاحية تنفيذ هذا النوع من التعديلات",
                              "Missing permission to execute this change"
                            )}
                          </span>
                        </div>
                      )
                    ) : (
                      appliedHistory.find((h) => h.messageId === msg.id) && (
                        <button
                          type="button"
                          onClick={() => {
                            const entry = appliedHistory.find((h) => h.messageId === msg.id);
                            if (entry) handleUndoAction(entry);
                          }}
                          className="px-2 py-1 rounded border text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                          style={{
                            borderColor: "var(--border-default)",
                            color: "var(--text-primary)",
                          }}
                        >
                          <Undo2 className="w-3 h-3" />
                          <span>{lbl("تراجع", "Undo")}</span>
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {messages.length === 1 && !loading && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {[
              {
                q: lbl("اعرض ملخص رحلات اليوم وحالة الأسطول والـ MEL الحالية", "Show today's flights summary, fleet status, and open MELs"),
                label: lbl("ملخص رحلات اليوم والأسطول", "Today's Flights & Fleet"),
              },
              {
                q: lbl("ما هي رخص وجوازات الأطقم القريبة من الانتهاء؟", "Which crew licenses or medicals are expiring soon?"),
                label: lbl("صلاحيات وتراخيص الأطقم", "Crew Expiries & Docs"),
              },
              {
                q: lbl("اشرح لي كيفية استخدام قسم خطة الطيران واللودشيت وإصدار ملف الرحلة الكامل", "Explain how the Flight Plan, Loadsheet, WX Charts, and Complete Flight Package work"),
                label: lbl("دليل خطة الطيران واللودشيت", "Flight Plan & Loadsheet Guide"),
              },
              {
                q: lbl("صغّر المسافات في التصميم وفعّل الوضع المكثف", "Switch UI to compact density mode"),
                label: lbl("تفعيل العرض المكثف", "Compact UI Density"),
              },
            ].map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSendMessage(item.q)}
                className="px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition hover:opacity-85"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {loading && (
          <div className="flex items-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-500" />
            <span>{lbl("جاري التحليل والبرمجة...", "Analyzing & building...")}</span>
          </div>
        )}

        <div ref={chatBottomRef} />
      </div>

      {/* ═══ Pending File Previews ═══ */}
      {attachments.length > 0 && (
        <div
          className="px-3 py-1.5 border-t flex flex-wrap gap-1.5 shrink-0"
          style={{
            borderColor: "var(--border-default)",
            backgroundColor: "var(--bg-app)",
          }}
        >
          {attachments.map((att) => (
            <div
              key={att.id}
              className="relative flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px]"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              {att.previewUrl ? (
                <img
                  src={att.previewUrl}
                  alt={att.name}
                  className="w-6 h-6 object-cover rounded"
                />
              ) : (
                <FileText className="w-4 h-4 text-rose-500 shrink-0" />
              )}
              <span className="truncate max-w-[120px]">{att.name}</span>
              <button
                type="button"
                onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                className="text-slate-400 hover:text-rose-500 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* ═══ Clean Compact Input Bar ═══ */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendMessage();
        }}
        className="p-2 border-t flex items-end gap-1.5 shrink-0"
        style={{
          borderColor: "var(--border-default)",
          backgroundColor: "var(--bg-card)",
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.pdf,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              handleFilesSelected(e.target.files);
              e.target.value = "";
            }
          }}
        />

        <button
          type="button"
          disabled={!canUploadFiles || loading}
          onClick={() => fileInputRef.current?.click()}
          className="h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 transition hover:opacity-80 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          style={{
            backgroundColor: "var(--bg-app)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
          title={
            canUploadFiles
              ? lbl("إرفاق صورة أو نموذج PDF للتعرف عليه أو تطبيقه", "Attach image or PDF form/design")
              : lbl("رفع الملفات غير مصرح به", "File upload disabled")
          }
        >
          <Paperclip className="w-4 h-4" />
        </button>

        <textarea
          rows={1}
          value={inputMessage}
          onChange={(e) => setInputMessage(e.target.value)}
          onPaste={handlePaste}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSendMessage();
            }
          }}
          disabled={loading}
          placeholder={lbl(
            "اكتب أمر التعديل أو البرمجة أو إضافة نموذج، أو أرفق صورة / PDF للتعرف عليه...",
            "Type a design, programming, or form command, or attach image/PDF..."
          )}
          className="flex-1 min-h-[36px] max-h-24 px-3 py-2 rounded-lg text-xs outline-none border resize-none focus:ring-1 focus:ring-sky-500"
          style={{
            backgroundColor: "var(--bg-app)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
        />

        <button
          type="submit"
          disabled={(!inputMessage.trim() && attachments.length === 0) || loading}
          className="h-9 px-3 rounded-lg text-white font-bold text-xs flex items-center justify-center gap-1 transition disabled:opacity-45 shrink-0 cursor-pointer"
          style={{ background: "var(--brand-gradient)" }}
        >
          {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </form>
    </div>
  );
}

export default AiSystemArchitectTab;
