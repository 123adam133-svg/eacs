/* ═══════════════════════════════════════════════════════════
 * COMPLETE FLIGHT WORKSPACE — Clean & Simple Journey Log
 * - Compact layout: COPY DATA FROM FW + BLOFF/T/O/LDG/BLON + Fuel + OPTIONAL JL FIELDS
 * - Auto Night Time computed from Sunset while Airborne (T/O → LDG) with quick-pick menu
 * - Live searchable IATA Delay Code dropdown & minutes input
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  X,
  Save,
  Trash2,
  ClipboardCheck,
  RefreshCw,
  FileText,
  AlertTriangle,
} from "lucide-react";
import { useT, useBiText, useLangMode } from "../contexts";
import { Time24Input } from "./ui/Time24Input";
import { DelayCodeInput } from "./DelayCodeInput";
import { NightTimeInput } from "./NightTimeInput";
import { showToast, confirmAction } from "../utils/dialog";
import {
  calcDuration24,
  calcAirborneNightMinutes,
  calcBlockNightMinutes,
  minutesToHHMM,
  hhmmToMinutes,
  validateJourneyLogTimings,
} from "../utils/flightTiming";
import { alertError } from "../utils/sounds";
import { useFlightStatuses } from "../utils/flightSettings";

export function CompleteFlightModal({
  flight,
  onClose,
  onSave,
  onDelete,
  onOpenJourneyLogForm,
  fleet = [],
  crew = [],
  initialLegIdx = -1,
}) {
  const t = useT();
  const lbl = useBiText();
  const langMode = useLangMode();
  const flightStatuses = useFlightStatuses();
  const [saving, setSaving] = useState(false);
  const [activeLegIdx, setActiveLegIdx] = useState(initialLegIdx);
  const jlTouchedRef = useRef(false);
  const lastJlErrSigRef = useRef("");

  useEffect(() => {
    setActiveLegIdx(typeof initialLegIdx === "number" ? initialLegIdx : -1);
    jlTouchedRef.current = false;
    lastJlErrSigRef.current = "";
  }, [flight?.id, initialLegIdx]);

  const legs = Array.isArray(flight?.legs) ? flight.legs : [];
  const activeLeg =
    activeLegIdx >= 0 && legs[activeLegIdx] ? legs[activeLegIdx] : null;
  const isMainSector = !activeLeg;

  const sectorFlightNo = isMainSector
    ? flight?.flightNo
    : activeLeg.flightNo || flight?.flightNo;
  const sectorDep = isMainSector ? flight?.dep : activeLeg.dep;
  const sectorArr = isMainSector ? flight?.arr : activeLeg.arr;
  const sectorAcft = isMainSector
    ? flight?.acft
    : activeLeg.acft || flight?.acft;
  const sectorBaseDate = isMainSector
    ? flight?.std
      ? String(flight.std).slice(0, 10)
      : flight?.date || new Date().toISOString().slice(0, 10)
    : activeLeg.date ||
      (activeLeg.std ? String(activeLeg.std).slice(0, 10) : "") ||
      (flight?.std ? String(flight.std).slice(0, 10) : "") ||
      new Date().toISOString().slice(0, 10);

  const normalizeIsoDt = (val, baseDateStr) => {
    if (!val) return "";
    const s = String(val).trim();
    if (s.includes("T")) return s;
    if (/^\d{2}:\d{2}$/.test(s)) return `${baseDateStr}T${s}:00Z`;
    return s;
  };

  const sectorStdIso = normalizeIsoDt(
    isMainSector ? flight?.std : activeLeg.std,
    sectorBaseDate
  );
  const sectorStaIso = normalizeIsoDt(
    isMainSector ? flight?.sta : activeLeg.sta,
    sectorBaseDate
  );
  const sectorActual = isMainSector ? flight?.actual || {} : activeLeg.actual || {};
  const sectorStatus = isMainSector
    ? flight?.status || "CONFIRMED"
    : activeLeg.status || "CONFIRMED";
  const sectorCrewSlots = isMainSector
    ? Array.isArray(flight?.crewSlots)
      ? flight.crewSlots
      : []
    : Array.isArray(activeLeg.crewSlots)
    ? activeLeg.crewSlots
    : Array.isArray(flight?.crewSlots)
    ? flight.crewSlots
    : [];

  const defaultDepDate = sectorStdIso
    ? String(sectorStdIso).slice(0, 10)
    : sectorBaseDate;
  const defaultArrDate = sectorStaIso
    ? String(sectorStaIso).slice(0, 10)
    : defaultDepDate;

  const [depDate, setDepDate] = useState(defaultDepDate);
  const [arrDate, setArrDate] = useState(defaultArrDate);

  const [draft, setDraft] = useState({
    actual: sectorActual,
    status: sectorStatus,
  });

  const resolvedCrewDefaults = useMemo(() => {
    const slots = sectorCrewSlots;
    const findName = (positions) => {
      const slot = slots.find((s) => positions.includes(s.position));
      if (!slot) return "";
      const member = (crew || []).find(
        (c) => String(c.id) === String(slot.crewId)
      );
      return member?.fullName || "";
    };
    return {
      pic: findName(["captain", "CPT", "tri"]),
      sic: findName(["firstOfficer", "FO"]),
    };
  }, [sectorCrewSlots, crew]);

  useEffect(() => {
    if (flight) {
      const dDate = sectorActual?.std
        ? String(sectorActual.std).slice(0, 10)
        : defaultDepDate;
      const aDate = sectorActual?.sta
        ? String(sectorActual.sta).slice(0, 10)
        : defaultArrDate;

      setDepDate(dDate);
      setArrDate(aDate);

      const existing = sectorActual || {};
      const rawMode = existing.nightMode;
      const initMode =
        rawMode === "auto" || rawMode === "block_sunset" || rawMode === "manual"
          ? rawMode
          : Number(existing.night) > 0
          ? "manual"
          : "auto";
      setDraft({
        actual: {
          std: existing.std || sectorStdIso || "",
          sta: existing.sta || sectorStaIso || "",
          takeoff: existing.takeoff || "",
          landing: existing.landing || "",
          pic: existing.pic || resolvedCrewDefaults.pic || "",
          sic: existing.sic || resolvedCrewDefaults.sic || "",
          picFlying: existing.picFlying ?? false,
          pilotMonitoring: existing.pilotMonitoring ?? "",
          blockFuel: existing.blockFuel ?? "",
          fuelUsed: existing.fuelUsed ?? "",
          fuelRemaining: existing.fuelRemaining ?? "",
          fuelUnit: existing.fuelUnit || "lbs",
          uplift: existing.uplift ?? "",
          upliftUnit: existing.upliftUnit || "lbs",
          night: existing.night ?? 0,
          nightTime: existing.nightTime || minutesToHHMM(existing.night ?? 0),
          nightMode: initMode,
          instrument: existing.instrument ?? 0,
          delayCode: existing.delayCode || "",
          delayMinutes: existing.delayMinutes ?? "",
          restFacility: existing.restFacility || "Suitable",
          paxCount:
            existing.paxCount ??
            (isMainSector ? flight?.pax : activeLeg?.pax) ??
            "",
          childrenCount: existing.childrenCount ?? "",
          infantsCount: existing.infantsCount ?? "",
          bagsCount: existing.bagsCount ?? "",
          cargoWeight:
            existing.cargoWeight ??
            (isMainSector ? flight?.cargo : activeLeg?.cargo) ??
            "",
          flightLogRef: existing.flightLogRef || "",
          discretionExtension: Boolean(existing.discretionExtension),
          notes: existing.notes || "",
        },
        status:
          sectorStatus === "CANCELLED"
            ? "CANCELLED"
            : "CONFIRMED",
      });
    }
  }, [flight, activeLegIdx, resolvedCrewDefaults]);

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  if (!flight) return null;

  const upd = (field, value) => {
    setDraft((d) => ({
      ...d,
      actual: { ...(d.actual || {}), [field]: value },
    }));
  };

  const updTimeField = (field, dateStr, hhmm) => {
    jlTouchedRef.current = true;
    if (!hhmm) {
      upd(field, "");
      return;
    }
    const cleanDate = dateStr || defaultDepDate;
    upd(field, `${cleanDate}T${hhmm}:00Z`);
  };

  const handleFuelChange = (field, rawVal) => {
    const numVal = rawVal === "" ? "" : Number(rawVal);
    setDraft((d) => {
      const nextActual = { ...(d.actual || {}), [field]: numVal };
      if (field === "blockFuel" || field === "fuelUsed") {
        const bf = Number(nextActual.blockFuel);
        const fu = Number(nextActual.fuelUsed);
        if (
          nextActual.blockFuel !== "" &&
          nextActual.fuelUsed !== "" &&
          !Number.isNaN(bf) &&
          !Number.isNaN(fu)
        ) {
          nextActual.fuelRemaining = Math.max(0, bf - fu);
        }
      }
      return { ...d, actual: nextActual };
    });
  };

  const bloffHHMM = draft.actual?.std ? String(draft.actual.std).slice(11, 16) : "";
  const toHHMM = draft.actual?.takeoff ? String(draft.actual.takeoff).slice(11, 16) : "";
  const ldgHHMM = draft.actual?.landing ? String(draft.actual.landing).slice(11, 16) : "";
  const blonHHMM = draft.actual?.sta ? String(draft.actual.sta).slice(11, 16) : "";

  const blockDur = calcDuration24(bloffHHMM, blonHHMM);
  const flightDur = calcDuration24(toHHMM, ldgHHMM);
  const schedStdHHMM = sectorStdIso ? String(sectorStdIso).slice(11, 16) : "";
  const schedStaHHMM = sectorStaIso ? String(sectorStaIso).slice(11, 16) : "";
  const schedDur = calcDuration24(schedStdHHMM, schedStaHHMM);
  const jlValidation = useMemo(
    () =>
      validateJourneyLogTimings({
        bloffHHMM,
        toHHMM,
        ldgHHMM,
        blonHHMM,
        schedStdHHMM,
        schedStaHHMM,
      }),
    [bloffHHMM, toHHMM, ldgHHMM, blonHHMM, schedStdHHMM, schedStaHHMM]
  );
  useEffect(() => {
    jlTouchedRef.current = false;
    lastJlErrSigRef.current = "";
  }, [flight?.id, activeLegIdx]);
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
  const acftObj = (fleet || []).find((a) => a.reg === sectorAcft);

  const autoNightCalc = useMemo(
    () =>
      calcAirborneNightMinutes({
        depCode: sectorDep,
        arrCode: sectorArr,
        dateStr: depDate || sectorBaseDate,
        toHHMM,
        ldgHHMM,
        bloffHHMM,
        blonHHMM,
      }),
    [sectorDep, sectorArr, depDate, sectorBaseDate, toHHMM, ldgHHMM, bloffHHMM, blonHHMM]
  );

  const blockNightCalc = useMemo(
    () =>
      calcBlockNightMinutes({
        depCode: sectorDep,
        arrCode: sectorArr,
        dateStr: depDate || sectorBaseDate,
        bloffHHMM,
        blonHHMM,
      }),
    [sectorDep, sectorArr, depDate, sectorBaseDate, bloffHHMM, blonHHMM]
  );

  const rawNightMode = draft.actual?.nightMode || "auto";
  const nightMode =
    rawNightMode === "auto" || rawNightMode === "block_sunset" || rawNightMode === "manual"
      ? rawNightMode
      : "manual";
  const effectiveNightMin =
    nightMode === "auto"
      ? autoNightCalc.minutes
      : nightMode === "block_sunset"
      ? blockNightCalc.minutes
      : Number(draft.actual?.night ?? 0);
  const effectiveNightHHMM = minutesToHHMM(effectiveNightMin);

  useEffect(() => {
    if (nightMode === "auto") {
      setDraft((d) => {
        if (
          d.actual?.night === autoNightCalc.minutes &&
          d.actual?.nightTime === autoNightCalc.hhmm
        ) {
          return d;
        }
        return {
          ...d,
          actual: {
            ...(d.actual || {}),
            night: autoNightCalc.minutes,
            nightTime: autoNightCalc.hhmm,
          },
        };
      });
    } else if (nightMode === "block_sunset") {
      setDraft((d) => {
        if (
          d.actual?.night === blockNightCalc.minutes &&
          d.actual?.nightTime === blockNightCalc.hhmm
        ) {
          return d;
        }
        return {
          ...d,
          actual: {
            ...(d.actual || {}),
            night: blockNightCalc.minutes,
            nightTime: blockNightCalc.hhmm,
          },
        };
      });
    }
  }, [
    nightMode,
    autoNightCalc.minutes,
    autoNightCalc.hhmm,
    blockNightCalc.minutes,
    blockNightCalc.hhmm,
  ]);

  const activeNightCalc = nightMode === "block_sunset" ? blockNightCalc : autoNightCalc;
  const sunsetHint =
    activeNightCalc?.source === "solar" && activeNightCalc?.depSun?.sunsetUtc
      ? `Sunset ${sectorDep || ""}: ${activeNightCalc.depSun.sunsetUtc}z`
      : "";

  const handleSave = async () => {
    let stdValue = draft.actual?.std || sectorStdIso || "";
    let staValue = draft.actual?.sta || sectorStaIso || "";
    if (!String(stdValue).trim()) {
      stdValue = new Date().toISOString().slice(0, 16) + ":00Z";
    }
    if (!String(staValue).trim()) {
      staValue = new Date().toISOString().slice(0, 16) + ":00Z";
    }

    const savedActual = {
      ...draft.actual,
      std: stdValue,
      sta: staValue,
    };
    const savedStatus = draft.status || "CONFIRMED";

    setSaving(true);
    try {
      if (isMainSector) {
        await onSave({
          ...flight,
          actual: savedActual,
          status: savedStatus,
        });
      } else {
        const nextLegs = [...legs];
        nextLegs[activeLegIdx] = {
          ...nextLegs[activeLegIdx],
          actual: savedActual,
          status: savedStatus,
        };
        await onSave({
          ...flight,
          legs: nextLegs,
        });
      }
      onClose();
    } catch (e) {
      console.error("Save JL error:", e);
      showToast(lbl("فشل الحفظ: ", "Save failed: ") + (e?.message || e), "error");
    } finally {
      setSaving(false);
    }
  };

  const fuelUnit = draft.actual?.fuelUnit || "lbs";

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-2 sm:p-4 backdrop-blur-xs"
      style={{ backgroundColor: "rgba(0,0,0,0.65)" }}
      onClick={onClose}
    >
      <div
        dir={langMode === "en" ? "ltr" : "rtl"}
        className="w-full max-w-xl max-h-[92vh] rounded-xl border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
          color: "var(--text-primary)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ═══ COMPACT HEADER ═══ */}
        <header
          className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xs sm:text-sm font-bold truncate">
                  {lbl("الرحلة المكتملة · سجل الرحلة (JL)", "Completed Flight · Journey Log")}
                </h2>
                <span className="text-xs font-mono font-bold text-sky-600 dark:text-sky-400">
                  {sectorFlightNo} · {sectorDep} → {sectorArr}
                </span>
              </div>
              <div
                className="text-[10px] font-mono tabular-nums flex items-center gap-1.5"
                style={{ color: "var(--text-muted)" }}
              >
                <span>{sectorAcft || "—"} {acftObj?.type ? `(${acftObj.type})` : ""}</span>
                <span>·</span>
                <span>{sectorBaseDate}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md border hover:opacity-80 transition shrink-0"
            style={{
              borderColor: "var(--border-default)",
              color: "var(--text-muted)",
            }}
            title={lbl("إغلاق (ESC)", "Close (ESC)")}
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Sector Switcher when multi-sector */}
        {legs.length > 0 && (
          <div
            className="px-3.5 py-1.5 border-b flex items-center gap-1.5 overflow-x-auto shrink-0"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
          >
            <span className="text-[10px] font-bold shrink-0" style={{ color: "var(--text-muted)" }}>
              {lbl("السكتر:", "Sector:")}
            </span>
            <button
              type="button"
              onClick={() => setActiveLegIdx(-1)}
              className={`px-2 py-0.5 rounded text-[11px] font-bold font-mono border shrink-0 transition ${
                isMainSector
                  ? "bg-sky-600 text-white border-sky-600"
                  : "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              }`}
            >
              S1 · {flight.dep || "—"}→{flight.arr || "—"}
            </button>
            {legs.map((lg, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveLegIdx(idx)}
                className={`px-2 py-0.5 rounded text-[11px] font-bold font-mono border shrink-0 transition ${
                  activeLegIdx === idx
                    ? "bg-purple-600 text-white border-purple-600"
                    : "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                S{idx + 2} · {lg.dep || "—"}→{lg.arr || "—"}
              </button>
            ))}
          </div>
        )}

        {/* ═══ SIMPLE FORM BODY (MATCHING SCREENSHOTS) ═══ */}
        <main className="flex-1 overflow-y-auto text-xs" dir="ltr">
          {/* 1. BLOFF* / T/O* / LDG* / BLON* */}
          <div className="p-3 border-b space-y-2" style={{ borderColor: "var(--border-default)" }}>
            <div className="flex flex-wrap items-end gap-2">
              <div className="grid grid-cols-4 gap-2 flex-1 min-w-[240px]">
                <div>
                  <label
                    className={`block text-[10.5px] font-bold mb-0.5 ${
                      jlValidation.invalidFields.bloff
                        ? "text-red-600 dark:text-red-400"
                        : ""
                    }`}
                  >
                    BLOFF*:
                  </label>
                  <Time24Input
                    value={bloffHHMM}
                    onChange={(hhmm) => updTimeField("std", depDate, hhmm)}
                    compact={true}
                    showNowButton={false}
                    invalid={jlValidation.invalidFields.bloff}
                  />
                </div>
                <div>
                  <label
                    className={`block text-[10.5px] font-bold mb-0.5 ${
                      jlValidation.invalidFields.to
                        ? "text-red-600 dark:text-red-400"
                        : ""
                    }`}
                  >
                    T/O*:
                  </label>
                  <Time24Input
                    value={toHHMM}
                    onChange={(hhmm) => updTimeField("takeoff", depDate, hhmm)}
                    compact={true}
                    showNowButton={false}
                    invalid={jlValidation.invalidFields.to}
                  />
                </div>
                <div>
                  <label
                    className={`block text-[10.5px] font-bold mb-0.5 ${
                      jlValidation.invalidFields.ldg
                        ? "text-red-600 dark:text-red-400"
                        : ""
                    }`}
                  >
                    LDG*:
                  </label>
                  <Time24Input
                    value={ldgHHMM}
                    onChange={(hhmm) => updTimeField("landing", arrDate, hhmm)}
                    compact={true}
                    showNowButton={false}
                    invalid={jlValidation.invalidFields.ldg}
                  />
                </div>
                <div>
                  <label
                    className={`block text-[10.5px] font-bold mb-0.5 ${
                      jlValidation.invalidFields.blon
                        ? "text-red-600 dark:text-red-400"
                        : ""
                    }`}
                  >
                    BLON*:
                  </label>
                  <Time24Input
                    value={blonHHMM}
                    onChange={(hhmm) => updTimeField("sta", arrDate, hhmm)}
                    compact={true}
                    showNowButton={false}
                    invalid={jlValidation.invalidFields.blon}
                  />
                </div>
              </div>
            </div>

            <div
              className="flex items-center justify-between text-[11px] font-mono tabular-nums pt-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              <span>
                All times in UTC
                {schedDur.minutes > 0 ? ` · Sched: ${schedDur.hhmm}` : ""}
              </span>
              <div className="flex items-center gap-6 font-bold" style={{ color: "var(--text-primary)" }}>
                <span
                  className={
                    jlValidation.invalidFields.to || jlValidation.invalidFields.ldg
                      ? "text-red-600 dark:text-red-400"
                      : ""
                  }
                >
                  Σ {toHHMM && ldgHHMM ? flightDur.hhmm : "00:00"}
                </span>
                <span
                  className={
                    jlValidation.invalidFields.bloff || jlValidation.invalidFields.blon
                      ? "text-red-600 dark:text-red-400"
                      : ""
                  }
                >
                  Σ {bloffHHMM && blonHHMM ? blockDur.hhmm : "00:00"}
                </span>
              </div>
            </div>

            {jlValidation.hasError && (
              <div
                dir={langMode !== "en" ? "rtl" : "ltr"}
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-400/70 bg-red-50 dark:bg-red-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 dark:text-red-300"
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                <div className="space-y-0.5 leading-snug">
                  {jlValidation.issues.map((issue) => (
                    <div key={issue.code}>{lbl(issue.ar, issue.en)}</div>
                  ))}
                </div>
              </div>
            )}

            {/* Fuel Block (Compact 3-up row) */}
            <div className="grid grid-cols-3 gap-2 pt-1.5">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-0.5">
                  Block fuel* ({fuelUnit})
                </label>
                <input
                  type="number"
                  value={draft.actual?.blockFuel ?? ""}
                  onChange={(e) => handleFuelChange("blockFuel", e.target.value)}
                  placeholder="7500"
                  className="w-full h-7 px-2 text-xs font-mono tabular-nums rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-0.5">
                  Fuel used* ({fuelUnit})
                </label>
                <input
                  type="number"
                  value={draft.actual?.fuelUsed ?? ""}
                  onChange={(e) => handleFuelChange("fuelUsed", e.target.value)}
                  placeholder="3850"
                  className="w-full h-7 px-2 text-xs font-mono tabular-nums rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-0.5">
                  Remaining*
                </label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    value={draft.actual?.fuelRemaining ?? ""}
                    onChange={(e) => handleFuelChange("fuelRemaining", e.target.value)}
                    placeholder="3650"
                    className="w-full h-7 px-2 text-xs font-mono tabular-nums font-bold rounded border bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 outline-none"
                  />
                  <select
                    value={fuelUnit}
                    onChange={(e) => upd("fuelUnit", e.target.value)}
                    className="h-7 px-1 text-[11px] rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none shrink-0"
                  >
                    <option value="lbs">lbs</option>
                    <option value="kg">kg</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* 2. OPTIONAL JL FIELDS SECTION HEADER */}
          <div className="px-3 py-1 bg-slate-200/75 dark:bg-slate-800/80 border-b text-[10.5px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200" style={{ borderColor: "var(--border-default)" }}>
            OPTIONAL JL FIELDS
          </div>

          {/* 3. OPTIONAL JL FIELDS — COMPACT 2-COLUMN GRID */}
          <div className="p-2.5 space-y-2">
            <div className="grid grid-cols-2 gap-x-2.5 gap-y-1.5">
              {/* In-flight Rest Facility */}
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">In-flight Rest Facility</label>
                <select
                  value={draft.actual?.restFacility || "Suitable"}
                  onChange={(e) => upd("restFacility", e.target.value)}
                  className="w-full h-7 px-2 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                >
                  <option value="Suitable">Suitable</option>
                  <option value="Not Suitable">Not Suitable</option>
                  <option value="Class 1">Class 1</option>
                  <option value="Class 2">Class 2</option>
                  <option value="Class 3">Class 3</option>
                </select>
              </div>

              {/* Pilot monitoring */}
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">Pilot monitoring</label>
                <input
                  type="text"
                  value={draft.actual?.pilotMonitoring || ""}
                  onChange={(e) => upd("pilotMonitoring", e.target.value)}
                  placeholder="---"
                  className="w-full h-7 px-2 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none focus:border-sky-500"
                />
              </div>

              {/* Uplift */}
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">Uplift</label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    value={draft.actual?.uplift ?? ""}
                    onChange={(e) =>
                      upd("uplift", e.target.value === "" ? "" : Number(e.target.value))
                    }
                    placeholder="0"
                    className="w-full h-7 px-2 text-xs font-mono tabular-nums rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none focus:border-sky-500"
                  />
                  <select
                    value={draft.actual?.upliftUnit || "lbs"}
                    onChange={(e) => upd("upliftUnit", e.target.value)}
                    className="h-7 px-1 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none shrink-0"
                  >
                    <option value="lbs">lbs</option>
                    <option value="kg">kg</option>
                  </select>
                </div>
              </div>

              {/* Flight log */}
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">Flight log Ref</label>
                <input
                  type="text"
                  value={draft.actual?.flightLogRef || ""}
                  onChange={(e) => upd("flightLogRef", e.target.value)}
                  placeholder="---"
                  className="w-full h-7 px-2 text-xs font-mono rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                />
              </div>

              {/* Delay code */}
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">Delay code</label>
                <DelayCodeInput
                  code={draft.actual?.delayCode || ""}
                  minutes={draft.actual?.delayMinutes ?? ""}
                  onChangeCode={(c) => upd("delayCode", c)}
                  onChangeMinutes={(m) => upd("delayMinutes", m)}
                  className="w-full"
                />
              </div>

              {/* Night time (Post-sunset Flight Time / Block Time only) */}
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">Night time (Sunset)</label>
                <NightTimeInput
                  valueHHMM={effectiveNightHHMM}
                  nightMode={nightMode}
                  sunsetInAirHHMM={autoNightCalc.hhmm}
                  sunsetBlockHHMM={blockNightCalc.hhmm}
                  sunsetInfoText={
                    nightMode === "auto"
                      ? `${sunsetHint ? `${sunsetHint} · ` : ""}${lbl("فلايت تيم بعد الغروب", "Airborne after sunset")}`
                      : nightMode === "block_sunset"
                      ? `${sunsetHint ? `${sunsetHint} · ` : ""}${lbl("بلوك تايم بعد الغروب", "Block after sunset")}`
                      : ""
                  }
                  onSelectPreset={(modeId, hhmm, mins) => {
                    setDraft((d) => ({
                      ...d,
                      actual: {
                        ...(d.actual || {}),
                        nightMode: modeId,
                        nightTime: hhmm,
                        night: mins,
                      },
                    }));
                  }}
                  onManualChange={(hhmm, mins) => {
                    setDraft((d) => ({
                      ...d,
                      actual: {
                        ...(d.actual || {}),
                        nightMode: "manual",
                        nightTime: hhmm,
                        night: mins,
                      },
                    }));
                  }}
                  className="w-full"
                />
              </div>
            </div>

            {/* PAX / Children / Infants / Bags / Cargo 5-up row */}
            <div className="grid grid-cols-5 gap-1.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">PAX</label>
                <input
                  type="number"
                  min={0}
                  value={draft.actual?.paxCount ?? ""}
                  onChange={(e) => upd("paxCount", e.target.value)}
                  placeholder="0"
                  className="w-full h-7 px-2 text-xs font-mono tabular-nums rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">Children</label>
                <input
                  type="number"
                  min={0}
                  value={draft.actual?.childrenCount ?? ""}
                  onChange={(e) => upd("childrenCount", e.target.value)}
                  placeholder="0"
                  className="w-full h-7 px-2 text-xs font-mono tabular-nums rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">Infants</label>
                <input
                  type="number"
                  min={0}
                  value={draft.actual?.infantsCount ?? ""}
                  onChange={(e) => upd("infantsCount", e.target.value)}
                  placeholder="0"
                  className="w-full h-7 px-2 text-xs font-mono tabular-nums rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">Bags</label>
                <input
                  type="number"
                  min={0}
                  value={draft.actual?.bagsCount ?? ""}
                  onChange={(e) => upd("bagsCount", e.target.value)}
                  placeholder="0"
                  className="w-full h-7 px-2 text-xs font-mono tabular-nums rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">Cargo</label>
                <input
                  type="number"
                  min={0}
                  value={draft.actual?.cargoWeight ?? ""}
                  onChange={(e) => upd("cargoWeight", e.target.value)}
                  placeholder="0"
                  className="w-full h-7 px-2 text-xs font-mono tabular-nums rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                />
              </div>
            </div>

            {/* Status + Discretion + Remarks compact bottom bar */}
            <div className="grid grid-cols-[150px_1fr_auto] items-end gap-2 pt-1.5 border-t" style={{ borderColor: "var(--border-default)" }}>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">Status</label>
                <select
                  value={draft.status}
                  onChange={(e) => setDraft({ ...draft, status: e.target.value })}
                  className="w-full h-7 px-2 text-xs font-bold rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                >
                  {draft.status &&
                    !flightStatuses.some(
                      (s) => String(s.key).toUpperCase() === String(draft.status).toUpperCase()
                    ) && (
                      <option value={draft.status}>{draft.status}</option>
                    )}
                  {flightStatuses.map((st) => (
                    <option key={st.key} value={st.key}>
                      {lbl(`${st.ar || st.key} (${st.key})`, st.en || st.key)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-0.5">Remarks</label>
                <input
                  type="text"
                  value={draft.actual?.notes || ""}
                  onChange={(e) => upd("notes", e.target.value)}
                  placeholder="Notes..."
                  className="w-full h-7 px-2 text-xs rounded border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 outline-none"
                />
              </div>
              <label className="flex items-center gap-1.5 h-7 px-2 rounded border border-slate-200 dark:border-slate-700 cursor-pointer text-[11px] font-medium whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={Boolean(draft.actual?.discretionExtension)}
                  onChange={(e) => upd("discretionExtension", e.target.checked)}
                  className="w-3.5 h-3.5 accent-sky-600 rounded cursor-pointer"
                />
                <span>Discretion</span>
              </label>
            </div>
          </div>
        </main>

        {/* ═══ COMPACT FOOTER (SAVE / DELETE / CANCEL) ═══ */}
        <footer
          className="px-3.5 py-2.5 border-t flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}
          dir="ltr"
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="px-4 py-1.5 rounded text-xs font-bold text-white bg-sky-500 hover:bg-sky-600 disabled:opacity-50 transition flex items-center gap-1.5 shadow-2xs"
            >
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saving ? "SAVING..." : "SAVE"}</span>
            </button>

            {typeof onDelete === "function" && flight?.id && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  const ok = await confirmAction(
                    lbl(
                      `هل أنت متأكد من حذف هذه الرحلة (${sectorFlightNo}) نهائياً؟`,
                      `Are you sure you want to permanently delete flight ${sectorFlightNo}?`
                    )
                  );
                  if (ok) {
                    await onDelete(flight.id);
                    onClose();
                  }
                }}
                className="px-3 py-1.5 rounded text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-50 transition flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>DELETE FLIGHT</span>
              </button>
            )}

            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-3.5 py-1.5 rounded border text-xs font-bold hover:opacity-80 transition"
              style={{
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
                backgroundColor: "var(--bg-card)",
              }}
            >
              CANCEL
            </button>

            {typeof onOpenJourneyLogForm === "function" && flight?.id && (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  const previewFlight = isMainSector
                    ? { ...flight, actual: { ...draft.actual }, status: draft.status || flight.status }
                    : {
                        ...flight,
                        legs: legs.map((lg, idx) =>
                          idx === activeLegIdx
                            ? { ...lg, actual: { ...draft.actual }, status: draft.status || lg.status }
                            : lg
                        ),
                      };
                  onOpenJourneyLogForm(previewFlight, activeLegIdx);
                }}
                className="px-3 py-1.5 rounded text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 transition flex items-center gap-1.5 cursor-pointer"
                title={lbl("عرض نموذج سجل الرحلة الرسمي بالبيانات المدخلة", "Open official Journey Log form with entered data")}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>JL FORM</span>
              </button>
            )}
          </div>

          <span className="text-[10.5px] font-mono tabular-nums hidden sm:inline" style={{ color: "var(--text-muted)" }}>
            Block {blockDur.hhmm} · Night {effectiveNightHHMM}
          </span>
        </footer>
      </div>
    </div>
  );
}

export default CompleteFlightModal;
