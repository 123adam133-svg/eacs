/* ═══════════════════════════════════════════════════════════
 * FLIGHT OPS DRAWER — Lateral Control Panel & Journey Log
 * Features:
 * - Vertical Navigation Tabs (FLIGHT, TRIP, CREW, PAX, W&B, FUEL, JL)
 * - Multi-Sector / Leg Navigator
 * - Live 24H UTC Time & Duration Calculation
 * - One-Click "COPY DATA FROM FW" for Journey Log (JL)
 * - Direct Actuals & Fuel Calculations (Block Fuel - Used = Remaining)
 * - Full Crew Assignment with #empNo codes and FTL checks
 * - AeroOps Executive Aviation Dark & Light Theme
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  X,
  Plane,
  Clock,
  Users,
  CheckCircle2,
  Trash2,
  Save,
  Plus,
  RefreshCw,
  Copy,
  Building2,
  PlaneTakeoff,
  PlaneLanding,
  Briefcase,
  UserCheck,
  Edit2,
  History,
  FileText,
  ArrowUp,
  ArrowDown,
  Upload,
  Download,
  Eye,
  ChevronDown,
  ChevronUp,
  Phone,
  Mail,
  Radio,
  Paperclip,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import { useAuth, useBiText, useLangMode } from "../contexts";
import { TripHistoryModal } from "./TripHistoryModal";
import { Time24Input } from "./ui/Time24Input";
import { AirportInput } from "./AirportInput";
import { DelayCodeInput } from "./DelayCodeInput";
import { NightTimeInput } from "./NightTimeInput";
import { showToast, confirmAction } from "../utils/dialog";
import {
  isCrewQualifiedForAircraft,
  getAllowedRoles,
  getCrewAssignedAircrafts,
  getMemberAllRoles,
  getPositionOptions,
  getAircraftDefaultPositions,
  moveArrayItem,
} from "../config/constants";
import { useFlightTypes, useFlightStatuses } from "../utils/flightSettings";
import { readSheetCache, uploadFile, toDisplayImageUrl } from "../api";
import {
  calcDuration24,
  calcAirborneNightMinutes,
  calcBlockNightMinutes,
  minutesToHHMM,
  hhmmToMinutes,
  validateJourneyLogTimings,
} from "../utils/flightTiming";
import { alertError } from "../utils/sounds";
import { searchAirports, findAirport } from "../airports";
import { getCrewDailyFtlStats } from "./CrewContactCard";
import { getCrewDailyFtlDetailed } from "../utils/multiSectorFtl";
import { AirportHoverCard } from "./AirportHoverCard";
import { FtlSummaryTable, FtlSheetModal } from "./FtlCalculationSummaryModal";
import { PdfCanvasViewer } from "./ui/PdfCanvasViewer";
import { downloadPhotoAsset } from "../utils/journeyLogPhotosService";
import { isNavigatorOnline } from "../utils/offlineSyncService";
import {
  loadHandlingCompaniesSync,
  fetchHandlingCompanies,
  saveHandlingCompany,
  getAirportMovementsAndHandlers,
} from "../utils/handlingRegistry";

const POSITION_CANONICAL_MAP = {
  CPT: "CPT",
  CAPTAIN: "CPT",
  PIC: "CPT",
  INS: "TRI",
  INSTRUCTOR: "TRI",
  TRI: "TRI",
  FO: "FO",
  FIRSTOFFICER: "FO",
  COPILOT: "FO",
  SP: "FO",
  SAFETYPILOT: "FO",
  UTR: "FO",
  UNDERTRAINING: "FO",
  FA1: "FA1",
  FA2: "FA2",
  FA3: "FA1",
  FLIGHTATTENDANT: "FA1",
  IFA: "FA1",
  ENG1: "ENG",
  ENG: "ENG",
  ENGINEER: "ENG",
  ENG2: "ENG",
  ENGINEER2: "ENG",
  SEC: "SEC",
  SECURITY: "SEC",
  LMC: "LTC",
  LTC: "LTC",
  LOADMASTER: "LTC",
  FD: "FD",
  FLIGHTDISPATCHER: "FD",
  FA4: "FA2",
  OBS: "OBS",
  OBSERVER: "OBS",
};

function resolveDrawerPosCode(pos, posList = []) {
  const raw = String(pos || "").trim();
  const clean = raw.replace(/[\s_-]+/g, "").toUpperCase();
  if (!clean) return "";

  if (Array.isArray(posList) && posList.length > 0) {
    const direct = posList.find((sp) => {
      const s = String(sp?.short || "").replace(/[\s_-]+/g, "").toUpperCase();
      const k = String(sp?.key || "").replace(/[\s_-]+/g, "").toUpperCase();
      const d = String(sp?.defaultPlace || "").replace(/[\s_-]+/g, "").toUpperCase();
      return clean === s || clean === k || (d && clean === d);
    });
    if (direct) {
      return String(direct.short || direct.key || "").trim().toUpperCase();
    }
    const mapped = POSITION_CANONICAL_MAP[clean];
    if (mapped) {
      const aliasMatch = posList.find((sp) => {
        const s = String(sp?.short || "").replace(/[\s_-]+/g, "").toUpperCase();
        const k = String(sp?.key || "").replace(/[\s_-]+/g, "").toUpperCase();
        return mapped === s || mapped === k;
      });
      if (aliasMatch) {
        return String(aliasMatch.short || aliasMatch.key || "").trim().toUpperCase();
      }
    }
  }

  return POSITION_CANONICAL_MAP[clean] || raw.toUpperCase();
}

function dedupeSectorCrewSlots(rawSlots, posList = []) {
  if (!Array.isArray(rawSlots)) return [];
  const seenPos = new Set();
  const seenCrew = new Set();
  const result = [];
  for (const s of rawSlots) {
    if (!s) continue;
    const normPos = resolveDrawerPosCode(s.position, posList);
    if (!normPos) continue;
    if (seenPos.has(normPos)) continue;
    if (s.crewId) {
      const cKey = String(s.crewId);
      if (seenCrew.has(cKey)) continue;
      seenCrew.add(cKey);
    }
    seenPos.add(normPos);
    result.push({ ...s, position: normPos });
  }
  return result;
}

export function FlightOpsDrawer({
  isOpen,
  onClose,
  draft,
  setDraft,
  onSave,
  onDelete,
  saving = false,
  fleet = [],
  crew = [],
  flights = [],
  canEdit = true,
  canDelete = false,
  canAssignCrew = true,
  canViewTripHistory = true,
  canEditJl = true,
  initialTab = "flight",
  initialCrewId = null,
  targetLegIdx = -1,
  onChangeTargetLegIdx,
  onOpenJourneyLogForm,
  onQuickPatchFlight,
  settings: settingsProp,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();
  const flightTypes = useFlightTypes();
  const flightStatuses = useFlightStatuses();
  const isRtl = langMode !== "en";
  const { user } = useAuth();
  const effectiveSettings = settingsProp || readSheetCache("Settings", {});
  const settingsPosList = useMemo(
    () => getPositionOptions(effectiveSettings),
    [effectiveSettings]
  );
  const canModifyCrew = canEdit || canAssignCrew;
  const canModifyJl = canEdit || canEditJl;
  const normalizeTab = (t) => (t === "pax" || t === "wb" || t === "fuel" ? "trip" : t || "flight");
  const [activeTab, setActiveTab] = useState(() => normalizeTab(initialTab));
  const [crewSearch, setCrewSearch] = useState("");
  const [ftlCalculationsOpen, setFtlCalculationsOpen] = useState(true);
  const [selectedFtlCrewId, setSelectedFtlCrewId] = useState(initialCrewId ? String(initialCrewId) : null);
  const [editingPosKey, setEditingPosKey] = useState(null);
  const [copyCrewPickerOpen, setCopyCrewPickerOpen] = useState(false);
  const [tripHistoryOpen, setTripHistoryOpen] = useState(false);
  const [ftlSheetData, setFtlSheetData] = useState(null);
  const [sectorPosOrderMap, setSectorPosOrderMap] = useState({});
  const [addPosPickCode, setAddPosPickCode] = useState("");

  /* ═══ Ground Handling Registry & Airport Movements State ═══ */
  const [handlingCatalog, setHandlingCatalog] = useState(() => loadHandlingCompaniesSync());
  const [expandedMovements, setExpandedMovements] = useState({ dep: false, arr: false });
  const [editingCompanySide, setEditingCompanySide] = useState(null); // null | "dep" | "arr"
  const [companyForm, setCompanyForm] = useState({
    name: "",
    phone: "",
    vhf: "",
    email: "",
    contactPerson: "",
    servicesNotes: "",
  });
  const [savingCompany, setSavingCompany] = useState(false);

  /* ═══ Flight Documents Upload & Preview State ═══ */
  const docFileInputRef = useRef(null);
  const [docTitleInput, setDocTitleInput] = useState("");
  const [docUploading, setDocUploading] = useState(false);
  const [previewFlightDoc, setPreviewFlightDoc] = useState(null);

  useEffect(() => {
    fetchHandlingCompanies()
      .then((list) => {
        if (Array.isArray(list)) setHandlingCatalog(list);
      })
      .catch(() => {});
    const onUpdated = (e) => {
      if (Array.isArray(e?.detail)) setHandlingCatalog(e.detail);
      else setHandlingCatalog(loadHandlingCompaniesSync());
    };
    window.addEventListener("aeroops:handlingCompaniesUpdated", onUpdated);
    return () => window.removeEventListener("aeroops:handlingCompaniesUpdated", onUpdated);
  }, []);

  useEffect(() => {
    setEditingPosKey(null);
    setSectorPosOrderMap({});
    setAddPosPickCode("");
    setEditingCompanySide(null);
    setExpandedMovements({ dep: false, arr: false });
  }, [draft?.id]);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(normalizeTab(initialTab));
    }
  }, [initialTab]);

  useEffect(() => {
    if (initialCrewId) {
      setSelectedFtlCrewId(String(initialCrewId));
      setActiveTab("crew");
      setFtlCalculationsOpen(true);
    }
  }, [initialCrewId]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) {
        if (previewFlightDoc) {
          setPreviewFlightDoc(null);
          return;
        }
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, previewFlightDoc]);

  const filteredCrewList = useMemo(() => {
    if (!crewSearch.trim()) return crew || [];
    const q = crewSearch.toLowerCase().trim();
    return (crew || []).filter((c) => {
      const name = (c.fullName || "").toLowerCase();
      const code = (c.empNo || c.id || "").toLowerCase();
      const role = (c.role || "").toLowerCase();
      return name.includes(q) || code.includes(q) || role.includes(q);
    });
  }, [crew, crewSearch]);

  if (!isOpen || !draft) return null;

  /* ═══ Active Sector Resolver (Each Sector Independent) ═══ */
  const legs = Array.isArray(draft.legs) ? draft.legs : [];
  const isEditingMain = targetLegIdx === -1;
  const currentLeg = !isEditingMain && legs[targetLegIdx] ? legs[targetLegIdx] : null;

  // Sector Data
  const sectorFlightNo = isEditingMain
    ? draft.flightNo || ""
    : currentLeg?.flightNo || draft.flightNo || "";
  const sectorDate = isEditingMain
    ? draft.date || ""
    : currentLeg?.date || draft.date || "";
  const sectorDep = isEditingMain ? draft.dep || "" : currentLeg?.dep || "";
  const sectorArr = isEditingMain ? draft.arr || "" : currentLeg?.arr || "";
  const sectorStd = isEditingMain ? draft.std || "12:00" : currentLeg?.std || "12:00";
  const sectorSta = isEditingMain ? draft.sta || "13:30" : currentLeg?.sta || "13:30";
  const sectorAcft = isEditingMain ? draft.acft || "" : currentLeg?.acft || draft.acft || "";
  const sectorNature = isEditingMain
    ? draft.flightNature || "PAX"
    : currentLeg?.flightNature || "PAX";
  const sectorPax = isEditingMain
    ? draft.pax !== undefined && draft.pax !== null ? draft.pax : ""
    : currentLeg?.pax !== undefined && currentLeg?.pax !== null ? currentLeg.pax : "";
  const sectorStatus = isEditingMain
    ? draft.status || "SCHEDULED"
    : currentLeg?.status || draft.status || "SCHEDULED";
  const sectorFlightType = isEditingMain
    ? draft.flightType || "SCHEDULED"
    : currentLeg?.flightType || draft.flightType || "SCHEDULED";
  const sectorAltn = isEditingMain ? draft.altn || "" : currentLeg?.altn ?? "";
  const sectorAltn2 = isEditingMain ? draft.altn2 || "" : currentLeg?.altn2 ?? "";
  const sectorDistance = isEditingMain ? draft.distance || "" : currentLeg?.distance ?? draft.distance ?? "";
  const sectorCargo = isEditingMain ? draft.cargo || "" : currentLeg?.cargo ?? "";
  const sectorBaggage = isEditingMain ? draft.baggage || "" : currentLeg?.baggage ?? "";
  const sectorPaxManifest = isEditingMain ? draft.paxManifest || "" : currentLeg?.paxManifest ?? "";
  const sectorServices = isEditingMain ? draft.services || "" : currentLeg?.services ?? "";
  const sectorPermits = isEditingMain
    ? draft.permits || ""
    : currentLeg?.permits ?? draft.permits ?? "";
  const sectorDeparturePermit = isEditingMain
    ? draft.departurePermit || ""
    : currentLeg?.departurePermit ?? draft.departurePermit ?? "";
  const sectorLandingPermit = isEditingMain
    ? draft.landingPermit || ""
    : currentLeg?.landingPermit ?? draft.landingPermit ?? "";
  const sectorOverflightPermit = isEditingMain
    ? draft.overflightPermit || ""
    : currentLeg?.overflightPermit ?? draft.overflightPermit ?? "";
  const sectorDepHandling = isEditingMain
    ? draft.depHandling || ""
    : currentLeg?.depHandling ?? draft.depHandling ?? "";
  const sectorArrHandling = isEditingMain
    ? draft.arrHandling || ""
    : currentLeg?.arrHandling ?? draft.arrHandling ?? "";
  const sectorDepHandlingInfo = isEditingMain
    ? draft.depHandlingInfo || null
    : currentLeg?.depHandlingInfo || draft.depHandlingInfo || null;
  const sectorArrHandlingInfo = isEditingMain
    ? draft.arrHandlingInfo || null
    : currentLeg?.arrHandlingInfo || draft.arrHandlingInfo || null;
  const flightDocuments = Array.isArray(draft.flightDocuments) ? draft.flightDocuments : [];
  const sectorNotes = isEditingMain ? draft.notes || "" : currentLeg?.notes ?? "";
  const sectorFuel = isEditingMain
    ? draft.fuel || {}
    : currentLeg?.fuel || {};
  const sectorBlockFuel = isEditingMain
    ? sectorFuel.blockFuel ?? draft.blockFuel ?? ""
    : sectorFuel.blockFuel ?? currentLeg?.blockFuel ?? "";
  const sectorZfw = isEditingMain ? draft.zfw || "" : currentLeg?.zfw ?? "";
  const sectorTow = isEditingMain ? draft.tow || "" : currentLeg?.tow ?? "";
  const sectorPic = isEditingMain ? draft.pic || "" : currentLeg?.pic ?? "";

  // Duration
  const sectorBlockDur = calcDuration24(sectorStd, sectorSta);

  // Actuals for Journey Log (per sector)
  const actual = isEditingMain ? draft.actual || {} : currentLeg?.actual || {};
  const bloffHHMM = actual.std ? String(actual.std).slice(11, 16) : (actual.bloff || "");
  const toHHMM = actual.takeoff ? String(actual.takeoff).slice(11, 16) : (actual.to || "");
  const ldgHHMM = actual.landing ? String(actual.landing).slice(11, 16) : (actual.ldg || "");
  const blonHHMM = actual.sta ? String(actual.sta).slice(11, 16) : (actual.blon || "");

  const actualAirDur = calcDuration24(toHHMM, ldgHHMM);
  const actualBlockDur = calcDuration24(bloffHHMM, blonHHMM);
  const jlValidation = useMemo(
    () =>
      validateJourneyLogTimings({
        bloffHHMM,
        toHHMM,
        ldgHHMM,
        blonHHMM,
        schedStdHHMM: sectorStd,
        schedStaHHMM: sectorSta,
      }),
    [bloffHHMM, toHHMM, ldgHHMM, blonHHMM, sectorStd, sectorSta]
  );
  const jlTouchedRef = useRef(false);
  const lastJlErrSigRef = useRef("");
  useEffect(() => {
    jlTouchedRef.current = false;
    lastJlErrSigRef.current = "";
  }, [draft?.id, targetLegIdx]);
  useEffect(() => {
    if (!jlValidation.hasError) {
      lastJlErrSigRef.current = "";
      return;
    }
    if (jlTouchedRef.current && jlValidation.signature !== lastJlErrSigRef.current) {
      lastJlErrSigRef.current = jlValidation.signature;
      alertError();
    }
  }, [jlValidation.hasError, jlValidation.signature]);
  const autoNightCalc = calcAirborneNightMinutes({
    depCode: sectorDep,
    arrCode: sectorArr,
    dateStr: sectorDate,
    toHHMM,
    ldgHHMM,
    bloffHHMM,
    blonHHMM,
  });
  const blockNightCalc = calcBlockNightMinutes({
    depCode: sectorDep,
    arrCode: sectorArr,
    dateStr: sectorDate,
    bloffHHMM,
    blonHHMM,
  });
  const rawNightMode = actual.nightMode || "auto";
  const nightMode =
    rawNightMode === "auto" || rawNightMode === "block_sunset" || rawNightMode === "manual"
      ? rawNightMode
      : "manual";
  const effectiveNightMin =
    nightMode === "auto"
      ? autoNightCalc.minutes
      : nightMode === "block_sunset"
      ? blockNightCalc.minutes
      : Number(actual.night ?? hhmmToMinutes(actual.nightTime));
  const effectiveNightHHMM = minutesToHHMM(effectiveNightMin);

  /* ═══ Field Update Helpers ═══ */
  const updateDraft = (updates) => {
    setDraft((prev) => ({ ...prev, ...updates }));
  };

  const updateCurrentSector = (updates) => {
    if (isEditingMain) {
      setDraft((prev) => {
        const next = { ...prev, ...updates };
        if (updates.crewSlots !== undefined && Array.isArray(prev.legs)) {
          next.legs = prev.legs.map((leg) =>
            leg && leg._customCrew
              ? leg
              : {
                  ...leg,
                  crewSlots: (updates.crewSlots || []).map((s) => ({ ...s })),
                }
          );
        }
        return next;
      });
    } else if (targetLegIdx >= 0) {
      setDraft((prev) => {
        const nextLegs = [...(prev.legs || [])];
        const cur = nextLegs[targetLegIdx] || {};
        nextLegs[targetLegIdx] = {
          ...cur,
          ...updates,
          ...(updates.crewSlots !== undefined ? { _customCrew: true } : {}),
        };
        return { ...prev, legs: nextLegs };
      });
    }
  };

  const syncNightIfAuto = (nextActual, nextTo, nextLdg, nextBloff, nextBlon) => {
    const mode = nextActual.nightMode || "auto";
    if (mode === "auto") {
      const calc = calcAirborneNightMinutes({
        depCode: sectorDep,
        arrCode: sectorArr,
        dateStr: sectorDate,
        toHHMM: nextTo,
        ldgHHMM: nextLdg,
        bloffHHMM: nextBloff,
        blonHHMM: nextBlon,
      });
      nextActual.night = calc.minutes;
      nextActual.nightTime = calc.hhmm;
    } else if (mode === "block_sunset") {
      const calc = calcBlockNightMinutes({
        depCode: sectorDep,
        arrCode: sectorArr,
        dateStr: sectorDate,
        bloffHHMM: nextBloff,
        blonHHMM: nextBlon,
      });
      nextActual.night = calc.minutes;
      nextActual.nightTime = calc.hhmm;
    }
    return nextActual;
  };

  const updateActual = (field, val) => {
    const nextActual = { ...(actual || {}), [field]: val };
    if (field === "blockFuel" || field === "fuelUsed") {
      const bf = Number(nextActual.blockFuel) || 0;
      const fu = Number(nextActual.fuelUsed) || 0;
      nextActual.fuelRemaining = Math.max(0, bf - fu);
    }
    const patch = { actual: nextActual };
    if (
      field === "flightLogRef" &&
      String(val || "").trim().length > 0 &&
      nextActual.cancelled !== true &&
      sectorStatus !== "CANCELLED"
    ) {
      patch.status = "CONFIRMED";
      patch.statusManual = false;
    }
    updateCurrentSector(patch);
  };

  const updateActualTime = (field, hhmm) => {
    jlTouchedRef.current = true;
    const baseDate = sectorDate || new Date().toISOString().slice(0, 10);
    const nextIso = hhmm ? `${baseDate}T${hhmm}:00Z` : "";
    const nextActual = { ...(actual || {}), [field]: nextIso };
    if (field === "std" || field === "sta" || field === "takeoff" || field === "landing") {
      const nextBloff = field === "std" ? hhmm : bloffHHMM;
      const nextBlon = field === "sta" ? hhmm : blonHHMM;
      const nextTo = field === "takeoff" ? hhmm : toHHMM;
      const nextLdg = field === "landing" ? hhmm : ldgHHMM;
      syncNightIfAuto(nextActual, nextTo, nextLdg, nextBloff, nextBlon);
    }
    const patch = { actual: nextActual };
    const hasBothTimes =
      Boolean(nextActual.std && String(nextActual.std).trim()) &&
      Boolean(nextActual.sta && String(nextActual.sta).trim());
    if (
      hasBothTimes &&
      nextActual.cancelled !== true &&
      sectorStatus !== "CANCELLED"
    ) {
      patch.status = "CONFIRMED";
      patch.statusManual = false;
    }
    updateCurrentSector(patch);
  };

  /* ═══ Action: COPY DATA FROM FW ═══ */
  const handleCopyFromFW = () => {
    const baseDate = sectorDate || new Date().toISOString().slice(0, 10);
    const stdVal = sectorStd || "12:00";
    const staVal = sectorSta || "13:30";

    const [sh, sm] = stdVal.split(":").map(Number);
    const [eh, em] = staVal.split(":").map(Number);

    let toMin = sh * 60 + sm + 10;
    let ldgMin = eh * 60 + em - 6;
    if (ldgMin < toMin) ldgMin = toMin + 30;

    const toHH = String(Math.floor((toMin % (24 * 60)) / 60)).padStart(2, "0");
    const toMM = String(toMin % 60).padStart(2, "0");
    const ldgHH = String(Math.floor((ldgMin % (24 * 60)) / 60)).padStart(2, "0");
    const ldgMM = String(ldgMin % 60).padStart(2, "0");

    const toVal = `${toHH}:${toMM}`;
    const ldgVal = `${ldgHH}:${ldgMM}`;
    const blockFuelVal = Number(sectorBlockFuel) || 8000;
    const durMins = calcDuration24(stdVal, staVal).minutes || 60;
    const estBurn = Math.round((durMins / 60) * 3200);
    const remainFuel = Math.max(0, blockFuelVal - estBurn);

    const nextActual = syncNightIfAuto(
      {
        ...(actual || {}),
        std: `${baseDate}T${stdVal}:00Z`,
        sta: `${baseDate}T${staVal}:00Z`,
        takeoff: `${baseDate}T${toVal}:00Z`,
        landing: `${baseDate}T${ldgVal}:00Z`,
        blockFuel: blockFuelVal,
        fuelUsed: estBurn,
        fuelRemaining: remainFuel,
        uplift: Number(sectorFuel?.uplift || 0),
        nightMode: actual?.nightMode || "auto",
      },
      toVal,
      ldgVal,
      stdVal,
      staVal
    );

    updateCurrentSector({
      actual: nextActual,
      status: "CONFIRMED",
      statusManual: false,
    });

    showToast(
      lbl(
        "✅ تم نسخ التوقيت والوقود المخطط إلى سجل هذا السكتر الفعلي",
        "✅ Planned schedule & fuel copied to sector Journey Log"
      ),
      "success"
    );
  };

  /* ═══ Assigned Crew Resolver (Per-Sector Independent, Deduplicated) ═══ */
  const rawSectorCrewSlots = isEditingMain
    ? Array.isArray(draft.crewSlots)
      ? draft.crewSlots
      : []
    : Array.isArray(currentLeg?.crewSlots)
    ? currentLeg.crewSlots
    : Array.isArray(draft.crewSlots)
    ? draft.crewSlots
    : [];
  const crewSlots = dedupeSectorCrewSlots(rawSectorCrewSlots, settingsPosList);

  const addCrewSlot = (pos = "firstOfficer") => {
    updateCurrentSector({
      crewSlots: [...crewSlots, { position: pos, crewId: "" }],
    });
  };

  const removeCrewSlot = (index) => {
    updateCurrentSector({
      crewSlots: crewSlots.filter((_, idx) => idx !== index),
    });
  };

  const updateCrewSlot = (index, updates) => {
    const nextSlots = [...crewSlots];
    nextSlots[index] = { ...nextSlots[index], ...updates };
    updateCurrentSector({ crewSlots: nextSlots });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
      />

      {/* Slide-out Drawer Panel */}
      <div
        className="relative w-full max-w-[540px] h-full shadow-2xl flex flex-col z-10 transition-transform duration-300 ease-out border-s dark:border-slate-800"
        style={{
          backgroundColor: "var(--bg-card)",
          color: "var(--text-primary)",
        }}
        dir={isRtl ? "rtl" : "ltr"}
      >
        {/* ═══ COMPACT TOP DRAWER HEADER ═══ */}
        <div
          className="px-2.5 py-1.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            borderColor: "var(--border-default)",
            backgroundColor: "var(--bg-app)",
          }}
        >
          <div className="min-w-0 flex items-center gap-2">
            <div className="w-6 h-6 rounded-md flex items-center justify-center shrink-0" style={{ background: "var(--brand-gradient)", color: "white" }}>
              <Plane className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-mono font-extrabold text-xs tracking-tight" style={{ color: "var(--brand-primary)" }}>
                  {sectorFlightNo || "FLIGHT"}
                </span>
                <span className="text-[10px] px-1.5 py-0.2 rounded font-bold bg-blue-500/10 text-blue-600 border border-blue-500/20 font-mono">
                  {sectorDate || "No Date"}
                </span>
                {sectorAcft && (
                  <span className="text-[10px] px-1.5 py-0.2 rounded font-bold bg-slate-500/10 text-slate-700 dark:text-slate-300 border border-slate-500/20 font-mono">
                    {sectorAcft}
                  </span>
                )}
                <span
                  className={`text-[9.5px] px-1.5 py-0.2 rounded font-bold uppercase ${
                    sectorStatus === "ARRIVED"
                      ? "bg-emerald-500/15 text-emerald-600 border border-emerald-500/30"
                      : sectorStatus === "CANCELLED"
                      ? "bg-rose-500/15 text-rose-600 border border-rose-500/30"
                      : sectorStatus === "DELAYED"
                      ? "bg-amber-500/15 text-amber-600 border border-amber-500/30"
                      : sectorStatus === "DEPARTED" || sectorStatus === "IN_FLIGHT"
                      ? "bg-sky-500/15 text-sky-600 border border-sky-500/30"
                      : "bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-500/30"
                  }`}
                >
                  {sectorStatus}
                </span>
              </div>
              <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1 font-mono tabular-nums">
                <span>{sectorStd}z</span>
                <span>{sectorDep || "—"}</span>
                <span>→</span>
                <span>{sectorArr || "—"}</span>
                <span>{sectorSta}z</span>
                <span className="text-slate-400">·</span>
                <span className="text-sky-600 dark:text-sky-400 font-bold">{sectorBlockDur.hhmm}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {canViewTripHistory && (
              <button
                type="button"
                onClick={() => setTripHistoryOpen(true)}
                className="p-1 rounded-md border hover:bg-sky-500/10 hover:text-sky-600 hover:border-sky-500/40 transition"
                style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                title={lbl("سجل تعديلات الرحلة", "Trip History")}
              >
                <History className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md border hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
              title={lbl("إغلاق", "Close")}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* ═══ COMPACT HORIZONTAL SEGMENTED NAVIGATION TABS ═══ */}
        <div
          className="px-2 py-1 border-b grid grid-cols-5 gap-1 shrink-0 select-none"
          style={{
            borderColor: "var(--border-default)",
            backgroundColor: "var(--bg-app)",
          }}
        >
          {[
            { id: "flight", label: lbl("الرحلة", "FLIGHT"), icon: Plane, color: "text-sky-500" },
            { id: "trip", label: lbl("البيانات", "TRIP"), icon: Briefcase, color: "text-indigo-500" },
            { id: "crew", label: lbl("الطاقم", "CREW"), icon: Users, color: "text-emerald-500", badge: crewSlots.length },
            { id: "docs", label: lbl("مستندات الرحلة", "DOCS"), icon: FileText, color: "text-amber-500", badge: flightDocuments.length },
            { id: "jl", label: lbl("المكتملة JL", "JL Log"), icon: CheckCircle2, color: "text-emerald-500", highlight: true },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            const IconComp = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-1 px-1 rounded-md flex items-center justify-center gap-1 transition text-[10.5px] font-bold border ${
                  isActive
                    ? "border-sky-500/60 bg-white dark:bg-slate-800 shadow-2xs"
                    : "border-transparent hover:bg-slate-200/50 dark:hover:bg-slate-800/50"
                }`}
                style={{
                  color: isActive ? "var(--brand-primary)" : "var(--text-muted)",
                }}
              >
                <IconComp className={`w-3.5 h-3.5 shrink-0 ${isActive ? tab.color : "opacity-75"}`} />
                <span className="truncate">{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="text-[9px] font-mono px-1 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold leading-tight">
                    {tab.badge}
                  </span>
                )}
                {tab.highlight && actual?.sta && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* ═══ MULTI-SECTOR BAR (IF FLIGHT HAS LEGS) ═══ */}
        {legs.length > 0 && (
          <div
            className="px-2.5 py-1 border-b flex items-center gap-1 overflow-x-auto text-[11px] shrink-0"
            style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}
          >
            <span className="text-[10px] font-bold text-slate-500 shrink-0 uppercase">
              {lbl("القطاعات:", "Sectors:")}
            </span>
            <button
              type="button"
              onClick={() => onChangeTargetLegIdx?.(-1)}
              className={`px-1.5 py-0.5 rounded font-bold transition shrink-0 flex items-center gap-1 text-[10.5px] border ${
                isEditingMain
                  ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
                  : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700"
              }`}
            >
              <span>S1</span>
              <span className="font-mono text-[9.5px]">({draft.dep || "—"}→{draft.arr || "—"})</span>
            </button>

            {legs.map((leg, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onChangeTargetLegIdx?.(idx)}
                className={`px-1.5 py-0.5 rounded font-bold transition shrink-0 flex items-center gap-1 text-[10.5px] border ${
                  targetLegIdx === idx
                    ? "bg-purple-600 text-white border-purple-600 shadow-2xs"
                    : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                }`}
              >
                <span>S{idx + 2}</span>
                <span className="font-mono text-[9.5px]">({leg.dep || "—"}→{leg.arr || "—"})</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                const prev = legs.length > 0 ? legs[legs.length - 1] : draft;
                const lastDep = prev?.arr || "";
                const prevSta = prev?.sta || "12:00";
                const [h, m] = String(prevSta).split(":").map(Number);
                const startM = Number.isNaN(h) ? 720 : h * 60 + (m || 0) + 45;
                const nextStd = `${String(Math.floor(startM / 60) % 24).padStart(2, "0")}:${String(startM % 60).padStart(2, "0")}`;
                const nextStaM = startM + 90;
                const nextSta = `${String(Math.floor(nextStaM / 60) % 24).padStart(2, "0")}:${String(nextStaM % 60).padStart(2, "0")}`;
                const newLeg = {
                  flightNo: draft.flightNo || "",
                  dep: lastDep,
                  arr: "",
                  date: prev?.date || draft.date || "",
                  std: nextStd,
                  sta: nextSta,
                  acft: draft.acft || "",
                  flightNature: prev?.flightNature || draft.flightNature || "PAX",
                  flightType: draft.flightType || "SCHEDULED",
                  status: "SCHEDULED",
                  pax: 0,
                  _customCrew: false,
                  crewSlots: Array.isArray(draft.crewSlots)
                    ? draft.crewSlots.map((s) => ({ ...s }))
                    : [],
                  notes: "",
                };
                updateDraft({ legs: [...legs, newLeg] });
                onChangeTargetLegIdx?.(legs.length);
              }}
              className="px-1.5 py-0.5 rounded text-[10.5px] font-bold text-sky-600 hover:bg-sky-50 dark:hover:bg-slate-800 transition flex items-center gap-0.5 shrink-0"
            >
              <Plus className="w-3 h-3" />
              <span>{lbl("قطاع", "Leg")}</span>
            </button>
          </div>
        )}

        {/* ═══ MAIN DRAWER CONTENT BODY ═══ */}
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* ═══ TAB CONTENT AREA (SINGLE-SCREEN COMPACT) ═══ */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {/* ─────────────────────────────────────────────────────────────
             * TAB 1: FLIGHT (بيانات الرحلة والقطاع النشط)
             * ───────────────────────────────────────────────────────────── */}
            {activeTab === "flight" && (
              <div className="space-y-2 animate-in fade-in duration-150">
                <div className="flex items-center justify-between pb-1 border-b gap-2 flex-wrap" style={{ borderColor: "var(--border-default)" }}>
                  <h3 className="text-[11px] font-bold flex items-center gap-1" style={{ color: "var(--text-primary)" }}>
                    <Plane className="w-3.5 h-3.5 text-sky-500" />
                    <span>
                      {isEditingMain
                        ? lbl("القطاع الأول (S1)", "Sector 1")
                        : lbl(`القطاع ${targetLegIdx + 2} (S${targetLegIdx + 2})`, `Sector ${targetLegIdx + 2}`)}
                    </span>
                  </h3>
                  <div className="flex items-center gap-2 flex-wrap">
                    <select
                      value={sectorStatus}
                      onChange={(e) => updateCurrentSector({ status: e.target.value })}
                      className="px-1.5 py-0.5 rounded text-[11px] font-bold border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                    >
                      {sectorStatus &&
                        !flightStatuses.some(
                          (s) => String(s.key).toUpperCase() === String(sectorStatus).toUpperCase()
                        ) && <option value={sectorStatus}>{sectorStatus}</option>}
                      {flightStatuses.map((st) => (
                        <option key={st.key} value={st.key}>
                          {lbl(`${st.ar || st.key} (${st.key})`, st.en || st.key)}
                        </option>
                      ))}
                    </select>

                    <div className="inline-flex p-0.5 rounded border bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => updateCurrentSector({ flightNature: "PAX" })}
                        className={`px-2 py-0.2 rounded text-[10.5px] font-bold transition ${
                          sectorNature === "PAX"
                            ? "bg-sky-600 text-white shadow-2xs"
                            : "text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        PAX
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCurrentSector({ flightNature: "FERRY", pax: 0 })}
                        className={`px-2 py-0.2 rounded text-[10.5px] font-bold transition ${
                          sectorNature === "FERRY"
                            ? "bg-amber-600 text-white shadow-2xs"
                            : "text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        FERRY
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                      {lbl("التاريخ", "Date")}
                    </label>
                    <input
                      type="date"
                      value={sectorDate}
                      onChange={(e) => updateCurrentSector({ date: e.target.value })}
                      className="w-full px-1.5 h-7 text-xs rounded border font-mono bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                      {lbl("رقم الرحلة", "Flight No")}
                    </label>
                    <input
                      type="text"
                      value={sectorFlightNo}
                      onChange={(e) => updateCurrentSector({ flightNo: e.target.value.toUpperCase() })}
                      placeholder="GAK880"
                      className="w-full px-2 h-7 text-xs rounded border font-mono font-bold uppercase bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                      Rule
                    </label>
                    <select
                      value={draft.flightRule || "I"}
                      onChange={(e) => updateDraft({ flightRule: e.target.value })}
                      className="w-full px-1.5 h-7 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 font-bold"
                    >
                      <option value="I">I - IFR</option>
                      <option value="V">V - VFR</option>
                      <option value="Y">Y - IFR/VFR</option>
                      <option value="Z">Z - VFR/IFR</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                      ICAO Type
                    </label>
                    <select
                      value={draft.icaoType || "S"}
                      onChange={(e) => updateDraft({ icaoType: e.target.value })}
                      className="w-full px-1.5 h-7 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 font-bold"
                    >
                      <option value="S">S - Sched</option>
                      <option value="N">N - Non-Sched</option>
                      <option value="G">G - Gen Av</option>
                      <option value="M">M - Military</option>
                      <option value="X">X - Other</option>
                    </select>
                  </div>
                </div>

                {/* Departure & Arrival Sector */}
                <div className="p-2 rounded-lg border bg-slate-50/60 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-600 dark:text-slate-300 flex items-center gap-1">
                        <PlaneTakeoff className="w-3 h-3 text-sky-500" />
                        <span>{lbl("مطار الإقلاع (ADEP)", "ADEP")}</span>
                      </label>
                      <AirportInput
                        value={sectorDep}
                        onChange={(val) => updateCurrentSector({ dep: val })}
                      />
                    </div>

                    <div>
                      <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-600 dark:text-slate-300 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-sky-500" />
                        <span>{lbl("الإقلاع STD (4D)", "STD (UTC)")}</span>
                      </label>
                      <Time24Input
                        value={sectorStd}
                        onChange={(val) => updateCurrentSector({ std: val })}
                        compact={true}
                        showNowButton={false}
                      />
                    </div>

                    <div>
                      <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-600 dark:text-slate-300 flex items-center gap-1">
                        <PlaneLanding className="w-3 h-3 text-indigo-500" />
                        <span>{lbl("مطار الوصول (ADES)", "ADES")}</span>
                      </label>
                      <AirportInput
                        value={sectorArr}
                        onChange={(val) => updateCurrentSector({ arr: val })}
                      />
                    </div>

                    <div>
                      <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-600 dark:text-slate-300 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-indigo-500" />
                        <span>{lbl("الوصول STA (4D)", "STA (UTC)")}</span>
                      </label>
                      <Time24Input
                        value={sectorSta}
                        onChange={(val) => updateCurrentSector({ sta: val })}
                        compact={true}
                        showNowButton={false}
                      />
                    </div>
                  </div>

                  {/* Calculated Durations Banner */}
                  <div className="pt-1 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[10.5px] font-bold">
                    <span className="text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-sky-500" />
                      <span>{lbl("مدة الرحلة المخططة (Block):", "Planned Block:")}</span>
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 font-mono tabular-nums text-[11px]">
                      {sectorBlockDur.hhmm} ({sectorBlockDur.minutes} min)
                    </span>
                  </div>
                </div>

                {/* Alternates & Nav specs in single compact grid */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                      ALTN 1
                    </label>
                    <AirportInput
                      value={sectorAltn}
                      onChange={(v) => updateCurrentSector({ altn: v })}
                    />
                  </div>

                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                      ALTN 2
                    </label>
                    <AirportInput
                      value={sectorAltn2}
                      onChange={(v) => updateCurrentSector({ altn2: v })}
                    />
                  </div>

                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                      Dist (NM)
                    </label>
                    <input
                      type="number"
                      value={sectorDistance}
                      onChange={(e) => updateCurrentSector({ distance: e.target.value })}
                      placeholder="384"
                      className="w-full px-2 h-7 text-xs rounded border font-mono bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                      Rotation
                    </label>
                    <input
                      type="text"
                      value={draft.rotation || "00:20"}
                      onChange={(e) => updateDraft({ rotation: e.target.value })}
                      className="w-full px-2 h-7 text-xs rounded border font-mono bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                      Base
                    </label>
                    <input
                      type="text"
                      value={draft.base || "Default"}
                      onChange={(e) => updateDraft({ base: e.target.value })}
                      className="w-full px-2 h-7 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ─────────────────────────────────────────────────────────────
             * TAB 2: TRIP (بيانات العميل، النوع، الملاحظات)
             * ───────────────────────────────────────────────────────────── */}
            {activeTab === "trip" && (
              <div className="space-y-2 animate-in fade-in duration-150">
                <div className="flex items-center justify-between pb-1 border-b" style={{ borderColor: "var(--border-default)" }}>
                  <h3 className="text-[11px] font-bold flex items-center gap-1" style={{ color: "var(--text-primary)" }}>
                    <Briefcase className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{lbl("بيانات الرحلة، العميل والتصاريح", "Trip & Client Details")}</span>
                  </h3>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                      {lbl("رقم الطلب", "Trip No")}
                    </label>
                    <input
                      type="text"
                      value={draft.tripNo || ""}
                      onChange={(e) => updateDraft({ tripNo: e.target.value })}
                      placeholder="TR-2026-001"
                      className="w-full px-2 h-7 text-xs rounded border font-mono bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                      {lbl("الحالة", "Status")}
                    </label>
                    <select
                      value={sectorStatus}
                      onChange={(e) => updateCurrentSector({ status: e.target.value })}
                      className="w-full px-1.5 h-7 text-xs rounded border font-bold bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                    >
                      {sectorStatus &&
                        !flightStatuses.some(
                          (s) => String(s.key).toUpperCase() === String(sectorStatus).toUpperCase()
                        ) && <option value={sectorStatus}>{sectorStatus}</option>}
                      {flightStatuses.map((st) => (
                        <option key={st.key} value={st.key}>
                          {lbl(`${st.ar || st.key} (${st.key})`, st.en || st.key)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                      {lbl("نوع التشغيل", "Flight Type")}
                    </label>
                    <select
                      value={sectorFlightType}
                      onChange={(e) => updateCurrentSector({ flightType: e.target.value })}
                      className="w-full px-1.5 h-7 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 font-bold"
                    >
                      {sectorFlightType &&
                        !flightTypes.some(
                          (ft) => String(ft.key).toUpperCase() === String(sectorFlightType).toUpperCase()
                        ) && <option value={sectorFlightType}>{sectorFlightType}</option>}
                      {flightTypes.map((ft) => (
                        <option key={ft.key} value={ft.key}>
                          {lbl(ft.ar || ft.key, ft.en || ft.key)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Building2 className="w-3 h-3 text-slate-500" />
                      <span>{lbl("العميل", "Client")}</span>
                    </label>
                    <input
                      type="text"
                      value={draft.client || ""}
                      onChange={(e) => updateDraft({ client: e.target.value })}
                      placeholder="Waha Oil / Mellitah / NOC"
                      className="w-full px-2 h-7 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                    />
                  </div>

                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <UserCheck className="w-3 h-3 text-slate-500" />
                      <span>{lbl("المسؤول التشغيلي", "Dispatcher")}</span>
                    </label>
                    <input
                      type="text"
                      value={draft.assignee || ""}
                      onChange={(e) => updateDraft({ assignee: e.target.value })}
                      placeholder="Dispatch Desk"
                      className="w-full px-2 h-7 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                    />
                  </div>
                </div>

                {/* ═══ Flight Permits: Departure, Landing & Overflight ═══ */}
                <div
                  className="p-2 rounded-lg border space-y-1.5 bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-200/80 dark:border-emerald-800/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>{lbl("تصاريح الرحلة (الإقلاع · الهبوط · العبور)", "Flight Permits (DEP · LDG · OVF)")}</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    <div>
                      <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                        {lbl("تصريح الإقلاع", "Departure Permit")}
                      </label>
                      <input
                        type="text"
                        value={sectorDeparturePermit}
                        disabled={!canEdit}
                        onChange={(e) => updateCurrentSector({ departurePermit: e.target.value })}
                        placeholder={lbl("رقم/حالة تصريح الإقلاع", "DEP Permit Ref / OK")}
                        className="w-full px-2 h-7 text-xs rounded border font-mono bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                      />
                    </div>
                    <div>
                      <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                        {lbl("تصريح الهبوط", "Landing Permit")}
                      </label>
                      <input
                        type="text"
                        value={sectorLandingPermit}
                        disabled={!canEdit}
                        onChange={(e) => updateCurrentSector({ landingPermit: e.target.value })}
                        placeholder={lbl("رقم/حالة تصريح الهبوط", "LDG Permit Ref / OK")}
                        className="w-full px-2 h-7 text-xs rounded border font-mono bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                      />
                    </div>
                    <div>
                      <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                        {lbl("تصريح العبور", "Overflight Permit")}
                      </label>
                      <input
                        type="text"
                        value={sectorOverflightPermit}
                        disabled={!canEdit}
                        onChange={(e) => updateCurrentSector({ overflightPermit: e.target.value })}
                        placeholder={lbl("رقم/دول تصريح العبور", "Overflight Permit Ref")}
                        className="w-full px-2 h-7 text-xs rounded border font-mono bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                      {lbl("تفاصيل/مرجع التصاريح العام", "General Permits Notes")}
                    </label>
                    <input
                      type="text"
                      value={sectorPermits}
                      disabled={!canEdit}
                      onChange={(e) => updateCurrentSector({ permits: e.target.value })}
                      placeholder={lbl("ملاحظات إضافية للتصاريح...", "Additional permit reference or FIR clearance...")}
                      className="w-full px-2 h-7 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                    {lbl("المناولة الأرضية والخدمات", "Handling & Services")}
                  </label>
                  <textarea
                    rows={2}
                    value={sectorServices}
                    onChange={(e) => updateCurrentSector({ services: e.target.value })}
                    placeholder={lbl("المناولة والخدمات...", "Handling & services...")}
                    className="w-full px-2 py-1 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 resize-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-1.5 pt-1 border-t" style={{ borderColor: "var(--border-default)" }}>
                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-amber-700 dark:text-amber-400">
                      {lbl("الملاحظات الخاصة", "Private Notes")}
                    </label>
                    <textarea
                      rows={2}
                      value={draft.privateNotes || ""}
                      onChange={(e) => updateDraft({ privateNotes: e.target.value })}
                      placeholder={lbl("VIP، تعليمات داخلية...", "Special flight notes...")}
                      className="w-full px-2 py-1 text-xs rounded border bg-amber-50/40 dark:bg-amber-950/20 border-amber-300/70 dark:border-amber-700/60 resize-none focus:ring-1 focus:ring-amber-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[9.5px] font-bold uppercase mb-0.5 text-slate-500 dark:text-slate-400">
                      {lbl("ملاحظات السكتر", "Sector Notes")}
                    </label>
                    <textarea
                      rows={2}
                      value={sectorNotes}
                      onChange={(e) => updateCurrentSector({ notes: e.target.value })}
                      placeholder={lbl("ملاحظات السكتر...", "Sector notes...")}
                      className="w-full px-2 py-1 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 resize-none"
                    />
                  </div>
                </div>

                {/* ═══ Airport Ground Handling Selector, Service Company Info & Airport Movements ═══ */}
                <div className="pt-2 border-t space-y-2" style={{ borderColor: "var(--border-default)" }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                      <Building2 className="w-3.5 h-3.5 text-sky-500" />
                      <span>{lbl("شركات الهاندلينج والحركات المسجلة بالمطارات", "Airport Handling & Movements")}</span>
                    </span>
                  </div>

                  {["dep", "arr"].map((side) => {
                    const isDep = side === "dep";
                    const icao = String(isDep ? sectorDep : sectorArr || "").trim().toUpperCase();
                    const fieldKey = isDep ? "depHandling" : "arrHandling";
                    const infoKey = isDep ? "depHandlingInfo" : "arrHandlingInfo";
                    const currentCompany = isDep ? sectorDepHandling : sectorArrHandling;
                    const currentInfo = isDep ? sectorDepHandlingInfo : sectorArrHandlingInfo;

                    const gsCache = readSheetCache("GroundServicesLog", {});
                    const { movements, companies, allDatabaseCompanies } = getAirportMovementsAndHandlers(
                      icao,
                      flights,
                      gsCache,
                      handlingCatalog,
                      effectiveSettings
                    );
                    const databasePool =
                      Array.isArray(allDatabaseCompanies) && allDatabaseCompanies.length > 0
                        ? allDatabaseCompanies
                        : companies;
                    const otherDatabaseCompanies = databasePool.filter(
                      (dbComp) =>
                        !companies.some(
                          (c) => c.name.toLowerCase() === dbComp.name.toLowerCase()
                        )
                    );

                    const matchedCompany =
                      companies.find(
                        (c) => c.name.toLowerCase() === String(currentCompany || "").trim().toLowerCase()
                      ) ||
                      databasePool.find(
                        (c) => c.name.toLowerCase() === String(currentCompany || "").trim().toLowerCase()
                      );
                    const displayInfo = currentInfo || matchedCompany || null;
                    const isMovementsOpen = Boolean(expandedMovements[side]);
                    const isEditingCompany = editingCompanySide === side;

                    const autoLinkCompanyToDatabase2 = (companyName, infoObj = null) => {
                      const cleanName = String(companyName || "").trim();
                      if (!cleanName) return;
                      const alreadyRegisteredHere = (handlingCatalog || []).some((entry) => {
                        const entryAirport = String(entry?.airport || "").trim().toUpperCase();
                        return (
                          String(entry?.name || "").trim().toLowerCase() === cleanName.toLowerCase() &&
                          (!icao || entryAirport === icao || entryAirport === "ALL")
                        );
                      });
                      if (!alreadyRegisteredHere) {
                        saveHandlingCompany({
                          airport: icao || "ALL",
                          name: cleanName,
                          phone: infoObj?.phone || "",
                          vhf: infoObj?.vhf || "",
                          email: infoObj?.email || "",
                          contactPerson: infoObj?.contactPerson || "",
                          servicesNotes: infoObj?.servicesNotes || "",
                        })
                          .then((updated) => {
                            if (Array.isArray(updated)) setHandlingCatalog(updated);
                          })
                          .catch(() => {});
                      }
                    };

                    const selectCompanyForSide = (compObjOrName) => {
                      if (!compObjOrName) return;
                      if (typeof compObjOrName === "string") {
                        const found = databasePool.find(
                          (c) => c.name.toLowerCase() === compObjOrName.trim().toLowerCase()
                        );
                        const nextInfo = found
                          ? {
                              name: found.name,
                              phone: found.phone || "",
                              vhf: found.vhf || "",
                              email: found.email || "",
                              contactPerson: found.contactPerson || "",
                              servicesNotes: found.servicesNotes || "",
                            }
                          : null;
                        updateCurrentSector({
                          [fieldKey]: compObjOrName,
                          [infoKey]: nextInfo,
                        });
                        autoLinkCompanyToDatabase2(compObjOrName, nextInfo);
                      } else {
                        const nextInfo = {
                          name: compObjOrName.name,
                          phone: compObjOrName.phone || "",
                          vhf: compObjOrName.vhf || "",
                          email: compObjOrName.email || "",
                          contactPerson: compObjOrName.contactPerson || "",
                          servicesNotes: compObjOrName.servicesNotes || "",
                        };
                        updateCurrentSector({
                          [fieldKey]: compObjOrName.name,
                          [infoKey]: nextInfo,
                        });
                        autoLinkCompanyToDatabase2(compObjOrName.name, nextInfo);
                      }
                    };

                    return (
                      <div
                        key={side}
                        className="p-2 rounded-lg border bg-slate-50/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold">
                            {isDep ? (
                              <PlaneTakeoff className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                            ) : (
                              <PlaneLanding className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            )}
                            <span>
                              {isDep ? lbl("مطار الإقلاع", "Departure") : lbl("مطار الهبوط", "Arrival")}:
                            </span>
                            <span className="font-mono font-black px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400">
                              {icao || "—"}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedMovements((prev) => ({ ...prev, [side]: !prev[side] }))
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-sky-400 transition"
                          >
                            <History className="w-3 h-3 text-sky-500" />
                            <span>
                              {lbl("حركات المطار", "Movements")} ({movements.length})
                            </span>
                            {isMovementsOpen ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                        </div>

                        {/* Combo Selector (Registered / Discovered Companies + Manual Text Input) */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <div>
                            <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">
                              {lbl("اختيار شركة الهاندلينج", "Select Handling Company")}
                            </label>
                            <select
                              value={
                                databasePool.some(
                                  (c) =>
                                    c.name.toLowerCase() === String(currentCompany || "").trim().toLowerCase()
                                )
                                  ? currentCompany
                                  : ""
                              }
                              onChange={(e) => {
                                if (e.target.value) selectCompanyForSide(e.target.value);
                              }}
                              disabled={!canEdit}
                              className="w-full h-7 px-1.5 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 font-medium"
                            >
                              <option value="">
                                {databasePool.length > 0
                                  ? lbl(
                                      `-- اختر (${companies.length} بالمطار · ${databasePool.length} بقاعدة البيانات) --`,
                                      `-- Select (${companies.length} at ${icao || "airport"} · ${databasePool.length} total DB) --`
                                    )
                                  : lbl("-- لا توجد شركات مسجلة بعد --", "-- No companies registered yet --")}
                              </option>
                              {companies.length > 0 && (
                                <optgroup label={lbl(`شركات مطار ${icao || "المحدد"} (${companies.length})`, `${icao || "Selected"} Airport Handlers (${companies.length})`)}>
                                  {companies.map((c) => (
                                    <option key={`apt-${c.id}`} value={c.name}>
                                      {c.name}
                                      {c.movementsCount > 0 ? ` (${c.movementsCount})` : ""}
                                      {c.phone ? ` · ${c.phone}` : ""}
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                              {otherDatabaseCompanies.length > 0 && (
                                <optgroup label={lbl(`كل شركات الخدمات بقاعدة البيانات 2 (${otherDatabaseCompanies.length})`, `All Service Companies in DB2 (${otherDatabaseCompanies.length})`)}>
                                  {otherDatabaseCompanies.map((c) => {
                                    const apList = (Array.isArray(c.airports) ? c.airports : [c.airport])
                                      .filter((x) => x && x !== "ALL")
                                      .slice(0, 3)
                                      .join(", ");
                                    return (
                                      <option key={`db-${c.id}`} value={c.name}>
                                        {c.name}
                                        {apList ? ` [${apList}]` : ""}
                                        {c.phone ? ` · ${c.phone}` : ""}
                                      </option>
                                    );
                                  })}
                                </optgroup>
                              )}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">
                              {lbl("أو كتابة الشركة يدوياً (تحديث تلقائي)", "Or type manually (auto-sync DB2)")}
                            </label>
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={currentCompany}
                                disabled={!canEdit}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const matched = databasePool.find(
                                    (c) => c.name.toLowerCase() === val.trim().toLowerCase()
                                  );
                                  updateCurrentSector({
                                    [fieldKey]: val,
                                    [infoKey]: matched
                                      ? {
                                          name: matched.name,
                                          phone: matched.phone || "",
                                          vhf: matched.vhf || "",
                                          email: matched.email || "",
                                          contactPerson: matched.contactPerson || "",
                                          servicesNotes: matched.servicesNotes || "",
                                        }
                                      : currentInfo,
                                  });
                                }}
                                onBlur={(e) => {
                                  const cleanVal = String(e.target.value || "").trim();
                                  if (cleanVal && canEdit) {
                                    autoLinkCompanyToDatabase2(cleanVal, displayInfo);
                                  }
                                }}
                                placeholder={lbl("اسم شركة الخدمات الأرضية...", "Handling / FBO company name...")}
                                className="flex-1 min-w-0 h-7 px-2 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                              />
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isEditingCompany) {
                                      setEditingCompanySide(null);
                                    } else {
                                      setEditingCompanySide(side);
                                      setCompanyForm({
                                        name: currentCompany || displayInfo?.name || "",
                                        phone: displayInfo?.phone || "",
                                        vhf: displayInfo?.vhf || "",
                                        email: displayInfo?.email || "",
                                        contactPerson: displayInfo?.contactPerson || "",
                                        servicesNotes: displayInfo?.servicesNotes || "",
                                      });
                                    }
                                  }}
                                  className="h-7 px-2 rounded border text-[10px] font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30 hover:bg-sky-500/20 whitespace-nowrap shrink-0"
                                  title={lbl("إضافة أو تعديل معلومات شركة الخدمات", "Add / edit service company info")}
                                >
                                  {isEditingCompany
                                    ? lbl("إغلاق", "Close")
                                    : lbl("+ بيانات الشركة", "+ Info")}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Service Company Info Summary Card */}
                        {displayInfo && (displayInfo.phone || displayInfo.vhf || displayInfo.email || displayInfo.contactPerson || displayInfo.servicesNotes) && !isEditingCompany && (
                          <div className="p-2 rounded border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-[10.5px] space-y-1">
                            <div className="flex items-center justify-between gap-2 font-bold text-slate-700 dark:text-slate-200">
                              <span>
                                {lbl("معلومات شركة الخدمات:", "Service Company Info:")}{" "}
                                <span className="text-sky-600 dark:text-sky-400">{displayInfo.name || currentCompany}</span>
                              </span>
                              {matchedCompany?.movementsCount > 0 && (
                                <span className="text-[9.5px] font-mono text-slate-500">
                                  {matchedCompany.movementsCount} {lbl("حركة سابقة", "prior mvmt")}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                              {displayInfo.contactPerson && (
                                <span className="inline-flex items-center gap-1">
                                  <UserCheck className="w-3 h-3 text-slate-400" />
                                  {displayInfo.contactPerson}
                                </span>
                              )}
                              {displayInfo.phone && (
                                <span className="inline-flex items-center gap-1">
                                  <Phone className="w-3 h-3 text-emerald-500" />
                                  {displayInfo.phone}
                                </span>
                              )}
                              {displayInfo.vhf && (
                                <span className="inline-flex items-center gap-1">
                                  <Radio className="w-3 h-3 text-sky-500" />
                                  VHF {displayInfo.vhf}
                                </span>
                              )}
                              {displayInfo.email && (
                                <span className="inline-flex items-center gap-1">
                                  <Mail className="w-3 h-3 text-indigo-500" />
                                  {displayInfo.email}
                                </span>
                              )}
                            </div>
                            {displayInfo.servicesNotes && (
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                {displayInfo.servicesNotes}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Inline Editor to Save/Update Service Company Info */}
                        {isEditingCompany && (
                          <div className="p-2 rounded border bg-white dark:bg-slate-900 border-sky-400/50 space-y-1.5 animate-in fade-in duration-150">
                            <div className="text-[10.5px] font-bold text-sky-600 dark:text-sky-400">
                              {lbl(`حفظ معلومات شركة الخدمات لمطار ${icao || "العام"}`, `Save Service Company Info (${icao || "ALL"})`)}
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                value={companyForm.name}
                                onChange={(e) => setCompanyForm((p) => ({ ...p, name: e.target.value }))}
                                placeholder={lbl("اسم الشركة *", "Company Name *")}
                                className="h-7 px-2 text-xs rounded border bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700"
                              />
                              <input
                                type="text"
                                value={companyForm.contactPerson}
                                onChange={(e) => setCompanyForm((p) => ({ ...p, contactPerson: e.target.value }))}
                                placeholder={lbl("المسؤول / المشرف", "Contact Person")}
                                className="h-7 px-2 text-xs rounded border bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700"
                              />
                              <input
                                type="text"
                                value={companyForm.phone}
                                onChange={(e) => setCompanyForm((p) => ({ ...p, phone: e.target.value }))}
                                placeholder={lbl("رقم الهاتف", "Phone / Ops Tel")}
                                className="h-7 px-2 text-xs font-mono rounded border bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700"
                              />
                              <input
                                type="text"
                                value={companyForm.vhf}
                                onChange={(e) => setCompanyForm((p) => ({ ...p, vhf: e.target.value }))}
                                placeholder={lbl("تردد VHF", "VHF Freq (131.5)")}
                                className="h-7 px-2 text-xs font-mono rounded border bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700"
                              />
                              <input
                                type="email"
                                value={companyForm.email}
                                onChange={(e) => setCompanyForm((p) => ({ ...p, email: e.target.value }))}
                                placeholder={lbl("البريد الإلكتروني", "Email")}
                                className="col-span-2 h-7 px-2 text-xs font-mono rounded border bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700"
                              />
                              <input
                                type="text"
                                value={companyForm.servicesNotes}
                                onChange={(e) => setCompanyForm((p) => ({ ...p, servicesNotes: e.target.value }))}
                                placeholder={lbl("تفاصيل الخدمات / الوقود / الملاحظات", "Services, GPU, Fuel, Ramp notes...")}
                                className="col-span-2 h-7 px-2 text-xs rounded border bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700"
                              />
                            </div>
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingCompanySide(null)}
                                className="px-2.5 py-1 rounded border text-[10.5px] font-bold text-slate-500 border-slate-300 dark:border-slate-700"
                              >
                                {lbl("إلغاء", "Cancel")}
                              </button>
                              <button
                                type="button"
                                disabled={savingCompany || !companyForm.name.trim()}
                                onClick={async () => {
                                  setSavingCompany(true);
                                  try {
                                    const updatedList = await saveHandlingCompany({
                                      airport: icao,
                                      ...companyForm,
                                    });
                                    setHandlingCatalog(updatedList);
                                    selectCompanyForSide({
                                      name: companyForm.name.trim(),
                                      phone: companyForm.phone.trim(),
                                      vhf: companyForm.vhf.trim(),
                                      email: companyForm.email.trim(),
                                      contactPerson: companyForm.contactPerson.trim(),
                                      servicesNotes: companyForm.servicesNotes.trim(),
                                    });
                                    setEditingCompanySide(null);
                                    showToast(lbl("✅ تم حفظ معلومات شركة الخدمات", "✅ Service company saved"), "success");
                                  } catch (err) {
                                    showToast(err?.message || "Failed", "error");
                                  } finally {
                                    setSavingCompany(false);
                                  }
                                }}
                                className="px-3 py-1 rounded text-[10.5px] font-bold bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50"
                              >
                                {savingCompany ? lbl("جاري الحفظ...", "Saving...") : lbl("حفظ واستخدام", "Save & Apply")}
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Recorded Movements Table for This Airport */}
                        {isMovementsOpen && (
                          <div className="border rounded bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                            {movements.length === 0 ? (
                              <div className="p-2.5 text-center text-[10.5px] text-slate-400">
                                {lbl(
                                  `لا توجد حركات مسجلة في مطار ${icao || "—"} بعد`,
                                  `No recorded movements at ${icao || "this airport"} yet`
                                )}
                              </div>
                            ) : (
                              movements.slice(0, 40).map((mv) => (
                                <div
                                  key={mv.key}
                                  className="px-2 py-1.5 flex items-center justify-between gap-2 text-[10px] hover:bg-slate-50 dark:hover:bg-slate-900/60"
                                >
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    <div className="flex items-center gap-1.5 font-mono flex-wrap">
                                      <span className="font-bold text-sky-600 dark:text-sky-400">{mv.flightNo}</span>
                                      <span className="text-slate-500">{mv.date || "—"}</span>
                                      <span className="font-bold text-slate-700 dark:text-slate-200">
                                        {mv.dep}→{mv.arr}
                                      </span>
                                      <span className="px-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold">
                                        {mv.role}
                                      </span>
                                      <span className="text-slate-500">{mv.acft}</span>
                                      {mv.schedTime && (
                                        <span className="text-slate-500">{mv.schedTime}Z</span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 truncate">
                                      <span>
                                        {lbl("الهاندلنج:", "Handler:")}{" "}
                                        <strong className="text-slate-700 dark:text-slate-200">
                                          {mv.handlerCompany || "—"}
                                        </strong>
                                      </span>
                                      {mv.supervisorName && (
                                        <span>· {lbl("المشرف:", "Sup:")} {mv.supervisorName}</span>
                                      )}
                                    </div>
                                  </div>
                                  {canEdit && mv.handlerCompany && (
                                    <button
                                      type="button"
                                      onClick={() => selectCompanyForSide(mv.handlerCompany)}
                                      className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 shrink-0"
                                      title={lbl("اختيار هذه الشركة للرحلة", "Use this handling company")}
                                    >
                                      {lbl("اختيار", "Use")}
                                    </button>
                                  )}
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ─────────────────────────────────────────────────────────────
             * TAB 3: CREW (طاقم الرحلة والتعيينات مطابق للصورة رقم 5)
             * ───────────────────────────────────────────────────────────── */}
            {activeTab === "crew" && (() => {
              const allSettingsPositions = (settingsPosList || []).map((sp) => {
                const code = String(sp.short || sp.key || "").trim().toUpperCase();
                const key = String(sp.key || code).trim();
                return {
                  code,
                  label: lbl(sp.ar || sp.en || code, sp.en || sp.ar || code),
                  role: key,
                  key,
                };
              });

              const sectorOrderKey = isEditingMain ? "main" : `leg_${targetLegIdx}`;
              const defaultKeysForAcft = getAircraftDefaultPositions(sectorAcft, fleet, effectiveSettings);
              const defaultCodesForAcft = defaultKeysForAcft
                .map((k) => resolveDrawerPosCode(k, settingsPosList))
                .filter(Boolean);

              const activeCodesOrder = (() => {
                const explicitOrder = sectorPosOrderMap[sectorOrderKey];
                const seedCodes =
                  Array.isArray(explicitOrder) && explicitOrder.length > 0
                    ? [...explicitOrder]
                    : [
                        ...defaultCodesForAcft,
                        ...(crewSlots || [])
                          .map((s) => resolveDrawerPosCode(s.position, settingsPosList))
                          .filter(Boolean),
                      ];
                // Ensure any assigned slot position is always visible
                (crewSlots || []).forEach((s) => {
                  const c = resolveDrawerPosCode(s?.position, settingsPosList);
                  if (c && !seedCodes.includes(c)) seedCodes.push(c);
                });
                const unique = [];
                seedCodes.forEach((c) => {
                  if (c && !unique.includes(c) && allSettingsPositions.some((p) => p.code === c)) {
                    unique.push(c);
                  }
                });
                return unique.length > 0
                  ? unique
                  : allSettingsPositions.slice(0, 2).map((p) => p.code);
              })();

              const allDisplayPositions = activeCodesOrder
                .map((c) => allSettingsPositions.find((p) => p.code === c))
                .filter(Boolean);
              const remainingAddPositions = allSettingsPositions.filter(
                (p) => !activeCodesOrder.includes(p.code)
              );

              const applyNewPosOrder = (nextCodesOrder, nextSlotsOverride = null) => {
                setSectorPosOrderMap((prev) => ({
                  ...prev,
                  [sectorOrderKey]: nextCodesOrder,
                  ...(isEditingMain
                    ? Object.fromEntries(
                        (draft.legs || [])
                          .map((leg, li) => (!leg?._customCrew ? [`leg_${li}`, nextCodesOrder] : null))
                          .filter(Boolean)
                      )
                    : {}),
                }));
                const sourceSlots = nextSlotsOverride || crewSlots;
                const reorderedSlots = [];
                nextCodesOrder.forEach((c) => {
                  const found = sourceSlots.find(
                    (s) => s && resolveDrawerPosCode(s.position, settingsPosList) === c
                  );
                  if (found && found.crewId) {
                    reorderedSlots.push({ ...found, position: c });
                  }
                });
                updateCurrentSector({ crewSlots: dedupeSectorCrewSlots(reorderedSlots, settingsPosList) });
              };

              const handleMoveDrawerPos = (idx, delta) => {
                const nextOrder = moveArrayItem(activeCodesOrder, idx, delta);
                applyNewPosOrder(nextOrder);
              };

              const handleAddDrawerPosition = (codeToAdd) => {
                if (!codeToAdd || activeCodesOrder.includes(codeToAdd)) return;
                setSectorPosOrderMap((prev) => ({
                  ...prev,
                  [sectorOrderKey]: [...activeCodesOrder, codeToAdd],
                }));
                setAddPosPickCode("");
              };

              const handleResetToAcftDefaults = () => {
                applyNewPosOrder(defaultCodesForAcft);
                showToast(
                  lbl(
                    `✅ تم تحميل الوظائف الافتراضية للطائرة ${sectorAcft || ""}`,
                    `✅ Loaded default positions for ${sectorAcft || "aircraft"}`
                  ),
                  "success"
                );
              };

              // Strictly match slot by resolved position code
              const getSlotForPos = (pos) => {
                if (!Array.isArray(crewSlots)) return null;
                return crewSlots.find(
                  (s) => s && resolveDrawerPosCode(s.position, settingsPosList) === pos.code
                );
              };

              // Assign member to position (S1 auto-syncs to non-custom legs, strict 1-position-per-member)
              const handleAssign = (pos, memberId) => {
                const baseSlots = dedupeSectorCrewSlots(crewSlots, settingsPosList);
                const pCode = pos.code;
                const existingIdx = baseSlots.findIndex(
                  (s) => resolveDrawerPosCode(s.position, settingsPosList) === pCode
                );

                if (memberId) {
                  const alreadyAssignedInAnotherPos = baseSlots.some((s, idx) => {
                    if (!s || !s.crewId) return false;
                    if (idx === existingIdx) return false;
                    return String(s.crewId) === String(memberId);
                  });
                  if (alreadyAssignedInAnotherPos) {
                    showToast(
                      lbl(
                        "⚠️ لا يمكن تعيين نفس العضو لأكثر من وظيفة في نفس السكتر",
                        "⚠️ Same member cannot occupy two positions in one sector"
                      ),
                      "warning"
                    );
                    return;
                  }
                }

                const nextSlots = [...baseSlots];
                if (existingIdx >= 0) {
                  if (!memberId) {
                    nextSlots.splice(existingIdx, 1);
                  } else {
                    nextSlots[existingIdx] = {
                      ...nextSlots[existingIdx],
                      position: pCode,
                      crewId: String(memberId),
                    };
                  }
                } else if (memberId) {
                  nextSlots.push({
                    position: pCode,
                    crewId: String(memberId),
                  });
                }

                // Order saved crewSlots according to activeCodesOrder
                const orderedNext = [];
                activeCodesOrder.forEach((c) => {
                  const m = nextSlots.find((s) => resolveDrawerPosCode(s.position, settingsPosList) === c);
                  if (m && m.crewId) orderedNext.push(m);
                });
                nextSlots.forEach((s) => {
                  const c = resolveDrawerPosCode(s.position, settingsPosList);
                  if (s.crewId && !orderedNext.some((o) => resolveDrawerPosCode(o.position, settingsPosList) === c)) {
                    orderedNext.push(s);
                  }
                });

                const updates = { crewSlots: dedupeSectorCrewSlots(orderedNext, settingsPosList) };

                // Auto-set PIC if CPT assigned
                if ((pos.code === "CPT" || pos.key === "captain") && memberId && !sectorPic) {
                  const mem = crew.find((c) => String(c.id) === String(memberId));
                  if (mem) {
                    updates.pic = mem.empNo ? String(mem.empNo).replace(/^#/, "") : mem.id;
                  }
                }

                updateCurrentSector(updates);
                setEditingPosKey(null);
              };

              // Clear slot
              const handleClear = (pos) => {
                const filtered = dedupeSectorCrewSlots(crewSlots, settingsPosList).filter(
                  (s) => resolveDrawerPosCode(s.position, settingsPosList) !== pos.code
                );
                updateCurrentSector({ crewSlots: filtered });
                setEditingPosKey(null);
              };

              // Active assigned crew (deduplicated by member id)
              const assignedPilotsMap = new Map();
              (crewSlots || []).forEach((s) => {
                if (!s?.crewId) return;
                const mem = crew.find((c) => String(c.id) === String(s.crewId));
                if (mem && !assignedPilotsMap.has(String(mem.id))) {
                  assignedPilotsMap.set(String(mem.id), mem);
                }
              });
              const assignedPilots = Array.from(assignedPilotsMap.values());

              // Flights available to copy crew from
              const candidateFlightsToCopy = (flights || []).filter(
                (f) => String(f.id) !== String(draft.id) && Array.isArray(f.crewSlots) && f.crewSlots.length > 0
              );

              return (
                <div className="space-y-2.5 animate-in fade-in duration-200">
                  {/* ═══ Header Bar ═══ */}
                  <div className="flex items-center justify-between gap-2 p-1.5 rounded-lg border bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {isEditingMain && legs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const src = Array.isArray(draft.crewSlots) ? draft.crewSlots.map((s) => ({ ...s })) : [];
                            setDraft((prev) => ({
                              ...prev,
                              legs: (prev.legs || []).map((leg) => ({
                                ...leg,
                                _customCrew: false,
                                crewSlots: src.map((s) => ({ ...s })),
                              })),
                            }));
                            showToast(
                              lbl("✅ تم تعميم طاقم Sector 1 على جميع السكاتر", "✅ Synced S1 crew across all sectors"),
                              "success"
                            );
                          }}
                          className="px-2 py-1 rounded text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition flex items-center gap-1 shadow-2xs cursor-pointer"
                          title={lbl("تعميم طاقم السكتر الأول على كل السكاتر", "Sync S1 crew to all sectors")}
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>{lbl("تعميم للكل", "Sync S1 → All")}</span>
                        </button>
                      )}
                      {!isEditingMain && (
                        <button
                          type="button"
                          onClick={() => {
                            const src = Array.isArray(draft.crewSlots) ? draft.crewSlots.map((s) => ({ ...s })) : [];
                            setDraft((prev) => {
                              const nextLegs = [...(prev.legs || [])];
                              if (nextLegs[targetLegIdx]) {
                                nextLegs[targetLegIdx] = {
                                  ...nextLegs[targetLegIdx],
                                  _customCrew: false,
                                  crewSlots: src,
                                  pic: draft.pic || sectorPic,
                                };
                              }
                              return { ...prev, legs: nextLegs };
                            });
                            showToast(
                              lbl(
                                `✅ تم نسخ طاقم Sector 1 إلى Sector ${targetLegIdx + 2}`,
                                `✅ Copied S1 crew to S${targetLegIdx + 2}`
                              ),
                              "success"
                            );
                          }}
                          className="px-2.5 py-1 rounded text-xs font-bold bg-sky-600 text-white hover:bg-sky-700 transition flex items-center gap-1 shadow-2xs cursor-pointer"
                          title={lbl("نسخ طاقم القطاع الأول لهذا القطاع", "Copy S1 crew to this sector")}
                        >
                          <Copy className="w-3 h-3" />
                          <span>{lbl("نسخ طاقم S1", "Copy S1 Crew")}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleResetToAcftDefaults}
                        className="px-2 py-1 rounded text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-sky-500 transition flex items-center gap-1 cursor-pointer"
                        title={lbl("تحميل الوظائف الافتراضية للطائرة", "Load Aircraft Default Positions")}
                      >
                        <Plane className="w-3 h-3 text-sky-500" />
                        <span>{lbl("افتراضي الطائرة", "ACFT Defaults")}</span>
                      </button>

                      {/* [COPY CREW] Button */}
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setCopyCrewPickerOpen(!copyCrewPickerOpen)}
                          className="px-2.5 py-1 rounded text-xs font-bold transition flex items-center gap-1 shadow-xs cursor-pointer"
                          style={{ background: "#84cc16", color: "#0f172a" }}
                          title={lbl("نسخ طاقم من رحلة سابقة", "Copy crew from previous flight")}
                        >
                          <Copy className="w-3 h-3" />
                          <span>{lbl("نسخ من رحلة", "COPY CREW")}</span>
                        </button>

                        {/* Copy Crew Dropdown */}
                        {copyCrewPickerOpen && (
                          <div className="absolute top-full start-0 mt-1 w-72 rounded-xl shadow-2xl p-2 z-30 border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 animate-in fade-in zoom-in-95 duration-150">
                            <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b text-[11px] font-bold text-slate-500">
                              <span>{lbl("نسخ الطاقم من رحلة سابقة:", "Copy crew from previous flight:")}</span>
                              <button
                                type="button"
                                onClick={() => setCopyCrewPickerOpen(false)}
                                className="text-slate-400 hover:text-slate-600"
                              >
                                ✕
                              </button>
                            </div>
                            {candidateFlightsToCopy.length === 0 ? (
                              <div className="p-3 text-center text-xs text-slate-400">
                                {lbl("لا توجد رحلات سابقة تحتوي على طاقم لنسخها", "No previous flights with assigned crew")}
                              </div>
                            ) : (
                              <div className="max-h-48 overflow-y-auto space-y-1">
                                {candidateFlightsToCopy.slice(0, 8).map((cf) => (
                                  <button
                                    key={cf.id}
                                    type="button"
                                    onClick={() => {
                                      updateCurrentSector({
                                        crewSlots: (cf.crewSlots || []).map((s) => ({ ...s })),
                                        pic: cf.pic || sectorPic,
                                      });
                                      setCopyCrewPickerOpen(false);
                                      showToast(
                                        lbl(`✅ تم نسخ طاقم الرحلة ${cf.flightNo || ""}`, `✅ Copied crew from flight ${cf.flightNo || ""}`),
                                        "success"
                                      );
                                    }}
                                    className="w-full text-start p-1.5 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition flex items-center justify-between"
                                  >
                                    <span className="font-mono font-bold text-sky-600">
                                      {cf.flightNo} ({cf.acft || lbl("بدون طائرة", "No ACFT")})
                                    </span>
                                    <span className="text-[10px] text-slate-500">
                                      {cf.crewSlots?.length || 0} {lbl("أفراد", "crew")}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                    </div>

                    {/* PIC Dropdown Selector */}
                    <div className="flex items-center gap-1.5 ms-auto">
                      <span className="text-xs font-bold font-mono text-slate-600 dark:text-slate-300">
                        PIC:
                      </span>
                      <select
                        value={sectorPic}
                        onChange={(e) => updateCurrentSector({ pic: e.target.value })}
                        className="px-2 py-0.5 rounded border text-xs font-mono font-bold bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                      >
                        <option value="">{lbl("— اختر PIC —", "— Select PIC —")}</option>
                        {assignedPilots.map((p) => {
                          const code = p.empNo ? String(p.empNo).replace(/^#/, "") : p.id;
                          return (
                            <option key={p.id} value={code}>
                              {code} - {p.fullName || p.name}
                            </option>
                          );
                        })}
                        {assignedPilots.length === 0 && (
                          <option value="HAK">{lbl("HAK (الافتراضي)", "HAK (Default PIC)")}</option>
                        )}
                      </select>
                    </div>
                  </div>

                  {/* Aircraft qualification alert if sector has aircraft */}
                  {sectorAcft && (
                    <div className="px-2.5 py-1 rounded-md text-[11px] flex items-center justify-between bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                      <span>
                        {lbl("الطائرة", "Aircraft")} ({isEditingMain ? lbl("السكتر 1", "Sector 1") : lbl(`السكتر ${targetLegIdx + 2}`, `Sector ${targetLegIdx + 2}`)}):{" "}
                        <b className="font-mono">{sectorAcft}</b>
                      </span>
                      <span className="text-[10px] opacity-80">
                        {lbl("طاقم مستقل لكل سكتر · تصفية حسب التأهيل", "Per-sector crew · Qualified filter")}
                      </span>
                    </div>
                  )}

                  {/* ═══ Positions Table ═══ */}
                  <div className="rounded-lg border overflow-hidden border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b bg-slate-100/80 dark:bg-slate-800/80 text-[11px] text-slate-600 dark:text-slate-300 font-bold">
                          <th className="py-1 px-1 text-center w-12">{lbl("ترتيب", "Ord")}</th>
                          <th className="py-1 px-2 text-start w-14">{lbl("الوظيفة", "Func")}</th>
                          <th className="py-1 px-2 text-start w-16">{lbl("الرمز", "Code")}</th>
                          <th className="py-1 px-2 text-start">{lbl("الاسم", "Name")}</th>
                          <th className="py-1 px-2 text-center w-10"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {allDisplayPositions.map((pos, posIdx) => {
                          const slot = getSlotForPos(pos);
                          const assignedMember = slot?.crewId
                            ? crew.find((c) => String(c.id) === String(slot.crewId))
                            : null;
                          const isAssigned = !!assignedMember;
                          const memberCode = assignedMember
                            ? assignedMember.empNo
                              ? String(assignedMember.empNo).replace(/^#/, "")
                              : assignedMember.id
                            : "";
                          const memberName = assignedMember
                            ? assignedMember.fullName || assignedMember.name || ""
                            : "—";

                          // FTL & Aircraft Qualification Check
                          const isAcftQualified = assignedMember
                            ? isCrewQualifiedForAircraft(assignedMember, sectorAcft)
                            : true;
                          const dailyFtl = assignedMember
                            ? getCrewDailyFtlStats(assignedMember.id, sectorDate, flights)
                            : null;

                          let dotClass = "bg-slate-300 dark:bg-slate-700";
                          let dotTitle = lbl("غير معين", "Unassigned");

                          if (isAssigned) {
                            if (!isAcftQualified) {
                              dotClass = "bg-rose-500 ring-2 ring-rose-200 dark:ring-rose-950";
                              dotTitle = lbl(`غير مؤهل للطائرة (${sectorAcft})`, `Not qualified for aircraft (${sectorAcft})`);
                            } else if (dailyFtl?.isExceeded) {
                              dotClass = "bg-rose-500 ring-2 ring-rose-200 dark:ring-rose-950";
                              dotTitle = lbl(
                                `مخالف: تجاوز الحد الأقصى لساعات الخدمة FTL (${dailyFtl.actualStr} / ${dailyFtl.maxStr})`,
                                `Violation: FTL daily limit exceeded (${dailyFtl.actualStr} / ${dailyFtl.maxStr})`
                              );
                            } else if (dailyFtl && dailyFtl.pct >= 80) {
                              dotClass = "bg-amber-500 ring-2 ring-amber-200 dark:ring-amber-950";
                              dotTitle = lbl(
                                `تنبيه: اقتراب من الحد الأقصى FTL (${dailyFtl.actualStr} / ${dailyFtl.maxStr})`,
                                `Warning: Approaching FTL limit (${dailyFtl.actualStr} / ${dailyFtl.maxStr})`
                              );
                            } else {
                              dotClass = "bg-emerald-500 ring-2 ring-emerald-200 dark:ring-emerald-950";
                              dotTitle = lbl("مؤهل للطائرة وداخل الحدود القانونية", "Qualified & within FTL limits");
                            }
                          }

                          // Filter crew options strictly by aircraft and role + prevent duplicate assignment in same sector
                          const allowedRoles = getAllowedRoles(pos.role || pos.key);
                          const eligibleCrewForPos = crew.filter((c) => {
                            if (String(c.status || "active").toLowerCase() !== "active") return false;
                            if (sectorAcft && !isCrewQualifiedForAircraft(c, sectorAcft)) return false;
                            if (allowedRoles.length > 0) {
                              const memberRoles = getMemberAllRoles(c).map((r) => String(r || "").toLowerCase());
                              const allowedLower = allowedRoles.map((r) => String(r || "").toLowerCase());
                              const matchesRole = memberRoles.some(
                                (r) =>
                                  allowedLower.includes(r) ||
                                  r === String(pos.key || "").toLowerCase() ||
                                  r === String(pos.code || "").toLowerCase()
                              );
                              if (!matchesRole) return false;
                            }
                            const assignedToOtherPos = (crewSlots || []).some((s) => {
                              if (!s || !s.crewId) return false;
                              return resolveDrawerPosCode(s.position, settingsPosList) !== pos.code && String(s.crewId) === String(c.id);
                            });
                            if (assignedToOtherPos) return false;

                            return true;
                          });

                          const isEditingThisPos = editingPosKey === pos.code;
                          const isHighlighted =
                            selectedFtlCrewId &&
                            (String(assignedMember?.id) === String(selectedFtlCrewId) ||
                              String(slot?.crewId) === String(selectedFtlCrewId));

                          return (
                            <tr
                              key={pos.key || pos.code}
                              onClick={() => {
                                if (assignedMember?.id) {
                                  setSelectedFtlCrewId(String(assignedMember.id));
                                }
                              }}
                              className={`border-b border-slate-100 dark:border-slate-800 transition cursor-pointer ${
                                isHighlighted
                                  ? "bg-sky-100 dark:bg-sky-950/60 ring-2 ring-sky-500 font-bold"
                                  : isAssigned
                                  ? "bg-[#edf7ed] dark:bg-emerald-950/20"
                                  : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                              }`}
                            >
                              {/* Order Up/Down Column */}
                              <td
                                className="py-1 px-1 text-center"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    disabled={posIdx === 0}
                                    onClick={() => handleMoveDrawerPos(posIdx, -1)}
                                    className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-25 text-slate-500 cursor-pointer"
                                    title={lbl("تحريك للأعلى", "Move Up")}
                                  >
                                    <ArrowUp className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={posIdx === allDisplayPositions.length - 1}
                                    onClick={() => handleMoveDrawerPos(posIdx, 1)}
                                    className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-25 text-slate-500 cursor-pointer"
                                    title={lbl("تحريك للأسفل", "Move Down")}
                                  >
                                    <ArrowDown className="w-3 h-3" />
                                  </button>
                                </div>
                              </td>

                              {/* Func Column */}
                              <td
                                className="py-1 px-2 font-bold font-mono text-[11px] text-slate-700 dark:text-slate-300"
                                title={pos.label}
                              >
                                {pos.code}
                              </td>

                              {/* Code Column */}
                              <td className="py-1 px-2 font-mono font-bold text-[11px] text-slate-600 dark:text-slate-400">
                                {memberCode || ""}
                              </td>

                              {/* Name Column */}
                              <td className="py-1 px-2">
                                {isEditingThisPos ? (
                                  <div className="flex items-center gap-1.5 animate-in fade-in duration-100">
                                    <select
                                      autoFocus
                                      value={assignedMember?.id || ""}
                                      onChange={(e) => handleAssign(pos, e.target.value)}
                                      onBlur={() => setEditingPosKey(null)}
                                      className="w-full px-2 py-0.5 rounded border text-xs font-mono font-medium bg-white dark:bg-slate-900 border-sky-400 shadow-xs outline-none"
                                    >
                                      <option value="">
                                        {lbl(
                                          `— اختر عضو الطاقم (${eligibleCrewForPos.length} مؤهل) —`,
                                          `— Select Crew (${eligibleCrewForPos.length} qualified) —`
                                        )}
                                      </option>
                                      {eligibleCrewForPos.map((c) => {
                                        const cCode = c.empNo ? String(c.empNo).replace(/^#/, "") : c.id;
                                        return (
                                          <option key={c.id} value={c.id}>
                                            {cCode} - {c.fullName || c.name} {c.role ? `(${c.role})` : ""}
                                          </option>
                                        );
                                      })}
                                    </select>
                                    <button
                                      type="button"
                                      onClick={() => setEditingPosKey(null)}
                                      className="p-1 rounded text-slate-400 hover:text-slate-600"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1.5">
                                    <div
                                      onClick={() => setEditingPosKey(pos.code)}
                                      className="flex-1 max-w-sm px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-between cursor-pointer hover:border-slate-400 shadow-2xs group"
                                      title={lbl("اضغط للاختيار أو التعديل", "Click to assign or edit")}
                                    >
                                      <span className="font-mono text-[11px] font-bold uppercase truncate text-slate-800 dark:text-slate-200">
                                        {memberName}
                                      </span>
                                      {isAssigned && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleClear(pos);
                                          }}
                                          className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-rose-600 transition"
                                          title={lbl("إلغاء التعيين", "Clear assignment")}
                                        >
                                          <X className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>

                                    {/* Edit pencil icon */}
                                    {canModifyCrew && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setEditingPosKey(pos.code);
                                        }}
                                        className="p-1 text-slate-400 hover:text-sky-600 transition cursor-pointer"
                                        title={lbl("تعديل التعيين", "Edit assignment")}
                                      >
                                        <Edit2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </td>

                              {/* Status Dot + Optional Remove Empty Extra Slot */}
                              <td className="py-1 px-2 text-center" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-center gap-1">
                                  <span
                                    className={`w-3 h-3 rounded-full inline-block transition-transform duration-150 ${dotClass}`}
                                    title={dotTitle}
                                  />
                                  {!isAssigned && allDisplayPositions.length > 1 && canModifyCrew && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextOrder = activeCodesOrder.filter((c) => c !== pos.code);
                                        applyNewPosOrder(nextOrder);
                                      }}
                                      className="p-0.5 rounded text-slate-400 hover:text-rose-500 cursor-pointer"
                                      title={lbl("إزالة الوظيفة من القائمة", "Remove position row")}
                                    >
                                      <X className="w-2.5 h-2.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {/* Add Additional Position Bar */}
                    {canModifyCrew && remainingAddPositions.length > 0 && (
                      <div className="p-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex items-center gap-1.5">
                        <select
                          value={addPosPickCode}
                          onChange={(e) => setAddPosPickCode(e.target.value)}
                          className="flex-1 h-7 px-2 rounded border text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                        >
                          <option value="">
                            {lbl("+ اختر وظيفة إضافية لإضافتها للرحلة...", "+ Select extra position to add...")}
                          </option>
                          {remainingAddPositions.map((p) => (
                            <option key={p.code} value={p.code}>
                              {p.code} — {p.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!addPosPickCode}
                          onClick={() => handleAddDrawerPosition(addPosPickCode)}
                          className="h-7 px-2.5 rounded text-xs font-bold bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-40 transition flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{lbl("إضافة وظيفة", "Add Position")}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* ═══ FTL CALCULATIONS Accordion ═══ */}
                  {(() => {
                    const activeMember =
                      assignedPilots.length > 0
                        ? assignedPilots.find((p) => String(p.id) === String(selectedFtlCrewId)) ||
                          assignedPilots[0]
                        : null;
                    const detailedFtl = activeMember
                      ? getCrewDailyFtlDetailed(activeMember.id, sectorDate, flights, {
                          crewMember: activeMember,
                          crewList: crew,
                          settings: effectiveSettings,
                        })
                      : null;
                    const hasViolation = Boolean(detailedFtl?.hasAnyViolation);
                    return (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900 shadow-xs">
                    <button
                      type="button"
                      onClick={() => setFtlCalculationsOpen(!ftlCalculationsOpen)}
                      className={`w-full px-3 py-2 text-start flex items-center justify-between gap-2 transition font-mono font-bold text-xs ${
                        hasViolation
                          ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20"
                          : "bg-[#dbeafe]/60 dark:bg-sky-950/40 hover:bg-[#bfdbfe]/60 text-slate-800 dark:text-slate-200"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-slate-500">{ftlCalculationsOpen ? "▼" : "▶"}</span>
                        <span className="font-bold tracking-wide">
                          FTL CALCULATIONS {detailedFtl?.standard ? `(${detailedFtl.standard})` : ""}
                        </span>
                      </div>
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 shadow-xs ${
                          hasViolation ? "bg-rose-600" : "bg-emerald-500"
                        }`}
                      />
                    </button>

                    {ftlCalculationsOpen && (
                      <div className="border-t border-slate-200 dark:border-slate-800 animate-in slide-in-from-top-2 duration-150 text-xs">
                        {assignedPilots.length === 0 ? (
                          <div className="p-4 text-center text-xs text-slate-400">
                            {lbl(
                              "لم يتم تعيين أي أفراد من الطاقم بعد لحساب ساعات الطيران والخدمة (FTL).",
                              "No crew members assigned yet to calculate Flight Time Limitations (FTL)."
                            )}
                          </div>
                        ) : (
                            <div>
                              {/* Member Selector Bar if multiple pilots/crew assigned */}
                              {assignedPilots.length > 1 && (
                                <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center gap-1.5 overflow-x-auto">
                                  <span className="text-[10px] text-slate-500 font-semibold shrink-0">{lbl("عضو الطاقم:", "Crew:")}</span>
                                  {assignedPilots.map((p) => {
                                    const isSel = String(p.id) === String(activeMember.id);
                                    const code = p.empNo ? String(p.empNo).replace(/^#/, "") : p.id;
                                    return (
                                      <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => setSelectedFtlCrewId(p.id)}
                                        className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold transition shrink-0 ${
                                          isSel
                                            ? "bg-sky-600 text-white shadow-2xs"
                                            : "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                                        }`}
                                      >
                                        [{code}] {p.fullName || p.name}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              {!detailedFtl ? (
                                <div className="p-4 text-center text-slate-400 text-xs">
                                  {lbl(
                                    `لا توجد بيانات قطاعات مسجلة لهذا العضو في تاريخ ${sectorDate}.`,
                                    `No sector duty records found for this member on ${sectorDate}.`
                                  )}
                                </div>
                              ) : (
                                <div className="space-y-3 p-2.5">
                                  {/* ─── 1. Duty & FDP Sectors Table ─── */}
                                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
                                    <div className="px-2.5 py-1.5 bg-[#e2e8f0]/60 dark:bg-slate-800/80 font-bold text-[11px] text-slate-700 dark:text-slate-300 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
                                      <span>Duty & FDP Sectors</span>
                                      <span className="font-mono text-[10px] text-sky-600 font-bold">
                                        {detailedFtl.sectorsCount} Sector{detailedFtl.sectorsCount > 1 ? "s" : ""}
                                      </span>
                                    </div>

                                    <table className="w-full text-[11px] border-collapse">
                                      <thead>
                                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 text-[10px]">
                                          <th className="py-1 px-2 text-start font-bold w-20">Report On</th>
                                          <th className="py-1 px-2 text-start font-bold">Schedule</th>
                                          <th className="py-1 px-2 text-end font-bold w-20">Report Off</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        <tr className={`border-b border-slate-100 dark:border-slate-800/60 ${detailedFtl.restBeforeOk === false ? "bg-rose-500/15 text-rose-700 dark:text-rose-300" : "bg-slate-50/40 dark:bg-slate-900/40 text-slate-500"}`}>
                                          <td colSpan={3} className="py-1 px-2 text-center text-[10px] font-mono">
                                            <span className="inline-flex items-center gap-1 font-bold">
                                              <span>Rest {detailedFtl.restBeforeStr}</span>
                                              <Clock className="w-3 h-3" />
                                            </span>
                                          </td>
                                        </tr>

                                        {detailedFtl.sectors.map((sec, sIdx) => (
                                          <React.Fragment key={sec.id || sIdx}>
                                            <tr className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                                              <td className="py-1.5 px-2 font-mono font-bold text-slate-600 dark:text-slate-400 align-top">
                                                {sec.reportOnHhmm}
                                              </td>
                                              <td className="py-1.5 px-2 align-top">
                                                <div className="font-mono font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1 flex-wrap">
                                                  <span className="text-slate-500">✈</span>
                                                  <span>{sec.std}</span>
                                                  <span className="text-sky-600">{sec.dep}</span>
                                                  <span className="text-sky-600">{sec.arr}</span>
                                                  <span>{sec.sta}</span>
                                                </div>
                                                <div className="text-[9px] text-slate-500 font-mono mt-0.5">
                                                  cockpit count: {sec.cockpitCount} cabin count: {sec.cabinCount}
                                                </div>
                                              </td>
                                              <td className="py-1.5 px-2 font-mono font-bold text-slate-600 dark:text-slate-400 text-end align-top">
                                                {sec.reportOffHhmm}
                                              </td>
                                            </tr>

                                            {sec.hasBreak && (
                                              <tr className="bg-amber-500/10 border-b border-amber-500/20">
                                                <td colSpan={3} className="py-1 px-2 text-center">
                                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-400 text-slate-900 shadow-2xs">
                                                    Possible break ({sec.turnaroundMin}m)
                                                  </span>
                                                </td>
                                              </tr>
                                            )}
                                          </React.Fragment>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>

                                  {/* ─── 2. FTL Calculation Summary ─── */}
                                  <FtlSummaryTable
                                    detailedFtl={detailedFtl}
                                    onViewSheet={() =>
                                      setFtlSheetData({ member: activeMember, detailedFtl })
                                    }
                                  />
                                </div>
                              )}
                            </div>
                        )}
                      </div>
                    )}
                  </div>
                    );
                  })()}
                </div>
              );
            })()}

            {/* ─────────────────────────────────────────────────────────────
             * TAB 4: FLIGHT DOCUMENTS (مستندات الرحلة — بين الطاقم و JL)
             * ───────────────────────────────────────────────────────────── */}
            {activeTab === "docs" && (
              <div className="space-y-2.5 animate-in fade-in duration-150">
                <div
                  className="flex items-center justify-between border-b pb-1.5 gap-2"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <div className="flex items-center gap-1.5 text-[11.5px] font-bold" style={{ color: "var(--text-primary)" }}>
                    <FileText className="w-4 h-4 text-amber-500" />
                    <span>{lbl("مستندات وملفات الرحلة", "Flight Documents & Briefing Files")}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-mono text-[10px] font-bold tabular-nums">
                    {flightDocuments.length} {lbl("ملفات", "Files")}
                  </span>
                </div>

                {/* Upload Controls for Admin / Dispatcher */}
                {canEdit && (
                  <div
                    className="p-2.5 rounded-lg border space-y-2"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    <div className="flex flex-wrap items-center gap-1">
                      {[
                        "Flight Plan (OFP)",
                        "GenDec",
                        "Loadsheet",
                        "Weather / NOTAM",
                        "Landing Permit",
                        "Fuel / Handling",
                      ].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setDocTitleInput(preset)}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border transition ${
                            docTitleInput === preset
                              ? "bg-sky-600 text-white border-sky-600"
                              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-sky-400"
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={docTitleInput}
                        onChange={(e) => setDocTitleInput(e.target.value)}
                        placeholder={lbl("اسم/وصف المستند (اختياري)...", "Document title (optional)...")}
                        className="flex-1 min-w-0 h-8 px-2.5 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                      />

                      <input
                        ref={docFileInputRef}
                        type="file"
                        multiple
                        accept=".pdf,image/*,.doc,.docx,.xls,.xlsx,.txt"
                        className="hidden"
                        onChange={async (e) => {
                          const files = Array.from(e.target.files || []);
                          e.target.value = "";
                          if (!files.length) return;
                          setDocUploading(true);
                          try {
                            const newDocs = [];
                            for (const file of files) {
                              let uploadRes = null;
                              if (isNavigatorOnline()) {
                                try {
                                  uploadRes = await uploadFile(file, "flight-documents");
                                } catch (err) {
                                  console.warn("Flight doc Drive upload fallback:", err?.message || err);
                                }
                              }
                              let fallbackDataUrl = "";
                              if (!uploadRes?.fileId && !uploadRes?.fileUrl && file.size <= 2 * 1024 * 1024) {
                                fallbackDataUrl = await new Promise((resolve) => {
                                  const reader = new FileReader();
                                  reader.onload = () => resolve(String(reader.result || ""));
                                  reader.onerror = () => resolve("");
                                  reader.readAsDataURL(file);
                                });
                              }
                              if (!uploadRes?.fileId && !uploadRes?.fileUrl && !fallbackDataUrl) {
                                showToast(
                                  lbl(
                                    `تعذر رفع الملف ${file.name} (تأكد من الاتصال بالإنترنت)`,
                                    `Failed to upload ${file.name}`
                                  ),
                                  "error"
                                );
                                continue;
                              }
                              const customTitle = docTitleInput.trim();
                              const cleanTitle =
                                customTitle && files.length === 1
                                  ? customTitle
                                  : customTitle
                                  ? `${customTitle} - ${file.name}`
                                  : file.name;
                              newDocs.push({
                                id: `fdoc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                                title: cleanTitle,
                                fileName: uploadRes?.fileName || file.name,
                                fileId: uploadRes?.fileId || "",
                                url: uploadRes?.imageUrl || uploadRes?.proxyUrl || uploadRes?.fileUrl || fallbackDataUrl,
                                fileUrl: uploadRes?.fileUrl || fallbackDataUrl || "",
                                viewUrl: uploadRes?.viewUrl || uploadRes?.fileUrl || "",
                                proxyUrl: uploadRes?.proxyUrl || "",
                                mimeType: uploadRes?.mimeType || file.type || "application/pdf",
                                size: uploadRes?.size || file.size || 0,
                                uploadedAt: new Date().toISOString(),
                                uploadedBy: user?.name || user?.username || "Dispatcher",
                                sectorIdx: targetLegIdx,
                              });
                            }

                            if (newDocs.length > 0) {
                              const nextDocs = [...flightDocuments, ...newDocs];
                              updateDraft({ flightDocuments: nextDocs });
                              if (draft.id && typeof onQuickPatchFlight === "function") {
                                try {
                                  await onQuickPatchFlight(draft.id, { flightDocuments: nextDocs });
                                } catch (err) {
                                  console.warn("Quick patch flight docs warning:", err);
                                }
                              }
                              setDocTitleInput("");
                              showToast(
                                lbl(
                                  `✅ تم إرفاق ${newDocs.length} ملف للرحلة وحفظه في Google Drive`,
                                  `✅ ${newDocs.length} flight document(s) uploaded`
                                ),
                                "success"
                              );
                            }
                          } finally {
                            setDocUploading(false);
                          }
                        }}
                      />

                      <button
                        type="button"
                        disabled={docUploading}
                        onClick={() => docFileInputRef.current?.click()}
                        className="h-8 px-3 rounded text-xs font-bold text-white flex items-center gap-1.5 shadow-xs transition hover:opacity-95 disabled:opacity-50 shrink-0"
                        style={{ background: "var(--brand-gradient)" }}
                      >
                        {docUploading ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {docUploading
                            ? lbl("جاري الرفع...", "Uploading...")
                            : lbl("رفع ملف الرحلة", "Upload File")}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Flight Documents List */}
                {flightDocuments.length === 0 ? (
                  <div
                    className="p-6 rounded-xl border border-dashed text-center space-y-1.5"
                    style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
                  >
                    <Paperclip className="w-7 h-7 mx-auto opacity-45" />
                    <div className="text-xs font-bold">
                      {lbl("لا توجد مستندات مرفقة لهذه الرحلة بعد", "No documents attached to this flight yet")}
                    </div>
                    <div className="text-[10.5px] opacity-80">
                      {lbl(
                        "يمكنك رفع خطة الطيران (OFP) أو GenDec أو التصاريح لتظهر فوراً للطاقم في بوابتهم",
                        "Upload OFP, GenDec, Loadsheet, or Permits for instant crew portal access"
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {flightDocuments.map((doc) => {
                      const docUrl = doc.fileId
                        ? `/api/drive-file/${doc.fileId}`
                        : doc.proxyUrl || doc.url || doc.fileUrl || "";
                      const dlUrl = doc.fileUrl || docUrl;
                      const isImg =
                        /^image\//i.test(doc.mimeType || "") ||
                        /\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(doc.fileName || "");
                      const sizeKb = doc.size ? `${Math.max(1, Math.round(doc.size / 1024))} KB` : "";

                      return (
                        <div
                          key={doc.id}
                          className="p-2 rounded-lg border flex items-center justify-between gap-2 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                                {doc.title || doc.fileName}
                              </div>
                              <div className="text-[10px] font-mono truncate text-slate-500 dark:text-slate-400">
                                {doc.fileName}
                                {sizeKb ? ` · ${sizeKb}` : ""}
                                {doc.uploadedAt ? ` · ${String(doc.uploadedAt).slice(0, 10)}` : ""}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {docUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewFlightDoc({
                                    name: doc.title || doc.fileName || "Document",
                                    url: docUrl,
                                    downloadUrl: dlUrl,
                                    isImage: isImg,
                                  })
                                }
                                className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-sky-50 dark:hover:bg-sky-900/30 text-sky-600 dark:text-sky-400 transition"
                                title={lbl("معاينة الملف", "Preview")}
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {dlUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  downloadPhotoAsset(
                                    toDisplayImageUrl(dlUrl) || dlUrl,
                                    doc.fileName || doc.title || "flight_document"
                                  ).catch(() => {})
                                }
                                className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 transition"
                                title={lbl("تحميل الملف", "Download")}
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canEdit && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const ok = await confirmAction(
                                    lbl(
                                      `حذف المستند "${doc.title || doc.fileName}"؟`,
                                      `Remove document "${doc.title || doc.fileName}"?`
                                    )
                                  );
                                  if (!ok) return;
                                  const nextDocs = flightDocuments.filter((d) => String(d.id) !== String(doc.id));
                                  updateDraft({ flightDocuments: nextDocs });
                                  if (draft.id && typeof onQuickPatchFlight === "function") {
                                    await onQuickPatchFlight(draft.id, { flightDocuments: nextDocs }).catch(() => {});
                                  }
                                }}
                                className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-900/30 text-rose-500 transition"
                                title={lbl("حذف المستند", "Delete")}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ─────────────────────────────────────────────────────────────
             * TAB 5: UNIFIED COMPLETED FLIGHT & JOURNEY LOG (المكتملة / JL)
             * ───────────────────────────────────────────────────────────── */}
            {activeTab === "jl" && (
              <div className="space-y-2 animate-in fade-in duration-150" dir="ltr">
                {/* Header row */}
                <div className="flex items-center justify-between border-b pb-1 flex-wrap gap-1.5" style={{ borderColor: "var(--border-default)" }}>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: "var(--text-primary)" }}>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{lbl("الرحلة المكتملة · JL", "Completed · Journey Log")}</span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[10.5px] font-bold">
                    <select
                      value={sectorStatus}
                      onChange={(e) => updateCurrentSector({ status: e.target.value })}
                      className="px-1.5 py-0.5 rounded text-[10.5px] font-bold border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                    >
                      {sectorStatus &&
                        !flightStatuses.some(
                          (s) => String(s.key).toUpperCase() === String(sectorStatus).toUpperCase()
                        ) && <option value={sectorStatus}>{sectorStatus}</option>}
                      {flightStatuses.map((st) => (
                        <option key={st.key} value={st.key}>
                          {lbl(`${st.ar || st.key} (${st.key})`, st.en || st.key)}
                        </option>
                      ))}
                    </select>
                    <span className="font-mono text-slate-500">{sectorDep || "ADEP"}→{sectorArr || "ADES"}</span>
                    {typeof onOpenJourneyLogForm === "function" && draft?.id && (
                      <button
                        type="button"
                        onClick={() => onOpenJourneyLogForm(draft, targetLegIdx)}
                        className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                        title={lbl("عرض نموذج سجل الرحلة الرسمي بالبيانات المدخلة", "Open Official Journey Log Form (LWA/FO/F03)")}
                      >
                        <FileText className="w-3 h-3" />
                        <span>{lbl("نموذج JL", "JL Form")}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 1. COPY DATA FROM FW + BLOFF* / T/O* / LDG* / BLON* */}
                <div className="space-y-1.5 pb-1.5 border-b" style={{ borderColor: "var(--border-default)" }}>
                  <div className="flex flex-wrap items-end gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyFromFW}
                      className="px-2 py-1 h-7 rounded text-[10px] font-bold text-white uppercase tracking-tight leading-none shrink-0 transition hover:opacity-90 active:scale-95 shadow-2xs"
                      style={{ backgroundColor: "#0ea5e9" }}
                      title="COPY DATA FROM FW"
                    >
                      COPY FW
                    </button>

                    <div className="grid grid-cols-4 gap-1.5 flex-1 min-w-[230px]">
                      <div>
                        <label
                          className={`block text-[9.5px] font-bold uppercase mb-0.5 ${
                            jlValidation.invalidFields.bloff
                              ? "text-red-600 dark:text-red-400"
                              : "text-slate-500"
                          }`}
                        >
                          BLOFF*
                        </label>
                        <Time24Input
                          value={bloffHHMM}
                          onChange={(val) => updateActualTime("std", val)}
                          compact={true}
                          showNowButton={false}
                          invalid={jlValidation.invalidFields.bloff}
                        />
                      </div>
                      <div>
                        <label
                          className={`block text-[9.5px] font-bold uppercase mb-0.5 ${
                            jlValidation.invalidFields.to
                              ? "text-red-600 dark:text-red-400"
                              : "text-slate-500"
                          }`}
                        >
                          T/O*
                        </label>
                        <Time24Input
                          value={toHHMM}
                          onChange={(val) => updateActualTime("takeoff", val)}
                          compact={true}
                          showNowButton={false}
                          invalid={jlValidation.invalidFields.to}
                        />
                      </div>
                      <div>
                        <label
                          className={`block text-[9.5px] font-bold uppercase mb-0.5 ${
                            jlValidation.invalidFields.ldg
                              ? "text-red-600 dark:text-red-400"
                              : "text-slate-500"
                          }`}
                        >
                          LDG*
                        </label>
                        <Time24Input
                          value={ldgHHMM}
                          onChange={(val) => updateActualTime("landing", val)}
                          compact={true}
                          showNowButton={false}
                          invalid={jlValidation.invalidFields.ldg}
                        />
                      </div>
                      <div>
                        <label
                          className={`block text-[9.5px] font-bold uppercase mb-0.5 ${
                            jlValidation.invalidFields.blon
                              ? "text-red-600 dark:text-red-400"
                              : "text-slate-500"
                          }`}
                        >
                          BLON*
                        </label>
                        <Time24Input
                          value={blonHHMM}
                          onChange={(val) => updateActualTime("sta", val)}
                          compact={true}
                          showNowButton={false}
                          invalid={jlValidation.invalidFields.blon}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                    <span>
                      All times UTC
                      {sectorBlockDur.minutes > 0 ? ` · Sched: ${sectorBlockDur.hhmm}` : ""}
                    </span>
                    <div className="flex items-center gap-4 font-bold" style={{ color: "var(--text-primary)" }}>
                      <span
                        className={
                          jlValidation.invalidFields.to || jlValidation.invalidFields.ldg
                            ? "text-red-600 dark:text-red-400"
                            : ""
                        }
                      >
                        Air: {actualAirDur.hhmm}
                      </span>
                      <span
                        className={
                          jlValidation.invalidFields.bloff || jlValidation.invalidFields.blon
                            ? "text-red-600 dark:text-red-400"
                            : ""
                        }
                      >
                        Block: {actualBlockDur.hhmm}
                      </span>
                    </div>
                  </div>

                  {jlValidation.hasError && (
                    <div
                      dir={isRtl ? "rtl" : "ltr"}
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-red-400/70 bg-red-50 dark:bg-red-950/40 px-2.5 py-1.5 text-[10.5px] font-semibold text-red-700 dark:text-red-300"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                      <div className="space-y-0.5 leading-snug">
                        {jlValidation.issues.map((issue) => (
                          <div key={issue.code}>{lbl(issue.ar, issue.en)}</div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Compact 3-up Fuel row */}
                  <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                    <div>
                      <label className="block text-[9.5px] font-bold uppercase text-slate-500 mb-0.5">
                        Block fuel* ({actual.fuelUnit || "lbs"})
                      </label>
                      <input
                        type="number"
                        value={actual.blockFuel ?? ""}
                        onChange={(e) => updateActual("blockFuel", +e.target.value)}
                        placeholder="7500"
                        className="w-full h-7 px-2 text-xs font-mono tabular-nums rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[9.5px] font-bold uppercase text-slate-500 mb-0.5">
                        Fuel used* ({actual.fuelUnit || "lbs"})
                      </label>
                      <input
                        type="number"
                        value={actual.fuelUsed ?? ""}
                        onChange={(e) => updateActual("fuelUsed", +e.target.value)}
                        placeholder="3850"
                        className="w-full h-7 px-2 text-xs font-mono tabular-nums rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[9.5px] font-bold uppercase text-slate-500 mb-0.5">
                        Remaining*
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          value={actual.fuelRemaining ?? ""}
                          readOnly
                          placeholder="3650"
                          className="w-full h-7 px-2 text-xs font-mono tabular-nums font-bold rounded border bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 outline-none"
                        />
                        <select
                          value={actual.fuelUnit || "lbs"}
                          onChange={(e) => updateActual("fuelUnit", e.target.value)}
                          className="h-7 px-1 text-[10.5px] rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none shrink-0"
                        >
                          <option value="lbs">lbs</option>
                          <option value="kg">kg</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. OPTIONAL JL FIELDS — ORGANIZED 2-COL GRID */}
                <div className="px-2 py-1 rounded bg-slate-200/75 dark:bg-slate-800/80 text-[10px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                  OPTIONAL JL FIELDS
                </div>

                <div className="grid grid-cols-2 gap-x-2 gap-y-1.5">
                  <div>
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">Rest Facility</label>
                    <select
                      value={actual.restFacility || "Suitable"}
                      onChange={(e) => updateActual("restFacility", e.target.value)}
                      className="w-full h-7 px-1.5 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                    >
                      <option value="Suitable">Suitable</option>
                      <option value="Not Suitable">Not Suitable</option>
                      <option value="Class 1">Class 1</option>
                      <option value="Class 2">Class 2</option>
                      <option value="Class 3">Class 3</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">Pilot Monitoring</label>
                    <input
                      type="text"
                      value={actual.pilotMonitoring || ""}
                      onChange={(e) => updateActual("pilotMonitoring", e.target.value)}
                      placeholder="---"
                      className="w-full h-7 px-2 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">Uplift</label>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        value={actual.uplift ?? ""}
                        onChange={(e) => updateActual("uplift", +e.target.value)}
                        placeholder="0"
                        className="w-full h-7 px-2 text-xs font-mono tabular-nums rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                      />
                      <select
                        value={actual.upliftUnit || "lbs"}
                        onChange={(e) => updateActual("upliftUnit", e.target.value)}
                        className="h-7 px-1 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none shrink-0"
                      >
                        <option value="lbs">lbs</option>
                        <option value="kg">kg</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">Flight log Ref</label>
                    <input
                      type="text"
                      value={actual.flightLogRef || ""}
                      onChange={(e) => updateActual("flightLogRef", e.target.value)}
                      placeholder="---"
                      className="w-full h-7 px-2 text-xs font-mono rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">Delay code</label>
                    <DelayCodeInput
                      code={actual.delayCode || ""}
                      minutes={actual.delayMinutes ?? ""}
                      onChangeCode={(c) => updateActual("delayCode", c)}
                      onChangeMinutes={(m) => updateActual("delayMinutes", m)}
                      className="w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">Night time (Sunset)</label>
                    <NightTimeInput
                      valueHHMM={effectiveNightHHMM}
                      nightMode={nightMode}
                      sunsetInAirHHMM={autoNightCalc.hhmm}
                      sunsetBlockHHMM={blockNightCalc.hhmm}
                      sunsetInfoText={(() => {
                        const calcRef = nightMode === "block_sunset" ? blockNightCalc : autoNightCalc;
                        const sunTxt =
                          calcRef?.source === "solar" && calcRef?.depSun?.sunsetUtc
                            ? `Sunset ${sectorDep || ""}: ${calcRef.depSun.sunsetUtc}z · `
                            : "";
                        if (nightMode === "auto") {
                          return `${sunTxt}${lbl("فلايت تيم بعد الغروب", "Flight after sunset")}`;
                        }
                        if (nightMode === "block_sunset") {
                          return `${sunTxt}${lbl("بلوك تايم بعد الغروب", "Block after sunset")}`;
                        }
                        return "";
                      })()}
                      onSelectPreset={(modeId, hhmm, mins) => {
                        updateCurrentSector({
                          actual: {
                            ...(actual || {}),
                            nightMode: modeId,
                            nightTime: hhmm,
                            night: mins,
                          },
                        });
                      }}
                      onManualChange={(hhmm, mins) => {
                        updateCurrentSector({
                          actual: {
                            ...(actual || {}),
                            nightMode: "manual",
                            nightTime: hhmm,
                            night: mins,
                          },
                        });
                      }}
                      className="w-full"
                    />
                  </div>
                </div>

                {/* PAX / Children / Infants / Bags / Cargo compact 5-up row */}
                <div className="grid grid-cols-5 gap-1.5">
                  <div>
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">PAX</label>
                    <input
                      type="number"
                      min={0}
                      value={actual.paxCount ?? ""}
                      onChange={(e) => updateActual("paxCount", e.target.value)}
                      placeholder="0"
                      className="w-full h-7 px-1.5 text-xs font-mono tabular-nums rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">Child</label>
                    <input
                      type="number"
                      min={0}
                      value={actual.childrenCount ?? ""}
                      onChange={(e) => updateActual("childrenCount", e.target.value)}
                      placeholder="0"
                      className="w-full h-7 px-1.5 text-xs font-mono tabular-nums rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">Infant</label>
                    <input
                      type="number"
                      min={0}
                      value={actual.infantsCount ?? ""}
                      onChange={(e) => updateActual("infantsCount", e.target.value)}
                      placeholder="0"
                      className="w-full h-7 px-1.5 text-xs font-mono tabular-nums rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">Bags</label>
                    <input
                      type="number"
                      min={0}
                      value={actual.bagsCount ?? ""}
                      onChange={(e) => updateActual("bagsCount", e.target.value)}
                      placeholder="0"
                      className="w-full h-7 px-1.5 text-xs font-mono tabular-nums rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">Cargo</label>
                    <input
                      type="number"
                      min={0}
                      value={actual.cargoWeight ?? ""}
                      onChange={(e) => updateActual("cargoWeight", e.target.value)}
                      placeholder="0"
                      className="w-full h-7 px-1.5 text-xs font-mono tabular-nums rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                    />
                  </div>
                </div>

                {/* Discretion + JL Notes compact row */}
                <div className="grid grid-cols-[1fr_auto] items-end gap-2">
                  <div>
                    <label className="block text-[9.5px] font-bold text-slate-500 mb-0.5">JL Notes</label>
                    <input
                      type="text"
                      value={actual.notes || ""}
                      onChange={(e) => updateActual("notes", e.target.value)}
                      placeholder="Notes..."
                      className="w-full h-7 px-2 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                    />
                  </div>
                  <label className="flex items-center gap-1.5 h-7 px-2 rounded border border-slate-200 dark:border-slate-700 cursor-pointer text-[11px] font-medium whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={Boolean(actual.discretionExtension)}
                      onChange={(e) => updateActual("discretionExtension", e.target.checked)}
                      className="w-3.5 h-3.5 accent-sky-600 rounded cursor-pointer"
                    />
                    <span>Discretion</span>
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ═══ FOOTER ACTIONS (COMPACT) ═══ */}
        <div
          className="px-2.5 py-1.5 border-t flex items-center justify-between gap-2 shrink-0"
          style={{
            borderColor: "var(--border-default)",
            backgroundColor: "var(--bg-app)",
          }}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-3 py-1 rounded-md text-xs font-bold border transition disabled:opacity-50"
              style={{
                borderColor: "var(--border-default)",
                color: "var(--text-muted)",
              }}
            >
              {lbl("إلغاء", "CANCEL")}
            </button>

            {canDelete && draft.id && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  const ok = await confirmAction(
                    lbl(
                      `هل أنت متأكد من حذف هذه الرحلة (${sectorFlightNo}) نهائياً؟`,
                      `Are you sure you want to delete flight ${sectorFlightNo}?`
                    )
                  );
                  if (ok && onDelete) {
                    await onDelete(draft.id);
                    onClose();
                  }
                }}
                className="px-2.5 py-1 rounded-md text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-2xs transition flex items-center gap-1 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{lbl("حذف", "DELETE")}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={saving || !(canEdit || (activeTab === "jl" && canModifyJl) || (activeTab === "crew" && canModifyCrew))}
            onClick={onSave}
            className="px-4 py-1 rounded-md text-xs font-bold text-white shadow-xs transition flex items-center gap-1.5 hover:opacity-95 disabled:opacity-50"
            style={{ background: "var(--brand-gradient)" }}
          >
            {saving ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>
              {saving
                ? lbl("جاري الحفظ...", "Saving...")
                : lbl("حفظ الرحلة", "SAVE")}
            </span>
          </button>
        </div>
      </div>

      <TripHistoryModal
        isOpen={tripHistoryOpen}
        onClose={() => setTripHistoryOpen(false)}
        flight={draft}
        crew={crew}
        currentUser={user}
      />

      {ftlSheetData && (
        <FtlSheetModal
          member={ftlSheetData.member}
          detailedFtl={ftlSheetData.detailedFtl}
          settings={readSheetCache("Settings")}
          onClose={() => setFtlSheetData(null)}
        />
      )}

      {previewFlightDoc && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          onClick={() => setPreviewFlightDoc(null)}
        >
          <div
            className="w-full max-w-4xl h-[85vh] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 py-3 flex items-center justify-between gap-2 text-white"
              style={{ background: "var(--brand-gradient)" }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 shrink-0" />
                <span className="font-bold text-sm truncate">{previewFlightDoc.name}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {(previewFlightDoc.downloadUrl || previewFlightDoc.url) && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadPhotoAsset(
                        toDisplayImageUrl(previewFlightDoc.downloadUrl || previewFlightDoc.url) ||
                          previewFlightDoc.downloadUrl ||
                          previewFlightDoc.url,
                        previewFlightDoc.name || "flight_document"
                      ).catch(() => {})
                    }
                    className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{lbl("تحميل", "Download")}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewFlightDoc(null)}
                  className="p-1 rounded-lg hover:bg-white/20"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 dark:bg-slate-950 overflow-hidden">
              {previewFlightDoc.isImage && toDisplayImageUrl(previewFlightDoc.url) ? (
                <img
                  src={toDisplayImageUrl(previewFlightDoc.url)}
                  alt={previewFlightDoc.name}
                  className="w-full h-full object-contain"
                />
              ) : (
                <PdfCanvasViewer
                  pdfData={previewFlightDoc.url}
                  title={previewFlightDoc.name}
                  fileName={previewFlightDoc.name}
                  maxHeight="100%"
                  className="w-full h-full border-0"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
