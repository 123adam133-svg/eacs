/* ═══════════════════════════════════════════════════════════
 * DATE FORMAT PRESETS — تنسيقات التاريخ المتعددة للنماذج والتصاريح
 * ═══════════════════════════════════════════════════════════ */

export const DATE_FORMAT_OPTIONS = [
  { id: "", label_ar: "افتراضي النظام", label_en: "System Default", example: "2026-11-04" },
  { id: "YYYY-MM-DD", label_ar: "YYYY-MM-DD (أيزو)", label_en: "YYYY-MM-DD", example: "2026-11-04" },
  { id: "DD/MM/YYYY", label_ar: "DD/MM/YYYY (يوم/شهر/سنة)", label_en: "DD/MM/YYYY", example: "04/11/2026" },
  { id: "DD-MM-YYYY", label_ar: "DD-MM-YYYY", label_en: "DD-MM-YYYY", example: "04-11-2026" },
  { id: "MM/DD/YYYY", label_ar: "MM/DD/YYYY (شهر/يوم/سنة)", label_en: "MM/DD/YYYY", example: "11/04/2026" },
  { id: "DD/MM/YY", label_ar: "DD/MM/YY (مختصر)", label_en: "DD/MM/YY", example: "04/11/26" },
  { id: "DDMMYY", label_ar: "DDMMYY (طيران DOF)", label_en: "DDMMYY (ICAO DOF)", example: "041126" },
  { id: "DDMMYYYY", label_ar: "DDMMYYYY (متصل)", label_en: "DDMMYYYY", example: "04112026" },
  { id: "DD MMM YYYY", label_ar: "DD MMM YYYY (طيران)", label_en: "DD MMM YYYY", example: "04 NOV 2026" },
  { id: "DD MMM YY", label_ar: "DD MMM YY", label_en: "DD MMM YY", example: "04 NOV 26" },
  { id: "DD-MMM-YYYY", label_ar: "DD-MMM-YYYY (GenDec)", label_en: "DD-MMM-YYYY", example: "04-Nov-2026" },
  { id: "DDMMMYY_HHMMZ", label_ar: "DDMMMYY HHMMZ (DTG)", label_en: "DDMMMYY HHMMZ (DTG)", example: "04NOV26 0830Z" },
  { id: "DD/MM/YYYY HH:mmZ", label_ar: "DD/MM/YYYY HH:mmZ", label_en: "DD/MM/YYYY HH:mmZ", example: "04/11/2026 08:30Z" },
  { id: "DDHHMMZ", label_ar: "DDHHMMZ (مختصر UTC)", label_en: "DDHHMMZ", example: "040830Z" },
];

