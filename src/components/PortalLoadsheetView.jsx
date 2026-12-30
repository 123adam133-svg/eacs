/* ═══════════════════════════════════════════════════════════
 * CREW PORTAL LOADSHEET MODULE — Weight & Balance + CG Envelope
 * + Assigned Aircraft Binding + Multi-Aircraft Selector
 * + Crew Electronic Signature Pad + Offline Sync + Preview & PDF
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import {
  Scale,
  Plane,
  Users,
  Package,
  Fuel,
  Save,
  Eye,
  Download,
  CheckCircle2,
  AlertTriangle,
  PenTool,
  RotateCcw,
  Trash2,
  Stamp,
  History,
  WifiOff,
  X,
  Plus,
  Minus,
  Sparkles,
  FileCheck2,
  UserCheck,
  Clock,
} from "lucide-react";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { can as checkPerm } from "../config/permissions";
import { normalizeReg } from "../utils/fleetCamoSync";
import { showToast } from "../utils/dialog";
import { logSafe } from "../utils/audit";
import CgEnvelopeChart from "./CgEnvelopeChart";
import {
  buildDefaultAircraftLoadsheetConfig,
  readLoadsheetConfigs,
  readLoadsheetRecords,
  saveLoadsheetRecords,
  hydrateLoadsheetFromSheet,
  calculateLoadsheet,
  buildLoadsheetPrintableHtml,
  LOADSHEET_UPDATED_EVENT,
} from "../utils/loadsheetService";
import { isNavigatorOnline } from "../utils/offlineSyncService";

/* Ultra-compact touch stepper number field */
function StepperControl({ value, min = 0, max = 999999, step = 1, onChange }) {
  const num = Number(value) || 0;
  return (
    <div className="flex items-center rounded-lg border overflow-hidden" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}>
      <button
        type="button"
        onClick={() => onChange(Math.max(min, num - step))}
        className="w-7 h-8 flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 transition shrink-0"
        style={{ color: "var(--text-primary)" }}
        aria-label="Decrease"
      >
        <Minus className="w-3.5 h-3.5" />
      </button>
      <input
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        value={num}
        onChange={(e) => {
          const val = Number(e.target.value);
          onChange(Number.isFinite(val) ? Math.max(min, Math.min(max, val)) : min);
        }}
        className="w-full h-8 text-center font-mono font-bold text-xs bg-transparent outline-none tabular-nums"
        style={{ color: "var(--text-primary)" }}
      />
      <button
        type="button"
        onClick={() => onChange(Math.min(max, num + step))}
        className="w-7 h-8 flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 transition shrink-0"
        style={{ color: "var(--text-primary)" }}
        aria-label="Increase"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

/* Compress drawn signature canvas tightly into a crisp transparent PNG dataUrl */
function exportCompactSignaturePng(srcCanvas) {
  if (!srcCanvas) return "";
  const outW = 340;
  const outH = 120;
  const out = document.createElement("canvas");
  out.width = outW;
  out.height = outH;
  const octx = out.getContext("2d");
  octx.clearRect(0, 0, outW, outH);
  octx.drawImage(srcCanvas, 0, 0, outW, outH);
  return out.toDataURL("image/png");
}

export function PortalLoadsheetView({
  fleet = [],
  flights = [],
  assignedAircraftRegs = [],
  rawAssignedAircrafts = [],
  myCrewData = {},
  user = null,
  settings = {},
  THEME,
  darkMode = false,
  langMode = "bi",
  lbl,
  canStamp = false,
  isOnline = true,
}) {
  const [subTab, setSubTab] = useState("editor"); // editor | archive
  const [configsMap, setConfigsMap] = useState(() => readLoadsheetConfigs());
  const [records, setRecords] = useState(() => readLoadsheetRecords());
  const [showAllFleetOverride, setShowAllFleetOverride] = useState(false);

  // Hydrate W&B configs & saved loadsheet archive if online + listen for cross-module updates
  useEffect(() => {
    let active = true;
    if (isNavigatorOnline()) {
      hydrateLoadsheetFromSheet()
        .then(({ configs, records: recs }) => {
          if (!active) return;
          if (configs && Object.keys(configs).length > 0) setConfigsMap(configs);
          if (Array.isArray(recs) && recs.length > 0) setRecords(recs);
        })
        .catch(() => {});
    }
    const onUpdated = () => {
      setRecords(readLoadsheetRecords());
    };
    window.addEventListener(LOADSHEET_UPDATED_EVENT, onUpdated);
    return () => {
      active = false;
      window.removeEventListener(LOADSHEET_UPDATED_EVENT, onUpdated);
    };
  }, [isOnline]);

  // Build normalized fleet lookup map
  const fleetMapByNorm = useMemo(() => {
    const map = new Map();
    (fleet || []).forEach((a) => {
      const k = normalizeReg(a?.reg);
      if (k && !map.has(k)) map.set(k, a);
    });
    return map;
  }, [fleet]);

  // Assigned aircraft list strictly matching crew member's assigned aircraft(s)
  const assignedFleetList = useMemo(() => {
    if (!Array.isArray(assignedAircraftRegs) || assignedAircraftRegs.length === 0) {
      return [];
    }
    return assignedAircraftRegs.map((normKey) => {
      const matched = fleetMapByNorm.get(normKey);
      if (matched) return matched;
      const rawLabel =
        rawAssignedAircrafts.find((r) => normalizeReg(r) === normKey) || normKey;
      return { reg: rawLabel, type: "", icaoCode: "" };
    });
  }, [assignedAircraftRegs, rawAssignedAircrafts, fleetMapByNorm]);

  const canBrowseAllFleet =
    !myCrewData?.id ||
    checkPerm(user, "loadsheet.settings") ||
    checkPerm(user, "schedule.edit");

  const availableAircrafts = useMemo(() => {
    if (assignedFleetList.length === 0) {
      return fleet && fleet.length > 0 ? fleet : [];
    }
    if (showAllFleetOverride && canBrowseAllFleet && fleet.length > 0) {
      return fleet;
    }
    return assignedFleetList;
  }, [assignedFleetList, showAllFleetOverride, canBrowseAllFleet, fleet]);

  const [selectedReg, setSelectedReg] = useState(() => {
    if (assignedFleetList.length > 0) return assignedFleetList[0].reg;
    return fleet?.[0]?.reg || "";
  });

  // Ensure selectedReg always points to a valid aircraft in availableAircrafts
  useEffect(() => {
    if (availableAircrafts.length === 0) return;
    const normSelected = normalizeReg(selectedReg);
    const stillValid = availableAircrafts.some(
      (a) => normalizeReg(a.reg) === normSelected
    );
    if (!stillValid) {
      setSelectedReg(availableAircrafts[0].reg);
    }
  }, [availableAircrafts, selectedReg]);

  const selectedAircraft = useMemo(() => {
    const normSelected = normalizeReg(selectedReg);
    return (
      availableAircrafts.find((a) => normalizeReg(a.reg) === normSelected) ||
      availableAircrafts[0] ||
      null
    );
  }, [availableAircrafts, selectedReg]);

  const activeConfig = useMemo(() => {
    const reg = selectedAircraft?.reg || selectedReg || "";
    const norm = normalizeReg(reg);
    const directMatch =
      configsMap[reg] ||
      Object.entries(configsMap || {}).find(([k]) => normalizeReg(k) === norm)?.[1];
    if (directMatch) return directMatch;
    return buildDefaultAircraftLoadsheetConfig(selectedAircraft || { reg });
  }, [configsMap, selectedAircraft, selectedReg]);

  // Empty loadsheet input generator per aircraft config
  const buildEmptyInput = useCallback((cfg) => {
    const zMap = {};
    (cfg?.zones || []).forEach((z) => {
      zMap[z.id] = 0;
    });
    const hMap = {};
    (cfg?.holds || []).forEach((h) => {
      hMap[h.id] = 0;
    });
    return {
      flightId: "",
      flightNo: "",
      dep: "HLLM",
      arr: "HLWF",
      date: new Date().toISOString().slice(0, 10),
      cockpitCrewCount: 2,
      cabinCrewCount: 1,
      paxAvgWeight: cfg?.stdPaxWt || 84,
      pantryWt: cfg?.pantryWt ?? 150,
      zonePax: zMap,
      holdWeights: hMap,
      fuelInputMode: "kg",
      blockFuelKg: 3200,
      taxiFuelKg: 120,
      tripFuelKg: 1900,
      notes: "",
    };
  }, []);

  const [input, setInput] = useState(() => buildEmptyInput(activeConfig));
  const [editingRecordId, setEditingRecordId] = useState(null);

  // Sync zones & holds whenever selected aircraft / activeConfig changes (preserving existing counts cleanly)
  useEffect(() => {
    setInput((prev) => {
      const zMap = {};
      (activeConfig.zones || []).forEach((z) => {
        zMap[z.id] = prev.zonePax?.[z.id] ?? 0;
      });
      const hMap = {};
      (activeConfig.holds || []).forEach((h) => {
        hMap[h.id] = prev.holdWeights?.[h.id] ?? 0;
      });
      return {
        ...prev,
        paxAvgWeight: activeConfig.stdPaxWt || prev.paxAvgWeight || 84,
        pantryWt: activeConfig.pantryWt ?? prev.pantryWt ?? 150,
        zonePax: zMap,
        holdWeights: hMap,
      };
    });
  }, [selectedReg, activeConfig]);

  // Flights associated with active aircraft (prioritize non-cancelled & newest)
  const aircraftFlights = useMemo(() => {
    const normSelected = normalizeReg(selectedAircraft?.reg || selectedReg);
    return (flights || [])
      .filter((f) => {
        if (!f) return false;
        const st = String(f.status || "").toUpperCase();
        if (st === "CANCELLED") return false;
        if (!normSelected) return true;
        return normalizeReg(f.acft) === normSelected;
      })
      .sort(
        (a, b) =>
          new Date(b.std || b.date || 0).getTime() -
          new Date(a.std || a.date || 0).getTime()
      );
  }, [flights, selectedAircraft?.reg, selectedReg]);

  const applyFlightData = (flight) => {
    if (!flight) return;
    const zones = activeConfig.zones || [];
    const totalPax = Math.max(0, Number(flight.pax) || 0);
    const zMap = {};
    if (zones.length > 0) {
      let rem = totalPax;
      zones.forEach((z, idx) => {
        if (idx === zones.length - 1) {
          zMap[z.id] = rem;
        } else {
          const share = Math.min(
            Number(z.maxPax) || Math.ceil(totalPax / zones.length),
            Math.floor(totalPax / zones.length)
          );
          zMap[z.id] = share;
          rem -= share;
        }
      });
    }
    const holds = activeConfig.holds || [];
    const cargo = Math.max(0, Number(flight.cargo) || 0);
    const hMap = {};
    holds.forEach((h, idx) => {
      hMap[h.id] = idx === 0 ? cargo : 0;
    });

    const slots = Array.isArray(flight.crewSlots) ? flight.crewSlots : [];
    const cockpitCnt =
      slots.filter((s) =>
        ["captain", "firstOfficer", "tri", "observer"].includes(s?.position)
      ).length || 2;
    const cabinCnt =
      slots.filter((s) =>
        ["fa1", "fa2", "flightAttendant", "loadmaster"].includes(s?.position)
      ).length || 1;
    const act = flight.actual || {};

    setInput((prev) => ({
      ...prev,
      flightId: String(flight.id || ""),
      flightNo: flight.flightNo || prev.flightNo,
      dep: flight.dep || prev.dep,
      arr: flight.arr || prev.arr,
      date: flight.std
        ? String(flight.std).slice(0, 10)
        : prev.date || new Date().toISOString().slice(0, 10),
      cockpitCrewCount: cockpitCnt,
      cabinCrewCount: cabinCnt,
      zonePax: zMap,
      holdWeights: hMap,
      blockFuelKg: Number(act.blockFuel) > 0 ? Number(act.blockFuel) : prev.blockFuelKg,
      tripFuelKg: Number(act.fuelUsed) > 0 ? Number(act.fuelUsed) : prev.tripFuelKg,
    }));
    showToast(
      lbl(
        `✈️ تم ربط بيانات الرحلة ${flight.flightNo || ""}`,
        `✈️ Linked flight ${flight.flightNo || ""}`
      ),
      "info"
    );
  };

  // Auto-distribute PAX evenly across zones
  const [quickTotalPax, setQuickTotalPax] = useState("");
  const handleAutoBalancePax = (totalVal) => {
    const total = Math.max(0, Math.round(Number(totalVal) || 0));
    const zones = activeConfig.zones || [];
    if (zones.length === 0) return;
    const zMap = {};
    let rem = total;
    zones.forEach((z, idx) => {
      if (idx === zones.length - 1) {
        zMap[z.id] = rem;
      } else {
        const cap = Number(z.maxPax) || Math.ceil(total / zones.length);
        const take = Math.min(cap, Math.floor(total / zones.length));
        zMap[z.id] = take;
        rem -= take;
      }
    });
    setInput((prev) => ({ ...prev, zonePax: zMap }));
  };

  // Fuel Display Unit Helpers (kg vs Liters)
  const density = Number(activeConfig?.fuelDensity) || 0.8;
  const isLitersMode = input.fuelInputMode === "liters";
  const displayFuelValue = (kg) =>
    isLitersMode ? Math.round((Number(kg) || 0) / density) : Math.round(Number(kg) || 0);
  const updateFuelField = (fieldKey, enteredVal) => {
    const rawNum = Math.max(0, Number(enteredVal) || 0);
    const kgVal = isLitersMode ? Math.round(rawNum * density) : rawNum;
    setInput((prev) => ({ ...prev, [fieldKey]: kgVal }));
  };

  const result = useMemo(
    () => calculateLoadsheet(activeConfig, input),
    [activeConfig, input]
  );

  /* ═══ Electronic Crew Signature Pad State ═══ */
  const defaultSignerRole = useMemo(() => {
    const pos = String(myCrewData?.position || myCrewData?.role || user?.role || "").toLowerCase();
    if (pos.includes("capt") || pos.includes("pic")) return "CAPTAIN (PIC)";
    if (pos.includes("first") || pos.includes("fo") || pos.includes("co-pilot")) return "FIRST OFFICER (FO)";
    if (pos.includes("load")) return "LOADMASTER";
    return "ASSIGNED CREW";
  }, [myCrewData, user]);

  const [signerName, setSignerName] = useState(
    () => myCrewData?.fullName || user?.fullName || user?.username || ""
  );
  const [signerRole, setSignerRole] = useState(defaultSignerRole);
  const [commanderSignature, setCommanderSignature] = useState(null);
  const [hasStrokeOnPad, setHasStrokeOnPad] = useState(false);

  const canvasRef = useRef(null);
  const strokesRef = useRef([]); // Array of stroke point arrays for Undo
  const currentStrokeRef = useRef([]);
  const isDrawingRef = useRef(false);

  const redrawSignaturePad = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(300, Math.round((rect.width || 340) * dpr));
    const targetH = Math.max(120, Math.round((rect.height || 130) * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle baseline & pen stroke rendering
    ctx.scale(dpr, dpr);
    const logicalW = rect.width || 340;
    const logicalH = rect.height || 130;

    ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(14, logicalH - 24);
    ctx.lineTo(logicalW - 14, logicalH - 24);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const drawStroke = (pts) => {
      if (!pts || pts.length === 0) return;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      if (pts.length === 1) {
        ctx.lineTo(pts[0].x + 0.5, pts[0].y + 0.5);
      } else {
        for (let i = 1; i < pts.length; i++) {
          const midX = (pts[i - 1].x + pts[i].x) / 2;
          const midY = (pts[i - 1].y + pts[i].y) / 2;
          ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, midX, midY);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x, last.y);
      }
      ctx.stroke();
    };

    strokesRef.current.forEach(drawStroke);
    if (currentStrokeRef.current.length > 0) {
      drawStroke(currentStrokeRef.current);
    }
  }, []);

  useEffect(() => {
    if (subTab === "editor") {
      setTimeout(redrawSignaturePad, 30);
    }
    const onResize = () => redrawSignaturePad();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [subTab, redrawSignaturePad]);

  const getPadPoint = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(rect.width, e.clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, e.clientY - rect.top)),
    };
  };

  const handlePadPointerDown = (e) => {
    e.preventDefault();
    if (e.currentTarget.setPointerCapture) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}
    }
    isDrawingRef.current = true;
    const pt = getPadPoint(e);
    currentStrokeRef.current = [pt];
    setHasStrokeOnPad(true);
    redrawSignaturePad();
  };

  const handlePadPointerMove = (e) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    const pt = getPadPoint(e);
    currentStrokeRef.current.push(pt);
    redrawSignaturePad();
  };

  const handlePadPointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (currentStrokeRef.current.length > 0) {
      strokesRef.current.push([...currentStrokeRef.current]);
      currentStrokeRef.current = [];
      redrawSignaturePad();
    }
  };

  const handleClearPad = () => {
    strokesRef.current = [];
    currentStrokeRef.current = [];
    isDrawingRef.current = false;
    setHasStrokeOnPad(false);
    redrawSignaturePad();
  };

  const handleUndoPad = () => {
    strokesRef.current.pop();
    setHasStrokeOnPad(strokesRef.current.length > 0);
    redrawSignaturePad();
  };

  const captureSignatureFromPad = () => {
    const canvas = canvasRef.current;
    if (!canvas || strokesRef.current.length === 0) return null;
    // Draw clean transparent strokes only (without dashed baseline) into temporary canvas
    const temp = document.createElement("canvas");
    temp.width = 340;
    temp.height = 120;
    const ctx = temp.getContext("2d");
    const rect = canvas.getBoundingClientRect();
    const sx = 340 / Math.max(1, rect.width || 340);
    const sy = 120 / Math.max(1, rect.height || 130);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    strokesRef.current.forEach((pts) => {
      if (!pts || pts.length === 0) return;
      ctx.beginPath();
      ctx.moveTo(pts[0].x * sx, pts[0].y * sy);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x * sx, pts[i].y * sy);
      }
      ctx.stroke();
    });
    const dataUrl = exportCompactSignaturePng(temp);
    return {
      id: `sig_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      signerName: (signerName || myCrewData?.fullName || user?.fullName || "Crew").trim(),
      signerRole: signerRole || "CREW",
      signedAt: new Date().toISOString(),
      dataUrl,
    };
  };

  const handleApplyCommanderSignature = () => {
    if (!hasStrokeOnPad) {
      showToast(lbl("يرجى رسم التوقيع أولاً على اللوحة", "Please draw your signature on the pad first"), "warning");
      return;
    }
    const sig = captureSignatureFromPad();
    if (!sig) return;
    setCommanderSignature(sig);
    handleClearPad();
    showToast(lbl("✍️ تم اعتماد التوقيع الإلكتروني", "✍️ Electronic signature applied"), "success");
  };

  /* ═══ Preview, HTML Download & Offline PDF Export ═══ */
  const [previewState, setPreviewState] = useState(null); // { record, result, config, aircraft, withStamp }
  const [busyPdf, setBusyPdf] = useState(false);

  const buildCurrentRecordDraft = () => {
    let activeCommanderSig = commanderSignature;
    if (!activeCommanderSig && hasStrokeOnPad) {
      activeCommanderSig = captureSignatureFromPad();
    }
    return {
      id: editingRecordId || `ls_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      reg: selectedAircraft?.reg || selectedReg,
      aircraftType: selectedAircraft?.type || "",
      flightId: input.flightId || "",
      flightNo: input.flightNo || "UNLINKED",
      dep: input.dep || "",
      arr: input.arr || "",
      date: input.date || new Date().toISOString().slice(0, 10),
      cockpitCrewCount: input.cockpitCrewCount,
      cabinCrewCount: input.cabinCrewCount,
      input: JSON.parse(JSON.stringify(input)),
      result,
      notes: input.notes || "",
      preparedBy: myCrewData?.fullName || user?.fullName || user?.username || "Crew",
      preparedAt: new Date().toISOString(),
      commanderSignature: activeCommanderSig || null,
      crewSignatures: [],
      source: "crew_portal",
      pendingSync: !isNavigatorOnline(),
      createdAt: new Date().toISOString(),
    };
  };

  const handleSaveLoadsheet = () => {
    const rec = buildCurrentRecordDraft();
    const existingWithoutSame = records.filter((r) => String(r.id) !== String(rec.id));
    const next = [rec, ...existingWithoutSame].slice(0, 80);
    const saved = saveLoadsheetRecords(next, rec);
    setRecords(saved);
    setEditingRecordId(rec.id);
    if (rec.commanderSignature && !commanderSignature) {
      setCommanderSignature(rec.commanderSignature);
      handleClearPad();
    }
    logSafe(user, editingRecordId ? "UPDATE" : "CREATE", "Loadsheet", rec.id, `Portal ${rec.reg} ${rec.flightNo}`, {
      zfw: result.zfw,
      tow: result.tow,
      lw: result.lw,
      withinLimits: result.withinLimits,
      signed: Boolean(rec.commanderSignature),
    });
    showToast(
      isNavigatorOnline()
        ? lbl("✅ تم حفظ واعتماد اللودشيت بنجاح", "✅ Loadsheet saved & synced successfully")
        : lbl("📴 تم حفظ اللودشيت محلياً وسيتم رفعه تلقائياً عند توفر الإنترنت", "📴 Saved locally — will sync automatically when online"),
      "success"
    );
  };

  const openInAppPreview = (customRecord = null) => {
    const rec = customRecord || buildCurrentRecordDraft();
    const res = customRecord?.result || result;
    const cfg =
      (customRecord?.reg &&
        (configsMap[customRecord.reg] ||
          Object.entries(configsMap || {}).find(
            ([k]) => normalizeReg(k) === normalizeReg(customRecord.reg)
          )?.[1])) ||
      activeConfig;
    const acft =
      fleetMapByNorm.get(normalizeReg(rec.reg)) || selectedAircraft || { reg: rec.reg };
    setPreviewState({
      record: rec,
      result: res,
      config: cfg,
      aircraft: acft,
      withStamp: canStamp && Boolean(rec.commanderSignature),
    });
  };

  const buildHtmlForState = (stateObj) => {
    if (!stateObj) return "";
    return buildLoadsheetPrintableHtml({
      record: stateObj.record,
      result: stateObj.result,
      config: stateObj.config,
      aircraft: stateObj.aircraft,
      settings,
      langMode,
      withStamp: Boolean(stateObj.withStamp),
      portalA4Mode: true,
    });
  };

  const handleDownloadPdf = async (customRecord = null, overrideStamp = null) => {
    setBusyPdf(true);
    let container = null;
    try {
      const rec = customRecord || buildCurrentRecordDraft();
      const res = customRecord?.result || result;
      const cfg =
        (customRecord?.reg &&
          (configsMap[customRecord.reg] ||
            Object.entries(configsMap || {}).find(
              ([k]) => normalizeReg(k) === normalizeReg(customRecord.reg)
            )?.[1])) ||
        activeConfig;
      const acft =
        fleetMapByNorm.get(normalizeReg(rec.reg)) || selectedAircraft || { reg: rec.reg };
      const html = buildLoadsheetPrintableHtml({
        record: rec,
        result: res,
        config: cfg,
        aircraft: acft,
        settings,
        langMode,
        withStamp: overrideStamp !== null ? overrideStamp : canStamp && Boolean(rec.commanderSignature),
        portalA4Mode: true,
      });

      const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      const styleMatch = html.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
      const dirMatch = html.match(/<html[^>]*dir="([^"]+)"/i);

      container = document.createElement("div");
      container.style.position = "fixed";
      container.style.left = "-99999px";
      container.style.top = "0";
      container.style.width = "768px";
      container.style.padding = "14px";
      container.style.background = "#ffffff";
      container.style.color = "#0f172a";
      container.setAttribute("dir", dirMatch?.[1] || "rtl");
      container.innerHTML = `<style>${styleMatch?.[1] || ""}</style>${bodyMatch?.[1] || html}`;
      document.body.appendChild(container);

      await new Promise((r) => setTimeout(r, 120));

      const canvas = await html2canvas(container, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false,
      });

      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const imgData = canvas.toDataURL("image/jpeg", 0.95);
      const imgProps = pdf.getImageProperties(imgData);
      const margin = 6;
      const maxW = pageW - margin * 2;
      const maxH = pageH - margin * 2;
      const scale = Math.min(maxW / imgProps.width, maxH / imgProps.height);
      const renderW = imgProps.width * scale;
      const renderH = imgProps.height * scale;
      const offsetX = (pageW - renderW) / 2;

      pdf.addImage(imgData, "JPEG", offsetX, margin, renderW, renderH);

      pdf.save(`Loadsheet_${rec.reg || "ACFT"}_${rec.flightNo || rec.date || "DOC"}.pdf`);
      showToast(lbl("✅ تم تحميل اللودشيت بصيغة A4 PDF بنجاح", "✅ Loadsheet A4 PDF downloaded"), "success");
    } catch (err) {
      console.error("Loadsheet PDF error:", err);
      showToast(
        lbl("❌ تعذر إنشاء ملف PDF، يرجى المحاولة مرة أخرى", "❌ Failed generating PDF, please retry"),
        "error"
      );
    } finally {
      if (container && container.parentNode) {
        container.parentNode.removeChild(container);
      }
      setBusyPdf(false);
    }
  };

  const handleLoadRecordIntoEditor = (rec) => {
    if (!rec) return;
    if (rec.reg) setSelectedReg(rec.reg);
    if (rec.input) {
      setInput({ ...buildEmptyInput(activeConfig), ...rec.input });
    }
    setCommanderSignature(rec.commanderSignature || null);
    setEditingRecordId(rec.id);
    setSubTab("editor");
    showToast(lbl("📋 تم فتح السجل للتعديل والمعاينة", "📋 Record loaded into editor"), "info");
  };

  // Filtered saved archive for assigned aircraft (or selected aircraft)
  const visibleArchiveRecords = useMemo(() => {
    if (assignedFleetList.length === 0 || showAllFleetOverride) {
      return records || [];
    }
    const allowedSet = new Set(assignedFleetList.map((a) => normalizeReg(a.reg)));
    return (records || []).filter((r) => allowedSet.has(normalizeReg(r?.reg)));
  }, [records, assignedFleetList, showAllFleetOverride]);

  const cardStyle = {
    backgroundColor: THEME?.card || "var(--bg-card)",
    borderColor: THEME?.borderLight || "var(--border-default)",
  };

  const subtleStyle = {
    backgroundColor: THEME?.surfaceSubtle || "var(--bg-app)",
    borderColor: THEME?.borderLight || "var(--border-default)",
  };

  const alerts = useMemo(() => {
    const out = [];
    if (activeConfig.mzfw && result.zfw > activeConfig.mzfw) {
      out.push(lbl(`تجاوز MZFW (${result.zfw} > ${activeConfig.mzfw})`, `ZFW exceeds MZFW (${result.zfw} > ${activeConfig.mzfw})`));
    }
    if (activeConfig.mtow && result.tow > activeConfig.mtow) {
      out.push(lbl(`تجاوز MTOW (${result.tow} > ${activeConfig.mtow})`, `TOW exceeds MTOW (${result.tow} > ${activeConfig.mtow})`));
    }
    if (activeConfig.mlw && result.lw > activeConfig.mlw) {
      out.push(lbl(`تجاوز MLW (${result.lw} > ${activeConfig.mlw})`, `LW exceeds MLW (${result.lw} > ${activeConfig.mlw})`));
    }
    if (result.fuelOver) {
      out.push(lbl("تجاوز الحد الأقصى للوقود", "Fuel exceeds max tank capacity"));
    }
    if (!result.zfwCgOk || !result.towCgOk || !result.lwCgOk) {
      out.push(lbl("مركز الثقل خارج حدود Envelope", "CG outside certified envelope"));
    }
    if ((result.zoneBreakdown || []).some((z) => z.overCapacity)) {
      out.push(lbl("تجاوز سعة ركاب إحدى المناطق", "Cabin zone PAX capacity exceeded"));
    }
    if ((result.holdBreakdown || []).some((h) => h.overCapacity)) {
      out.push(lbl("تجاوز سعة أحد مخازن الشحن", "Cargo hold weight limit exceeded"));
    }
    return out;
  }, [activeConfig, result, lbl]);

  return (
    <div className="space-y-2.5 pb-14">
      {/* ═══ Compact Sub-Navigation & Assigned Aircraft Strip ═══ */}
      <div className="rounded-xl p-2.5 border shadow-xs space-y-2" style={cardStyle}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setSubTab("editor")}
              className="min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
              style={
                subTab === "editor"
                  ? { background: THEME?.gradient, color: "#ffffff" }
                  : { ...subtleStyle, borderWidth: 1, color: THEME?.text }
              }
            >
              <Scale className="w-3.5 h-3.5" />
              <span>{lbl("حساب اللودشيت والإنفلوب", "Loadsheet & Envelope")}</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab("archive")}
              className="min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition"
              style={
                subTab === "archive"
                  ? { background: THEME?.gradient, color: "#ffffff" }
                  : { ...subtleStyle, borderWidth: 1, color: THEME?.text }
              }
            >
              <History className="w-3.5 h-3.5" />
              <span>{lbl("السجلات المحفوظة", "Saved Archive")}</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-black/15 tabular-nums">
                {visibleArchiveRecords.length}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-[10.5px] font-bold">
                <WifiOff className="w-3 h-3" />
                {lbl("وضع أوفلاين", "Offline Mode")}
              </span>
            )}
            {canBrowseAllFleet && assignedFleetList.length > 0 && fleet.length > assignedFleetList.length && (
              <button
                type="button"
                onClick={() => setShowAllFleetOverride((v) => !v)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold border transition"
                style={{
                  borderColor: showAllFleetOverride ? THEME?.accent : THEME?.borderLight,
                  backgroundColor: showAllFleetOverride ? "rgba(14,165,233,0.12)" : "transparent",
                  color: THEME?.text,
                }}
              >
                {showAllFleetOverride
                  ? lbl("طائراتي المعيّنة فقط", "My Assigned Only")
                  : lbl("عرض كافة الأسطول", "Show Full Fleet")}
              </button>
            )}
          </div>
        </div>

        {/* ═══ Compact Assigned Aircraft Selector Strip ═══ */}
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {availableAircrafts.length === 0 ? (
            <div className="p-2 rounded-lg border text-xs font-semibold text-center w-full" style={subtleStyle}>
              {lbl("لا توجد طائرات متاحة في النظام حالياً.", "No aircraft configured in fleet.")}
            </div>
          ) : (
            availableAircrafts.map((ac) => {
              const isSelected = normalizeReg(ac.reg) === normalizeReg(selectedAircraft?.reg);
              return (
                <button
                  key={ac.reg}
                  type="button"
                  onClick={() => {
                    setSelectedReg(ac.reg);
                    setEditingRecordId(null);
                  }}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border flex items-center gap-2 shrink-0 transition active:scale-[0.98]"
                  style={
                    isSelected
                      ? {
                          background: THEME?.gradient,
                          borderColor: "transparent",
                          color: "#ffffff",
                        }
                      : {
                          ...subtleStyle,
                          borderWidth: 1,
                          color: THEME?.text,
                        }
                  }
                >
                  <Plane className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-mono font-black text-xs tracking-wide">{ac.reg}</span>
                  {ac.type && (
                    <span className={`text-[10px] ${isSelected ? "text-white/80" : ""}`} style={isSelected ? undefined : { color: THEME?.textMuted }}>
                      · {ac.type}
                    </span>
                  )}
                </button>
              );
            })
          )}
          {selectedAircraft?.type && (
            <span className="font-mono text-[10px] ms-auto shrink-0 hidden sm:inline tabular-nums" style={{ color: THEME?.textMuted }}>
              MTOW {Number(activeConfig.mtow || 0).toLocaleString()} {activeConfig.weightUnit || "kg"}
            </span>
          )}
        </div>
      </div>

      {subTab === "editor" ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5 items-start">
          {/* ═══ LEFT COLUMN: Compact Organized Inputs ═══ */}
          <div className="xl:col-span-5 space-y-2">
            {/* 1. Linked Flight & Route */}
            <div className="rounded-xl p-2.5 border shadow-xs space-y-2" style={cardStyle}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: THEME?.text }}>
                    {lbl("بيانات الرحلة", "Flight & Sector")}
                  </h3>
                </div>
                {editingRecordId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRecordId(null);
                      setInput(buildEmptyInput(activeConfig));
                      setCommanderSignature(null);
                    }}
                    className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400"
                  >
                    {lbl("جديد", "New")}
                  </button>
                )}
              </div>

              {aircraftFlights.length > 0 && (
                <select
                  value={input.flightId || ""}
                  onChange={(e) => {
                    const chosen = aircraftFlights.find(
                      (f) => String(f.id) === String(e.target.value)
                    );
                    if (chosen) applyFlightData(chosen);
                  }}
                  className="w-full h-8 px-2.5 rounded-lg border text-xs font-bold outline-none"
                  style={{ ...subtleStyle, color: THEME?.text }}
                >
                  <option value="">
                    {lbl("— ربط رحلة مجدولة (تعبئة تلقائية) —", "— Link scheduled flight (auto-fill) —")}
                  </option>
                  {aircraftFlights.slice(0, 30).map((f) => (
                    <option key={f.id} value={f.id}>
                      {String(f.std || f.date || "").slice(0, 10)} · {f.flightNo || "FLT"} ({f.dep}→{f.arr}) · {f.pax || 0} PAX
                    </option>
                  ))}
                </select>
              )}

              <div className="grid grid-cols-4 gap-1.5">
                <div>
                  <label className="block text-[9.5px] font-bold mb-0.5" style={{ color: THEME?.textMuted }}>
                    {lbl("الرحلة", "Flt No")}
                  </label>
                  <input
                    value={input.flightNo}
                    onChange={(e) => setInput((p) => ({ ...p, flightNo: e.target.value.toUpperCase() }))}
                    placeholder="LBY101"
                    className="w-full h-8 px-2 rounded-lg border font-mono font-bold text-xs uppercase outline-none"
                    style={{ ...subtleStyle, color: THEME?.text }}
                  />
                </div>
                <div>
                  <label className="block text-[9.5px] font-bold mb-0.5" style={{ color: THEME?.textMuted }}>
                    {lbl("من", "DEP")}
                  </label>
                  <input
                    value={input.dep}
                    maxLength={4}
                    onChange={(e) => setInput((p) => ({ ...p, dep: e.target.value.toUpperCase() }))}
                    placeholder="HLLM"
                    className="w-full h-8 px-2 rounded-lg border font-mono font-bold text-xs uppercase outline-none"
                    style={{ ...subtleStyle, color: THEME?.text }}
                  />
                </div>
                <div>
                  <label className="block text-[9.5px] font-bold mb-0.5" style={{ color: THEME?.textMuted }}>
                    {lbl("إلى", "ARR")}
                  </label>
                  <input
                    value={input.arr}
                    maxLength={4}
                    onChange={(e) => setInput((p) => ({ ...p, arr: e.target.value.toUpperCase() }))}
                    placeholder="HLWF"
                    className="w-full h-8 px-2 rounded-lg border font-mono font-bold text-xs uppercase outline-none"
                    style={{ ...subtleStyle, color: THEME?.text }}
                  />
                </div>
                <div>
                  <label className="block text-[9.5px] font-bold mb-0.5" style={{ color: THEME?.textMuted }}>
                    {lbl("التاريخ", "Date")}
                  </label>
                  <input
                    type="date"
                    value={input.date}
                    onChange={(e) => setInput((p) => ({ ...p, date: e.target.value }))}
                    className="w-full h-8 px-1.5 rounded-lg border font-mono font-bold text-[11px] outline-none"
                    style={{ ...subtleStyle, color: THEME?.text }}
                  />
                </div>
              </div>
            </div>

            {/* 2. Crew & Cabin PAX Zones */}
            <div className="rounded-xl p-2.5 border shadow-xs space-y-2" style={cardStyle}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-sky-500" />
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: THEME?.text }}>
                    {lbl("الطاقم والركاب", "Crew & PAX Zones")}
                  </h3>
                </div>
                <span className="font-mono text-[10.5px] font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                  {result.totalPax} PAX · {result.totalPaxWeight} {result.weightUnit}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                <div>
                  <label className="block text-[9.5px] font-bold mb-0.5" style={{ color: THEME?.textMuted }}>
                    {lbl("طيارون", "Cockpit")}
                  </label>
                  <StepperControl
                    value={input.cockpitCrewCount}
                    min={1}
                    max={6}
                    onChange={(v) => setInput((p) => ({ ...p, cockpitCrewCount: v }))}
                  />
                </div>
                <div>
                  <label className="block text-[9.5px] font-bold mb-0.5" style={{ color: THEME?.textMuted }}>
                    {lbl("ضيافة", "Cabin")}
                  </label>
                  <StepperControl
                    value={input.cabinCrewCount}
                    min={0}
                    max={12}
                    onChange={(v) => setInput((p) => ({ ...p, cabinCrewCount: v }))}
                  />
                </div>
                <div>
                  <label className="block text-[9.5px] font-bold mb-0.5" style={{ color: THEME?.textMuted }}>
                    {lbl("وزن الراكب", "PAX Wt")}
                  </label>
                  <StepperControl
                    value={input.paxAvgWeight}
                    min={50}
                    max={120}
                    onChange={(v) => setInput((p) => ({ ...p, paxAvgWeight: v }))}
                  />
                </div>
                <div>
                  <label className="block text-[9.5px] font-bold mb-0.5" style={{ color: THEME?.textMuted }}>
                    {lbl("التموين", "Pantry")}
                  </label>
                  <StepperControl
                    value={input.pantryWt}
                    min={0}
                    max={2500}
                    step={10}
                    onChange={(v) => setInput((p) => ({ ...p, pantryWt: v }))}
                  />
                </div>
              </div>

              {/* Compact Quick Split + Zones Grid */}
              <div className="flex items-center gap-1.5 p-1 rounded-lg border" style={subtleStyle}>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={quickTotalPax}
                  onChange={(e) => setQuickTotalPax(e.target.value)}
                  placeholder={lbl("إجمالي الركاب للتوزيع التلقائي...", "Total PAX split...")}
                  className="flex-1 h-7 px-2 bg-transparent text-xs font-bold outline-none"
                  style={{ color: THEME?.text }}
                />
                <button
                  type="button"
                  onClick={() => {
                    handleAutoBalancePax(quickTotalPax);
                    setQuickTotalPax("");
                  }}
                  className="px-2.5 h-7 rounded-md text-[11px] font-bold text-white shrink-0"
                  style={{ background: THEME?.gradient }}
                >
                  {lbl("توزيع", "Split")}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {(result.zoneBreakdown || []).map((z) => {
                  const pct = z.maxPax > 0 ? Math.min(100, Math.round((z.count / z.maxPax) * 100)) : 0;
                  return (
                    <div
                      key={z.id}
                      className="p-1.5 rounded-lg border space-y-1"
                      style={{
                        ...subtleStyle,
                        borderColor: z.overCapacity ? "#ef4444" : THEME?.borderLight,
                      }}
                    >
                      <div className="flex items-center justify-between text-[10px] gap-1">
                        <span className="font-bold truncate" style={{ color: THEME?.text }}>
                          {z.id}
                        </span>
                        <span className={`font-mono font-bold tabular-nums ${z.overCapacity ? "text-rose-500" : ""}`} style={z.overCapacity ? undefined : { color: THEME?.textMuted }}>
                          {z.count}/{z.maxPax || "—"}
                        </span>
                      </div>
                      <StepperControl
                        value={input.zonePax?.[z.id] ?? 0}
                        min={0}
                        max={250}
                        onChange={(v) =>
                          setInput((p) => ({
                            ...p,
                            zonePax: { ...(p.zonePax || {}), [z.id]: v },
                          }))
                        }
                      />
                      {z.maxPax > 0 && (
                        <div className="h-1 rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
                          <div
                            className={`h-full transition-all ${z.overCapacity ? "bg-rose-500" : "bg-sky-500"}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3. Cargo Holds & Fuel */}
            <div className="rounded-xl p-2.5 border shadow-xs space-y-2" style={cardStyle}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-amber-500" />
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: THEME?.text }}>
                    {lbl("الشحن والوقود", "Cargo & Fuel")}
                  </h3>
                </div>
                <span className="font-mono text-[10.5px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  {result.totalCargoWeight} {result.weightUnit}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {(result.holdBreakdown || []).map((h) => {
                  const pct = h.maxKg > 0 ? Math.min(100, Math.round((h.weight / h.maxKg) * 100)) : 0;
                  return (
                    <div
                      key={h.id}
                      className="p-1.5 rounded-lg border space-y-1"
                      style={{
                        ...subtleStyle,
                        borderColor: h.overCapacity ? "#ef4444" : THEME?.borderLight,
                      }}
                    >
                      <div className="flex items-center justify-between text-[10px] gap-1">
                        <span className="font-bold truncate" style={{ color: THEME?.text }}>
                          {h.name}
                        </span>
                        <span className={`font-mono font-bold tabular-nums ${h.overCapacity ? "text-rose-500" : ""}`} style={h.overCapacity ? undefined : { color: THEME?.textMuted }}>
                          /{h.maxKg}
                        </span>
                      </div>
                      <StepperControl
                        value={input.holdWeights?.[h.id] ?? 0}
                        min={0}
                        max={25000}
                        step={25}
                        onChange={(v) =>
                          setInput((p) => ({
                            ...p,
                            holdWeights: { ...(p.holdWeights || {}), [h.id]: v },
                          }))
                        }
                      />
                      {h.maxKg > 0 && (
                        <div className="h-1 rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
                          <div
                            className={`h-full transition-all ${h.overCapacity ? "bg-rose-500" : "bg-amber-500"}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="pt-1.5 border-t space-y-1.5" style={{ borderColor: THEME?.borderLight }}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: THEME?.text }}>
                    <Fuel className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{lbl("الوقود", "Fuel")}</span>
                  </div>
                  <div className="flex items-center rounded border overflow-hidden text-[10px] font-bold" style={{ borderColor: THEME?.borderLight }}>
                    <button
                      type="button"
                      onClick={() => setInput((p) => ({ ...p, fuelInputMode: "kg" }))}
                      className={`px-2 py-0.5 transition ${!isLitersMode ? "bg-sky-600 text-white" : ""}`}
                      style={isLitersMode ? { color: THEME?.textMuted } : undefined}
                    >
                      KG
                    </button>
                    <button
                      type="button"
                      onClick={() => setInput((p) => ({ ...p, fuelInputMode: "liters" }))}
                      className={`px-2 py-0.5 transition ${isLitersMode ? "bg-sky-600 text-white" : ""}`}
                      style={!isLitersMode ? { color: THEME?.textMuted } : undefined}
                    >
                      L
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[9.5px] font-bold mb-0.5" style={{ color: THEME?.textMuted }}>
                      {lbl("الكلي Block", "Block")} ({isLitersMode ? "L" : "kg"})
                    </label>
                    <StepperControl
                      value={displayFuelValue(input.blockFuelKg)}
                      min={0}
                      max={60000}
                      step={50}
                      onChange={(v) => updateFuelField("blockFuelKg", v)}
                    />
                  </div>
                  <div>
                    <label className="block text-[9.5px] font-bold mb-0.5" style={{ color: THEME?.textMuted }}>
                      {lbl("تاكسي Taxi", "Taxi")} ({isLitersMode ? "L" : "kg"})
                    </label>
                    <StepperControl
                      value={displayFuelValue(input.taxiFuelKg)}
                      min={0}
                      max={3000}
                      step={10}
                      onChange={(v) => updateFuelField("taxiFuelKg", v)}
                    />
                  </div>
                  <div>
                    <label className="block text-[9.5px] font-bold mb-0.5" style={{ color: THEME?.textMuted }}>
                      {lbl("استهلاك Trip", "Trip")} ({isLitersMode ? "L" : "kg"})
                    </label>
                    <StepperControl
                      value={displayFuelValue(input.tripFuelKg)}
                      min={0}
                      max={50000}
                      step={50}
                      onChange={(v) => updateFuelField("tripFuelKg", v)}
                    />
                  </div>
                </div>
              </div>

              <input
                type="text"
                value={input.notes}
                onChange={(e) => setInput((p) => ({ ...p, notes: e.target.value }))}
                placeholder={lbl("ملاحظات التحميل والقيود (اختياري)...", "Special load or trim remarks...")}
                className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none"
                style={{ ...subtleStyle, color: THEME?.text }}
              />
            </div>

            {/* 4. Compact Electronic Signature Pad (Single Signature Only) */}
            <div className="rounded-xl p-2.5 border shadow-xs space-y-2" style={cardStyle}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <PenTool className="w-3.5 h-3.5 text-sky-500" />
                  <h3 className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: THEME?.text }}>
                    {lbl("التوقيع الإلكتروني", "Electronic Signature")}
                  </h3>
                </div>
                {commanderSignature && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                    <UserCheck className="w-3 h-3" />
                    {lbl("تم التوقيع", "Signed")}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <input
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  placeholder={lbl("اسم الموقع", "Signer Name")}
                  className="w-full h-8 px-2.5 rounded-lg border text-xs font-bold outline-none"
                  style={{ ...subtleStyle, color: THEME?.text }}
                />
                <select
                  value={signerRole}
                  onChange={(e) => setSignerRole(e.target.value)}
                  className="w-full h-8 px-2 rounded-lg border text-xs font-bold outline-none"
                  style={{ ...subtleStyle, color: THEME?.text }}
                >
                  <option value="CAPTAIN (PIC)">CAPTAIN (PIC)</option>
                  <option value="FIRST OFFICER (FO)">FIRST OFFICER (FO)</option>
                  <option value="LOADMASTER">LOADMASTER</option>
                  <option value="ASSIGNED CREW">ASSIGNED CREW</option>
                </select>
              </div>

              <div className="relative rounded-lg border border-dashed border-slate-300 dark:border-slate-600 bg-white overflow-hidden">
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePadPointerDown}
                  onPointerMove={handlePadPointerMove}
                  onPointerUp={handlePadPointerUp}
                  onPointerCancel={handlePadPointerUp}
                  className="w-full h-[96px] block cursor-crosshair select-none"
                  style={{ touchAction: "none" }}
                />
                {!hasStrokeOnPad && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] font-semibold text-slate-400">
                    {lbl("وقّع هنا...", "Sign here...")}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleUndoPad}
                    disabled={!hasStrokeOnPad}
                    className="h-7 px-2 rounded border text-[11px] font-bold flex items-center gap-1 disabled:opacity-40"
                    style={{ ...subtleStyle, color: THEME?.text }}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{lbl("تراجع", "Undo")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearPad}
                    disabled={!hasStrokeOnPad}
                    className="h-7 px-2 rounded border text-[11px] font-bold flex items-center gap-1 text-rose-500 disabled:opacity-40"
                    style={subtleStyle}
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{lbl("مسح", "Clear")}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleApplyCommanderSignature}
                  disabled={!hasStrokeOnPad}
                  className="h-7 px-3 rounded text-[11px] font-bold text-white flex items-center gap-1 disabled:opacity-40"
                  style={{ background: THEME?.gradient }}
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  <span>{lbl("اعتماد التوقيع", "Apply Sign")}</span>
                </button>
              </div>

              {commanderSignature && (
                <div className="p-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={commanderSignature.dataUrl}
                      alt="Electronic signature"
                      className="h-8 w-20 object-contain rounded bg-white border p-0.5 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 truncate">
                        {commanderSignature.signerName}
                      </div>
                      <div className="text-[9.5px] font-mono text-emerald-600/90 dark:text-emerald-400/90 truncate">
                        {commanderSignature.signerRole}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCommanderSignature(null)}
                    className="p-1 rounded text-rose-500 hover:bg-rose-500/10"
                    title={lbl("حذف التوقيع", "Remove signature")}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* ═══ RIGHT COLUMN: Live Limits, Realistic CG Envelope & Strictly 3 Actions ═══ */}
          <div className="xl:col-span-7 space-y-2.5">
            <div className="rounded-xl p-2.5 border shadow-xs space-y-2" style={cardStyle}>
              <div
                className={`px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 ${
                  result.withinLimits
                    ? "bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300"
                    : "bg-rose-500/12 border-rose-500/40 text-rose-700 dark:text-rose-300"
                }`}
              >
                <div className="flex items-center gap-2 font-extrabold text-xs">
                  {result.withinLimits ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                  )}
                  <span>
                    {result.withinLimits
                      ? lbl("ضمن حدود الوزن والتوازن المعتمدة (WITHIN LIMITS)", "WITHIN WEIGHT & CG LIMITS")
                      : lbl("تحذير: تجاوز في حدود الوزن أو مركز الثقل", "WARNING: WEIGHT / CG LIMIT EXCEEDED")}
                  </span>
                </div>
                <span className="font-mono font-black text-xs">
                  {selectedAircraft?.reg || selectedReg}
                </span>
              </div>

              {alerts.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {alerts.map((msg, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-[10.5px] font-bold"
                    >
                      ⚠️ {msg}
                    </span>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 font-mono tabular-nums">
                {[
                  { label: "DOW", val: result.dow, sub: `${result.dowCg}%`, ok: true },
                  {
                    label: "ZFW",
                    val: result.zfw,
                    sub: `${result.zfwCg}%`,
                    ok: result.zfwCgOk && (!activeConfig.mzfw || result.zfw <= activeConfig.mzfw),
                  },
                  {
                    label: "TOW",
                    val: result.tow,
                    sub: `${result.towCg}%`,
                    ok: result.towCgOk && (!activeConfig.mtow || result.tow <= activeConfig.mtow),
                  },
                  {
                    label: "LW",
                    val: result.lw,
                    sub: `${result.lwCg}%`,
                    ok: result.lwCgOk && (!activeConfig.mlw || result.lw <= activeConfig.mlw),
                  },
                  { label: "PAYLD", val: result.payload, sub: `${result.totalPax} PAX`, ok: true },
                  {
                    label: "UNDER",
                    val: result.underload,
                    sub: result.weightUnit,
                    ok: result.underload >= 0,
                  },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="p-2 rounded-lg border"
                    style={{
                      ...subtleStyle,
                      borderColor: kpi.ok ? THEME?.borderLight : "#ef4444",
                    }}
                  >
                    <div className="text-[9.5px] font-bold" style={{ color: THEME?.textMuted }}>
                      {kpi.label}
                    </div>
                    <div className={`text-xs font-black mt-0.5 ${kpi.ok ? "" : "text-rose-500"}`} style={kpi.ok ? { color: THEME?.text } : undefined}>
                      {Number(kpi.val || 0).toLocaleString()}
                    </div>
                    <div className="text-[9.5px] font-bold text-sky-600 dark:text-sky-400">
                      {kpi.sub}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Interactive Realistic CG Envelope Chart */}
            <CgEnvelopeChart config={activeConfig} result={result} lbl={lbl} />

            {/* Strictly 3 Side-by-Side Actions: Save · Preview · PDF */}
            <div className="rounded-xl p-2.5 border shadow-xs grid grid-cols-3 gap-2" style={cardStyle}>
              <button
                type="button"
                onClick={handleSaveLoadsheet}
                className="min-h-[42px] px-3 py-2 rounded-lg text-xs font-extrabold text-white flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition"
                style={{ background: THEME?.gradient }}
              >
                <Save className="w-4 h-4 shrink-0" />
                <span>{lbl("حفظ", "Save")}</span>
              </button>

              <button
                type="button"
                onClick={() => openInAppPreview(null)}
                className="min-h-[42px] px-3 py-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition"
                style={{ ...subtleStyle, color: THEME?.text }}
              >
                <Eye className="w-4 h-4 text-sky-500 shrink-0" />
                <span>{lbl("معاينة A4", "Preview")}</span>
              </button>

              <button
                type="button"
                disabled={busyPdf}
                onClick={() => handleDownloadPdf(null)}
                className="min-h-[42px] px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 disabled:opacity-60 transition"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{busyPdf ? "..." : "PDF"}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* ═══ SAVED ARCHIVE TAB ═══ */
        <div className="space-y-2.5">
          {visibleArchiveRecords.length === 0 ? (
            <div className="rounded-2xl p-10 border text-center" style={cardStyle}>
              <Scale className="w-10 h-10 mx-auto mb-2 opacity-40" style={{ color: THEME?.accent }} />
              <div className="font-bold text-sm" style={{ color: THEME?.text }}>
                {lbl("لا توجد سجلات لودشيت محفوظة لطائراتك بعد", "No saved loadsheet records for your aircraft yet")}
              </div>
              <p className="text-xs mt-1" style={{ color: THEME?.textMuted }}>
                {lbl("قم بإدخال البيانات وحفظها وستظهر هنا للعرض والتحميل حتى بدون إنترنت.", "Fill in a loadsheet and save it to view, preview, or export offline anytime.")}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleArchiveRecords.map((rec) => {
                const ok = rec.result?.withinLimits !== false;
                const isSigned = Boolean(rec.commanderSignature?.dataUrl);
                return (
                  <div key={rec.id} className="rounded-2xl p-3.5 border shadow-sm space-y-2.5" style={cardStyle}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-black text-sm px-2 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400">
                            {rec.reg}
                          </span>
                          <span className="font-bold text-sm" style={{ color: THEME?.text }}>
                            {rec.flightNo || "UNLINKED"}
                          </span>
                          <span className="font-mono text-xs" style={{ color: THEME?.textMuted }}>
                            {rec.dep || "—"} → {rec.arr || "—"}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono mt-1 flex items-center gap-2 flex-wrap" style={{ color: THEME?.textMuted }}>
                          <span>{rec.date}</span>
                          {rec.preparedBy && <span>· {rec.preparedBy}</span>}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${ok ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-rose-500/15 text-rose-600"}`}>
                          {ok ? "WITHIN LIMITS" : "LIMIT"}
                        </span>
                        {isSigned && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-600 dark:text-sky-400 inline-flex items-center gap-1">
                            <UserCheck className="w-3 h-3" />
                            {lbl("موقّع", "Signed")}
                          </span>
                        )}
                        {rec.pendingSync && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {lbl("بانتظار المزامنة", "Pending Sync")}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 p-2 rounded-xl border font-mono text-[11px]" style={subtleStyle}>
                      <div>
                        <span className="block text-[9px]" style={{ color: THEME?.textMuted }}>ZFW</span>
                        <b style={{ color: THEME?.text }}>{Number(rec.result?.zfw || 0).toLocaleString()}</b>{" "}
                        <span className="text-sky-500">({rec.result?.zfwCg ?? "—"}%)</span>
                      </div>
                      <div>
                        <span className="block text-[9px]" style={{ color: THEME?.textMuted }}>TOW</span>
                        <b style={{ color: THEME?.text }}>{Number(rec.result?.tow || 0).toLocaleString()}</b>{" "}
                        <span className="text-sky-500">({rec.result?.towCg ?? "—"}%)</span>
                      </div>
                      <div>
                        <span className="block text-[9px]" style={{ color: THEME?.textMuted }}>LW</span>
                        <b style={{ color: THEME?.text }}>{Number(rec.result?.lw || 0).toLocaleString()}</b>{" "}
                        <span className="text-sky-500">({rec.result?.lwCg ?? "—"}%)</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleLoadRecordIntoEditor(rec)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg border text-xs font-bold transition"
                        style={{ ...subtleStyle, color: THEME?.text }}
                      >
                        {lbl("فتح", "Open")}
                      </button>
                      <button
                        type="button"
                        onClick={() => openInAppPreview(rec)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-1"
                        style={{ ...subtleStyle, color: THEME?.text }}
                      >
                        <Eye className="w-3.5 h-3.5 text-sky-500" />
                        <span>{lbl("معاينة", "Preview")}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyPdf}
                        onClick={() => handleDownloadPdf(rec)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══ Full In-App Preview Modal (Official Sheet + Envelope + E-Signature) ═══ */}
      {previewState && (
        <div
          className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          onClick={() => setPreviewState(null)}
        >
          <div
            className="w-full max-w-4xl h-[92vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
            style={cardStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b flex items-center justify-between gap-2 flex-wrap" style={{ background: THEME?.gradient, color: "#ffffff", borderColor: "transparent" }}>
              <div className="flex items-center gap-2 min-w-0">
                <Scale className="w-4 h-4 shrink-0" />
                <span className="font-bold text-xs sm:text-sm truncate">
                  {lbl("معاينة كشف الوزن والتوازن", "Loadsheet Preview")} — {previewState.record.reg} {previewState.record.flightNo || ""}
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {canStamp && (
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewState((prev) =>
                        prev ? { ...prev, withStamp: !prev.withStamp } : prev
                      )
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition ${
                      previewState.withStamp ? "bg-amber-400 text-slate-900" : "bg-white/20 text-white"
                    }`}
                  >
                    <Stamp className="w-3.5 h-3.5" />
                    <span>{previewState.withStamp ? lbl("بالختم", "Stamped") : lbl("إضافة الختم", "Add Stamp")}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyPdf}
                  onClick={() => handleDownloadPdf(previewState.record, previewState.withStamp)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1 disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{busyPdf ? "..." : "PDF"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewState(null)}
                  className="p-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-white"
                  aria-label="Close preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 dark:bg-slate-900 p-2 sm:p-4 overflow-hidden">
              <iframe
                title="Loadsheet Preview"
                srcDoc={buildHtmlForState(previewState)}
                className="w-full h-full rounded-xl bg-white shadow border border-slate-300"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PortalLoadsheetView;
