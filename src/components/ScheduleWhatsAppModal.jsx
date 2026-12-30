/* ═══════════════════════════════════════════════════════════
 * SCHEDULE WHATSAPP MODAL & FORMATTER
 * Generates aviation dispatch schedule message matching:
 * GOOD EVENING PLEASE NOTE SCHEDULE FOR A319 5AONI 26DEC26
 * ========
 * ED1700Z HLLT - HLMS     02PAX
 * ED1830Z HLMS - LTFM     07PAX
 * ED2230Z LTFM - HLLT     FERRY
 * ===================
 * CABIN CREW PICK UP TIME  : 16:30 LT
 * ===================
 * COCKPIT CREW PICK UP TIME : 17:00 LT
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo } from "react";
import { X, Copy, Share2, Check, RotateCcw, Clock } from "lucide-react";
import { useBiText, useLangMode } from "../contexts";
import { safeArray } from "../utils/helpers";
import { showToast } from "../utils/dialog";

const MONTHS_UPPER = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
];

function formatDateAviationUpper(rawDate) {
  const s = String(rawDate || "").trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const yy = m[1].slice(-2);
    const mmIdx = Math.max(0, Math.min(11, parseInt(m[2], 10) - 1));
    const dd = m[3];
    return `${dd}${MONTHS_UPPER[mmIdx]}${yy}`;
  }
  const d = s ? new Date(s) : new Date();
  if (isNaN(d.getTime())) return "";
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mon = MONTHS_UPPER[d.getUTCMonth()];
  const yy = String(d.getUTCFullYear()).slice(-2);
  return `${dd}${mon}${yy}`;
}

function extractHHMM4(rawStd) {
  const s = String(rawStd || "").trim();
  if (!s) return "0000";
  const isoMatch = s.match(/T(\d{2}):(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}${isoMatch[2]}`;
  const hmMatch = s.match(/^(\d{1,2}):(\d{1,2})/);
  if (hmMatch) {
    const hh = String(Math.min(23, Math.max(0, parseInt(hmMatch[1], 10) || 0))).padStart(2, "0");
    const mm = String(Math.min(59, Math.max(0, parseInt(hmMatch[2], 10) || 0))).padStart(2, "0");
    return `${hh}${mm}`;
  }
  const digits = s.replace(/[^0-9]/g, "");
  if (digits.length >= 4) return digits.slice(0, 4);
  return "0000";
}

function computeDefaultPickupTimes(dateStr, stdRaw) {
  const hhmm = extractHHMM4(stdRaw);
  const hh = parseInt(hhmm.slice(0, 2), 10) || 0;
  const mm = parseInt(hhmm.slice(2, 4), 10) || 0;
  const safeDate =
    dateStr && /^\d{4}-\d{2}-\d{2}/.test(String(dateStr))
      ? String(dateStr).slice(0, 10)
      : new Date().toISOString().slice(0, 10);
  const utcMs = Date.parse(`${safeDate}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00.000Z`);
  if (isNaN(utcMs)) {
    return { cabin: "16:30", cockpit: "17:00" };
  }
  const fmtLocal = (ms) => {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  // Cabin crew pick-up: 2h30m before ETD LT; Cockpit crew pick-up: 2h00m before ETD LT
  return {
    cabin: fmtLocal(utcMs - 150 * 60000),
    cockpit: fmtLocal(utcMs - 120 * 60000),
  };
}

function normalizeRegClean(val) {
  return String(val || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function getDefaultGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return "GOOD MORNING";
  if (hr < 17) return "GOOD AFTERNOON";
  return "GOOD EVENING";
}

export function normalizeFlightOrFormToScheduleData(source, fleet = []) {
  if (!source) {
    return {
      acft: "",
      flightNo: "",
      date: new Date().toISOString().slice(0, 10),
      sectors: [],
      crewSlots: [],
      cabinPickup: "16:30",
      cockpitPickup: "17:00",
    };
  }

  // OperationsQuickHub form shape (has sectors array)
  if (Array.isArray(source.sectors)) {
    const firstSec = source.sectors[0] || {};
    const firstStd = firstSec.std || "08:00";
    const baseDate = firstSec.date || source.date || new Date().toISOString().slice(0, 10);
    const defaults = computeDefaultPickupTimes(baseDate, firstStd);
    return {
      acft: source.acft || "",
      flightNo: source.flightNo || "",
      date: baseDate,
      sectors: source.sectors,
      crewSlots: source.sectors.flatMap((s) => safeArray(s.crewSlots)),
      cabinPickup: source.cabinPickupTime || defaults.cabin,
      cockpitPickup: source.cockpitPickupTime || defaults.cockpit,
      fleet,
    };
  }

  // Standard Flight record from ScheduleBoard
  const baseDate = source.std
    ? String(source.std).slice(0, 10)
    : source.date || new Date().toISOString().slice(0, 10);
  const mainSector = {
    dep: source.dep || "",
    arr: source.arr || "",
    std: source.std || "",
    flightNature:
      source.flightNature ||
      (Number(source.pax) > 0 || source.pax === "" || source.pax === undefined
        ? "PAX"
        : "FERRY"),
    pax: source.pax ?? 0,
  };
  const legs = safeArray(source.legs).map((leg) => ({
    dep: leg.dep || "",
    arr: leg.arr || "",
    std: leg.std || "",
    flightNature:
      leg.flightNature ||
      (Number(leg.pax) > 0 || leg.pax === "" || leg.pax === undefined
        ? "PAX"
        : "FERRY"),
    pax: leg.pax ?? 0,
  }));
  const allSectors = [mainSector, ...legs];
  const defaults = computeDefaultPickupTimes(baseDate, source.std);
  const allCrewSlots = [
    ...safeArray(source.crewSlots),
    ...safeArray(source.legs).flatMap((l) => safeArray(l.crewSlots)),
  ];

  return {
    acft: source.acft || "",
    flightNo: source.flightNo || "",
    date: baseDate,
    sectors: allSectors,
    crewSlots: allCrewSlots,
    cabinPickup: source.cabinPickupTime || defaults.cabin,
    cockpitPickup: source.cockpitPickupTime || defaults.cockpit,
    fleet,
  };
}

export function formatScheduleWhatsAppText({
  acft = "",
  flightNo = "",
  date = "",
  sectors = [],
  fleet = [],
  greeting = "GOOD EVENING",
  cabinPickup = "16:30",
  cockpitPickup = "17:00",
}) {
  const targetAcft = String(acft || "").trim().toUpperCase();
  const targetRegNorm = normalizeRegClean(targetAcft);
  const acftObj = (fleet || []).find(
    (a) =>
      normalizeRegClean(a.reg) === targetRegNorm ||
      String(a.reg || "").trim().toUpperCase() === targetAcft
  );
  const acftType = String(acftObj?.type || "").trim().toUpperCase();
  const acftRegClean = normalizeRegClean(acftObj?.reg || targetAcft || flightNo);
  const dateLabel = formatDateAviationUpper(date);

  const headerParts = [acftType, acftRegClean, dateLabel].filter(Boolean);
  const headerLine = `${greeting} PLEASE NOTE SCHEDULE FOR ${headerParts.join(" ")}`;

  const sectorLines = (sectors || []).map((sec) => {
    const hhmm = extractHHMM4(sec.std);
    const dep = String(sec.dep || "----").trim().toUpperCase();
    const arr = String(sec.arr || "----").trim().toUpperCase();
    const isFerry = String(sec.flightNature || "").toUpperCase() === "FERRY";
    const paxCount = Math.max(0, parseInt(sec.pax, 10) || 0);
    const payloadStr = isFerry
      ? "FERRY"
      : `${String(paxCount).padStart(2, "0")}PAX`;
    return `ED${hhmm}Z ${dep} - ${arr}     ${payloadStr}`;
  });

  const cleanCabin = String(cabinPickup || "").trim() || "16:30";
  const cleanCockpit = String(cockpitPickup || "").trim() || "17:00";

  return [
    headerLine,
    "========",
    ...(sectorLines.length > 0 ? sectorLines : ["ED0000Z ---- - ----     00PAX"]),
    "===================",
    `CABIN CREW PICK UP TIME  : ${cleanCabin} LT`,
    "===================",
    `COCKPIT CREW PICK UP TIME : ${cleanCockpit} LT`,
  ].join("\n");
}

export function ScheduleWhatsAppModal({
  isOpen,
  onClose,
  flightData,
  fleet = [],
  crew = [],
}) {
  const lbl = useBiText();
  const langMode = useLangMode();

  const normalized = useMemo(
    () => normalizeFlightOrFormToScheduleData(flightData, fleet),
    [flightData, fleet]
  );

  const [greeting, setGreeting] = useState(() => getDefaultGreeting());
  const [cabinPickup, setCabinPickup] = useState(normalized.cabinPickup);
  const [cockpitPickup, setCockpitPickup] = useState(normalized.cockpitPickup);
  const [customMessage, setCustomMessage] = useState("");
  const [isManuallyEdited, setIsManuallyEdited] = useState(false);
  const [copied, setCopied] = useState(false);
  const [recipientPhone, setRecipientPhone] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setGreeting(getDefaultGreeting());
    setCabinPickup(normalized.cabinPickup);
    setCockpitPickup(normalized.cockpitPickup);
    setIsManuallyEdited(false);
    setCopied(false);
    setRecipientPhone("");
  }, [isOpen, normalized.cabinPickup, normalized.cockpitPickup]);

  const generatedMessage = useMemo(
    () =>
      formatScheduleWhatsAppText({
        acft: normalized.acft,
        flightNo: normalized.flightNo,
        date: normalized.date,
        sectors: normalized.sectors,
        fleet,
        greeting,
        cabinPickup,
        cockpitPickup,
      }),
    [normalized, fleet, greeting, cabinPickup, cockpitPickup]
  );

  const finalMessage = isManuallyEdited ? customMessage : generatedMessage;

  useEffect(() => {
    if (!isManuallyEdited) {
      setCustomMessage(generatedMessage);
    }
  }, [generatedMessage, isManuallyEdited]);

  const crewContacts = useMemo(() => {
    const seen = new Set();
    const list = [];
    safeArray(normalized.crewSlots).forEach((s) => {
      if (!s?.crewId || seen.has(String(s.crewId))) return;
      const m = (crew || []).find((c) => String(c.id) === String(s.crewId));
      const cleanPhone = String(m?.phone || "").replace(/[^\d]/g, "");
      if (m && cleanPhone) {
        seen.add(String(s.crewId));
        list.push({
          id: m.id,
          name: m.fullName || m.empNo || cleanPhone,
          phone: cleanPhone,
        });
      }
    });
    return list;
  }, [normalized.crewSlots, crew]);

  if (!isOpen) return null;

  const waUrl = recipientPhone
    ? `https://wa.me/${recipientPhone}?text=${encodeURIComponent(finalMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(finalMessage)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(finalMessage);
      setCopied(true);
      showToast(lbl("تم نسخ رسالة الجدول بنجاح", "Schedule message copied"), "success");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast(lbl("تعذر النسخ التلقائي", "Copy failed"), "warning");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1000] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        dir={langMode === "en" ? "ltr" : "rtl"}
        className="w-full max-w-lg rounded-2xl border shadow-2xl p-4 space-y-3"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
          color: "var(--text-primary)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
            <Share2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>
              {lbl("نموذج إرسال الرحلة عبر واتساب", "WhatsApp Flight Schedule")}
            </span>
          </h4>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Greeting Switcher */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl border" style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}>
          {[
            { key: "GOOD MORNING", label: lbl("صباح الخير", "Morning") },
            { key: "GOOD AFTERNOON", label: lbl("مساء النور", "Afternoon") },
            { key: "GOOD EVENING", label: lbl("مساء الخير", "Evening") },
          ].map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => {
                setGreeting(g.key);
                setIsManuallyEdited(false);
              }}
              className={`min-h-[36px] rounded-lg text-xs font-bold transition ${
                greeting === g.key
                  ? "bg-emerald-600 text-white"
                  : "hover:bg-black/5 dark:hover:bg-white/5"
              }`}
              style={greeting === g.key ? undefined : { color: "var(--text-muted)" }}
            >
              {g.label}
            </button>
          ))}
        </div>

        {/* Pick Up Times (LT) */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              className="text-[11px] font-bold flex items-center gap-1 mb-1"
              style={{ color: "var(--text-muted)" }}
            >
              <Clock className="w-3 h-3 text-sky-500" />
              <span>{lbl("التقاط الضيافة (LT)", "Cabin Pick Up (LT)")}</span>
            </label>
            <input
              type="text"
              dir="ltr"
              value={cabinPickup}
              onChange={(e) => {
                setCabinPickup(e.target.value);
                setIsManuallyEdited(false);
              }}
              placeholder="16:30"
              className="w-full h-10 px-3 rounded-xl border font-mono text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            />
          </div>
          <div>
            <label
              className="text-[11px] font-bold flex items-center gap-1 mb-1"
              style={{ color: "var(--text-muted)" }}
            >
              <Clock className="w-3 h-3 text-indigo-500" />
              <span>{lbl("التقاط الطيارين (LT)", "Cockpit Pick Up (LT)")}</span>
            </label>
            <input
              type="text"
              dir="ltr"
              value={cockpitPickup}
              onChange={(e) => {
                setCockpitPickup(e.target.value);
                setIsManuallyEdited(false);
              }}
              placeholder="17:00"
              className="w-full h-10 px-3 rounded-xl border font-mono text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            />
          </div>
        </div>

        {/* Optional Recipient Selector when crew phones exist */}
        {crewContacts.length > 0 && (
          <div>
            <label
              className="text-[11px] font-bold block mb-1"
              style={{ color: "var(--text-muted)" }}
            >
              {lbl("المستلم في واتساب (اختياري)", "WhatsApp Recipient (Optional)")}
            </label>
            <select
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border text-xs font-semibold outline-none"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <option value="">
                {lbl("اختيار المحادثة / المجموعة داخل واتساب", "Choose chat or group inside WhatsApp")}
              </option>
              {crewContacts.map((c) => (
                <option key={c.id} value={c.phone}>
                  {c.name} ({c.phone})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Formatted Message Box */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold" style={{ color: "var(--text-muted)" }}>
              {lbl("نص الرسالة الجاهزة للإرسال", "Formatted Schedule Text")}
            </span>
            {isManuallyEdited && (
              <button
                type="button"
                onClick={() => {
                  setIsManuallyEdited(false);
                  setCustomMessage(generatedMessage);
                }}
                className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{lbl("إعادة الضبط", "Reset")}</span>
              </button>
            )}
          </div>
          <textarea
            rows={9}
            dir="ltr"
            value={finalMessage}
            onChange={(e) => {
              setIsManuallyEdited(true);
              setCustomMessage(e.target.value);
            }}
            className="w-full p-3 rounded-xl border font-mono text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          />
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[44px] px-4 py-2 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            style={{
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            {copied ? (
              <Check className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <Copy className="w-4 h-4 text-sky-500 shrink-0" />
            )}
            <span>{copied ? lbl("تم النسخ", "Copied") : lbl("نسخ النص", "Copy Text")}</span>
          </button>

          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2"
          >
            <Share2 className="w-4 h-4 shrink-0" />
            <span>{lbl("إرسال عبر واتساب", "Send WhatsApp")}</span>
          </a>
        </div>
      </div>
    </div>
  );
}

export default ScheduleWhatsAppModal;