const MONTHS_UPPER = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const MONTHS_TITLE = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parseFlexibleDateParts(raw) {
  if (raw === undefined || raw === null) return null;
  const s = String(raw).trim();
  if (!s) return null;

  // 1. ISO YYYY-MM-DD[THH:mm[:ss]]
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{2}))?/);
  if (m) {
    return {
      yyyy: m[1],
      yy: m[1].slice(-2),
      mm: m[2].padStart(2, "0"),
      dd: m[3].padStart(2, "0"),
      hh: (m[4] || "00").padStart(2, "0"),
      min: (m[5] || "00").padStart(2, "0"),
      hasTime: Boolean(m[4] && m[5]),
    };
  }

  // 2. DD/MM/YYYY or DD-MM-YYYY [HH:mm]
  m = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})(?:\s+(\d{1,2}):(\d{2})Z?)?/i);
  if (m) {
    const yyyy = m[3].length === 2 ? `20${m[3]}` : m[3];
    return {
      yyyy,
      yy: yyyy.slice(-2),
      mm: m[2].padStart(2, "0"),
      dd: m[1].padStart(2, "0"),
      hh: (m[4] || "00").padStart(2, "0"),
      min: (m[5] || "00").padStart(2, "0"),
      hasTime: Boolean(m[4] && m[5]),
    };
  }

  // 3. Aviation DTG: 04NOV26 0830Z or 04 NOV 2026 or 04-Nov-2026
  m = s.match(/^(\d{1,2})[\s-]?([A-Za-z]{3})[\s-]?(\d{2,4})(?:\s+(\d{2}):?(\d{2})Z?)?/i);
  if (m) {
    const monIdx = MONTHS_UPPER.indexOf(m[2].toUpperCase());
    if (monIdx >= 0) {
      const yyyy = m[3].length === 2 ? `20${m[3]}` : m[3];
      return {
        yyyy,
        yy: yyyy.slice(-2),
        mm: String(monIdx + 1).padStart(2, "0"),
        dd: m[1].padStart(2, "0"),
        hh: (m[4] || "00").padStart(2, "0"),
        min: (m[5] || "00").padStart(2, "0"),
        hasTime: Boolean(m[4] && m[5]),
      };
    }
  }

  // 4. Native Date parse fallback (avoid plain numbers)
  if (/[/-]|T/.test(s)) {
    const dt = new Date(s);
    if (!isNaN(dt.getTime())) {
      const yyyy = String(dt.getUTCFullYear());
      return {
        yyyy,
        yy: yyyy.slice(-2),
        mm: String(dt.getUTCMonth() + 1).padStart(2, "0"),
        dd: String(dt.getUTCDate()).padStart(2, "0"),
        hh: String(dt.getUTCHours()).padStart(2, "0"),
        min: String(dt.getUTCMinutes()).padStart(2, "0"),
        hasTime: s.includes(":"),
      };
    }
  }
  return null;
}

export function formatDateWithPreset(rawValue, dateFormat) {
  if (rawValue === undefined || rawValue === null) return "";
  const str = String(rawValue);
  if (!dateFormat || dateFormat === "auto") return str;

  // Handle multi-date joined strings (e.g. "2026-11-04 / 2026-11-05")
  if (str.includes(" / ") && !/^\d{2}\/\d{2}\/\d{2,4}$/.test(str.trim())) {
    return str
      .split(" / ")
      .map((part) => formatDateWithPreset(part.trim(), dateFormat))
      .join(" / ");
  }

  const p = parseFlexibleDateParts(str);
  if (!p) return str;

  const monIdx = Math.max(0, Math.min(11, Number(p.mm) - 1));
  const mmmUpper = MONTHS_UPPER[monIdx] || p.mm;
  const mmmTitle = MONTHS_TITLE[monIdx] || p.mm;
  const timePartZ = p.hasTime ? ` ${p.hh}${p.min}Z` : "";
  const timeColonZ = p.hasTime ? ` ${p.hh}:${p.min}Z` : "";

  switch (dateFormat) {
    case "YYYY-MM-DD":
      return `${p.yyyy}-${p.mm}-${p.dd}`;
    case "DD/MM/YYYY":
      return `${p.dd}/${p.mm}/${p.yyyy}`;
    case "DD-MM-YYYY":
      return `${p.dd}-${p.mm}-${p.yyyy}`;
    case "MM/DD/YYYY":
      return `${p.mm}/${p.dd}/${p.yyyy}`;
    case "DD/MM/YY":
      return `${p.dd}/${p.mm}/${p.yy}`;
    case "DDMMYY":
      return `${p.dd}${p.mm}${p.yy}`;
    case "DDMMYYYY":
      return `${p.dd}${p.mm}${p.yyyy}`;
    case "DD MMM YYYY":
      return `${p.dd} ${mmmUpper} ${p.yyyy}`;
    case "DD MMM YY":
      return `${p.dd} ${mmmUpper} ${p.yy}`;
    case "DD-MMM-YYYY":
      return `${p.dd}-${mmmTitle}-${p.yyyy}`;
    case "DDMMMYY_HHMMZ":
      return `${p.dd}${mmmUpper}${p.yy}${timePartZ}`;
    case "DD/MM/YYYY HH:mmZ":
      return `${p.dd}/${p.mm}/${p.yyyy}${timeColonZ}`;
    case "DDHHMMZ":
      return p.hasTime ? `${p.dd}${p.hh}${p.min}Z` : `${p.dd}0000Z`;
    default:
      return str;
  }
}
