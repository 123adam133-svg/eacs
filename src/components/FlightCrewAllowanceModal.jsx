/* ═══════════════════════════════════════════════════════════
 * FLIGHT CREW ALLOWANCE / PER DIEM RECEIPT MODAL
 * Official Document: إيصال علاوة سفر ومبيت طاقم جوي
 * Exact replica of Executive Authority for Special Flights (EACS)
 * Connected to flight itinerary, aircraft specs, crew assignments,
 * and Settings per-diem rates per position.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Printer,
  Download,
  X,
  Plus,
  Trash2,
  Coins,
  Plane,
  Edit3,
  Loader2,
} from "lucide-react";
import { useBiText, useLangMode } from "../contexts";
import { getCountryFromAirport } from "../config/airportCountries";
import { findAirportDetails } from "../utils/airportDatabase";
import {
  getCrewAllowanceRateForPosition,
  getPositionOptions,
} from "../config/constants";
import { toDisplayImageUrl } from "../api";
import { showToast, printHTMLContent } from "../utils/dialog";

function formatAirportWithCountry(code) {
  if (!code) return "—";
  const rawCode = String(code).trim().toUpperCase();
  const details = findAirportDetails(rawCode);
  const city =
    details && !details.isUnknown && details.city && details.city !== "Unknown"
      ? String(details.city).trim().toUpperCase()
      : "";
  const mappedCountry =
    (details && !details.isUnknown && details.country && details.country !== "International"
      ? details.country
      : "") || getCountryFromAirport(rawCode);
  const country =
    mappedCountry && String(mappedCountry).toUpperCase() !== rawCode
      ? String(mappedCountry).trim().toUpperCase()
      : "";

  if (city && country) return `${city} / ${country}`;
  if (country) return `${rawCode} / ${country}`;
  return rawCode;
}

function formatDateParts(dateVal) {
  if (!dateVal) return { yyyy: "", mm: "", dd: "", full: "—" };
  const str = String(dateVal).slice(0, 10);
  const parts = str.split("-");
  if (parts.length === 3) {
    return {
      yyyy: parts[0],
      mm: parts[1],
      dd: parts[2],
      full: `${parts[0]}  ${parts[1]}  ${parts[2]}`,
    };
  }
  return { yyyy: "", mm: "", dd: "", full: str };
}

function resolveRankLabel(posKey, settings) {
  if (!posKey) return "طيّار\nCPT";
  const s = String(posKey).toLowerCase().trim();
  if (s.includes("captain") || s === "cpt" || s.includes("طيار") || s.includes("كابتن")) {
    return "طيّار\nCPT";
  }
  if (s.includes("firstofficer") || s === "fo" || s.includes("مساعد") || s.includes("ضابط")) {
    return "م.طيّار\nFO";
  }
  if (s.includes("engineer") || s === "eng" || s.includes("مهندس")) {
    return "مهندس\nENG";
  }
  if (s.includes("fa") || s.includes("cabin") || s === "as" || s === "a/s" || s.includes("مضيف")) {
    return "مضيف\nA/S";
  }
  if (s.includes("sec") || s.includes("security") || s === "cc" || s.includes("امن") || s.includes("أمن")) {
    return "أمن\nCC/Security";
  }
  if (s.includes("tri")) return "مدرب\nTRI";
  if (s.includes("obs") || s.includes("مراقب")) return "مراقب\nOBS";
  if (s.includes("ltc") || s.includes("loadmaster")) return "حمولة\nLTC";
  if (s.includes("dispatch") || s === "fd") return "مرسل\nFD";

  const positions = getPositionOptions(settings);
  const custom = positions.find(
    (p) =>
      String(p.key || "").toLowerCase() === s ||
      String(p.short || "").toLowerCase() === s
  );
  if (custom) {
    return `${custom.ar || custom.short}\n${custom.short || custom.key}`;
  }
  return String(posKey).toUpperCase();
}

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function FlightCrewAllowanceModal({
  flight: initialFlight,
  flights = [],
  fleet = [],
  crew = [],
  settings = {},
  user = null,
  onClose,
}) {
  const lbl = useBiText();
  const printAreaRef = useRef(null);

  const [selectedFlightId, setSelectedFlightId] = useState(
    initialFlight?.id ? String(initialFlight.id) : ""
  );

  const activeFlight = useMemo(() => {
    if (selectedFlightId) {
      const found = (flights || []).find((f) => String(f.id) === String(selectedFlightId));
      if (found) return found;
    }
    return initialFlight || null;
  }, [selectedFlightId, flights, initialFlight]);

  const [currency, setCurrency] = useState(
    () => settings?.crewAllowanceCurrency || "$"
  );
  const [defaultNights, setDefaultNights] = useState(
    () => Number(settings?.crewDefaultNightStops) || 1
  );
  const [isEditing, setIsEditing] = useState(false);
  const [editingDateRowId, setEditingDateRowId] = useState(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Form State
  const [acftReg, setAcftReg] = useState("");
  const [acftType, setAcftType] = useState("");
  const [itineraryRows, setItineraryRows] = useState([]);
  const [crewRows, setCrewRows] = useState([]);

  const positionOptions = useMemo(() => getPositionOptions(settings), [settings]);

  // Initialize or re-sync when activeFlight changes
  useEffect(() => {
    const initialNights = Number(settings?.crewDefaultNightStops) || 1;
    setDefaultNights(initialNights);
    if (settings?.crewAllowanceCurrency) {
      setCurrency(settings.crewAllowanceCurrency);
    }

    if (!activeFlight) {
      setAcftReg("");
      setAcftType("");
      setItineraryRows([]);
      setCrewRows([]);
      return;
    }

    // 1. Aircraft info
    const reg = String(
      activeFlight.acft || activeFlight.aircraft || "5A-ONI"
    )
      .trim()
      .toUpperCase();
    setAcftReg(reg);

    const fleetRec = (fleet || []).find(
      (a) =>
        String(a.reg || a.registration || "")
          .trim()
          .toUpperCase() === reg
    );
    const type =
      fleetRec?.type ||
      activeFlight.aircraftType ||
      settings?.aircraftType ||
      "A 319";
    setAcftType(type);

    // 2. Itinerary rows (Primary leg + additional sectors)
    const defaultCall =
      activeFlight.flightNo ||
      activeFlight.callSign ||
      activeFlight.flightNumber ||
      reg.replace(/[^A-Z0-9]/g, "") ||
      "5AONI";
    const initialDep = formatAirportWithCountry(activeFlight.dep || "HLLM");
    const initialArr = formatAirportWithCountry(activeFlight.arr || "HECA");
    const initialDate = activeFlight.std
      ? String(activeFlight.std).slice(0, 10)
      : activeFlight.date || new Date().toISOString().slice(0, 10);

    const sectors = [
      {
        id: "sec-0",
        date: initialDate,
        callSign: defaultCall,
        dep: initialDep,
        arr: initialArr,
        remarks: activeFlight.remarks || activeFlight.notes || "-",
      },
    ];

    if (Array.isArray(activeFlight.legs) && activeFlight.legs.length > 0) {
      activeFlight.legs.forEach((leg, i) => {
        sectors.push({
          id: `sec-${i + 1}`,
          date:
            leg.date ||
            (leg.std ? String(leg.std).slice(0, 10) : initialDate),
          callSign:
            leg.flightNo || leg.callSign || leg.flightNumber || defaultCall,
          dep: formatAirportWithCountry(leg.dep || initialArr),
          arr: formatAirportWithCountry(leg.arr || initialDep),
          remarks: leg.remarks || leg.notes || "-",
        });
      });
    }
    setItineraryRows(sectors);

    // 3. Assigned Flight Crew (from primary flight & sectors, deduplicated)
    const allSlots = [
      ...(Array.isArray(activeFlight.crewSlots) ? activeFlight.crewSlots : []),
      ...(Array.isArray(activeFlight.legs)
        ? activeFlight.legs.flatMap((l) =>
            Array.isArray(l?.crewSlots) ? l.crewSlots : []
          )
        : []),
    ];

    const seenCrewIds = new Set();
    const populated = [];

    allSlots.forEach((s, idx) => {
      if (!s?.crewId) return;
      const cid = String(s.crewId).trim();
      if (seenCrewIds.has(cid)) return;
      seenCrewIds.add(cid);

      const member = (crew || []).find((c) => String(c.id) === cid);
      const posKey = s.position || member?.role || member?.position || "captain";
      const rate = getCrewAllowanceRateForPosition(posKey, settings);
      const memberName =
        member?.fullName || member?.name || s.crewName || cid;
      const memberIdNo =
        member?.passportNo ||
        member?.empNo ||
        member?.licenseNo ||
        member?.eNumber ||
        member?.crewId ||
        member?.idNo ||
        "—";

      populated.push({
        id: `cr-${idx}-${cid}`,
        posKey,
        rank: resolveRankLabel(posKey, settings),
        name: String(memberName).toUpperCase(),
        idNo: String(memberIdNo).toUpperCase(),
        perDiem: rate,
        nightStop: initialNights,
      });
    });

    setCrewRows(populated);
  }, [activeFlight, fleet, crew, settings]);

  // Grand Total calculation
  const totalAllowanceAmount = useMemo(() => {
    return crewRows.reduce((acc, row) => {
      const p = Number(row.perDiem) || 0;
      const n = Number(row.nightStop) || 0;
      return acc + p * n;
    }, 0);
  }, [crewRows]);

  // Handlers
  const addCrewRow = () => {
    setCrewRows((prev) => [
      ...prev,
      {
        id: `cr-new-${Date.now()}`,
        posKey: "security",
        rank: "أمن\nCC/Security",
        name: "",
        idNo: "",
        perDiem: getCrewAllowanceRateForPosition("security", settings),
        nightStop: defaultNights,
      },
    ]);
  };

  const removeCrewRow = (id) => {
    setCrewRows((prev) => prev.filter((r) => r.id !== id));
  };

  const updateCrewRow = (id, field, value) => {
    setCrewRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        if (field === "posKey") {
          const newRate = getCrewAllowanceRateForPosition(value, settings);
          return {
            ...r,
            posKey: value,
            rank: resolveRankLabel(value, settings),
            perDiem: newRate,
          };
        }
        if (field === "crewMemberId") {
          const member = (crew || []).find((c) => String(c.id) === String(value));
          if (!member) return r;
          const posKey = member.role || member.position || r.posKey;
          return {
            ...r,
            posKey,
            rank: resolveRankLabel(posKey, settings),
            name: String(member.fullName || member.name || "").toUpperCase(),
            idNo: String(
              member.passportNo ||
                member.empNo ||
                member.licenseNo ||
                member.eNumber ||
                ""
            ).toUpperCase(),
            perDiem: getCrewAllowanceRateForPosition(posKey, settings),
          };
        }
        return {
          ...r,
          [field]:
            field === "perDiem" || field === "nightStop"
              ? Number(value) || 0
              : value,
        };
      })
    );
  };

  const setAllNightStops = (nights) => {
    const n = Math.max(0, Number(nights) || 0);
    setDefaultNights(n);
    setCrewRows((prev) => prev.map((r) => ({ ...r, nightStop: n })));
    showToast(
      lbl(`تم توحيد عدد الليالي: ${n}`, `Night stops set to ${n} for all crew`),
      "info"
    );
  };

  const addItineraryRow = () => {
    setItineraryRows((prev) => [
      ...prev,
      {
        id: `it-new-${Date.now()}`,
        date:
          prev[prev.length - 1]?.date ||
          new Date().toISOString().slice(0, 10),
        callSign: acftReg.replace(/[^A-Z0-9]/g, "") || "5AONI",
        dep: "",
        arr: "",
        remarks: "-",
      },
    ]);
  };

  const removeItineraryRow = (id) => {
    setItineraryRows((prev) => prev.filter((r) => r.id !== id));
  };

  const updateItineraryRow = (id, field, value) => {
    setItineraryRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: value } : r))
    );
  };

  const logoUrl = toDisplayImageUrl(settings?.logo) || "/api/app-logo.png";
  const companyNameEn =
    settings?.companyName || "Executive Authority for Special Flights";
  const companyNameAr =
    settings?.companyNameAr || "الجهاز التنفيذي للطيران الخاص";

  const emptyRowsToRender = 2;

  // Convert local/same-origin logo to inline data URI for reliable canvas export
  const resolveInlineLogoUrl = async (url) => {
    if (!url || url.startsWith("data:")) return url || "";
    try {
      const res = await fetch(url, { mode: "cors" });
      if (!res.ok) return url;
      const blob = await res.blob();
      return await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : url);
        reader.onerror = () => resolve(url);
        reader.readAsDataURL(blob);
      });
    } catch {
      return url;
    }
  };

  // Build crisp standalone A4 printable HTML document matching official EACS PDF
  const buildPrintableDocument = (resolvedLogo = logoUrl) => {
    const itineraryHtml = itineraryRows
      .map((row) => {
        const dt = formatDateParts(row.date);
        const dateFormatted =
          dt.yyyy && dt.mm && dt.dd
            ? `<div style="direction:ltr;text-align:center;font-weight:700;white-space:nowrap;">${dt.yyyy}&nbsp;&nbsp;&nbsp;${dt.mm}&nbsp;&nbsp;&nbsp;${dt.dd}</div>`
            : `<div style="text-align:center;font-weight:700;">${escapeHtml(row.date)}</div>`;
        return `
          <tr>
            <td style="text-align:center;vertical-align:middle;font-weight:700;">${dateFormatted}</td>
            <td style="text-align:center;vertical-align:middle;font-weight:700;text-transform:uppercase;">${escapeHtml(row.callSign)}</td>
            <td style="text-align:center;vertical-align:middle;font-weight:700;text-transform:uppercase;">${escapeHtml(row.dep)}</td>
            <td style="text-align:center;vertical-align:middle;font-weight:700;text-transform:uppercase;">${escapeHtml(row.arr)}</td>
            <td style="text-align:center;vertical-align:middle;">${escapeHtml(row.remarks || "-")}</td>
          </tr>
        `;
      })
      .join("");

    const crewHtml = crewRows
      .map((row) => {
        const rowTotal = (Number(row.perDiem) || 0) * (Number(row.nightStop) || 0);
        return `
          <tr>
            <td style="text-align:center;vertical-align:middle;font-weight:600;white-space:pre-line;line-height:1.25;">${escapeHtml(row.rank)}</td>
            <td style="text-align:center;vertical-align:middle;font-weight:700;text-transform:uppercase;">${escapeHtml(row.name || "—")}</td>
            <td style="text-align:center;vertical-align:middle;font-weight:700;">${escapeHtml(row.idNo || "—")}</td>
            <td style="text-align:center;vertical-align:middle;font-weight:700;">${escapeHtml(currency)}${Number(row.perDiem) || 0}</td>
            <td style="text-align:center;vertical-align:middle;font-weight:700;">${String(Number(row.nightStop) || 0).padStart(2, "0")}</td>
            <td style="text-align:center;vertical-align:middle;font-weight:700;">${escapeHtml(currency)}${rowTotal}</td>
            <td style="text-align:center;vertical-align:middle;"></td>
          </tr>
        `;
      })
      .join("");

    const emptyHtml = Array.from({ length: emptyRowsToRender })
      .map(
        () => `
        <tr>
          <td style="text-align:center;vertical-align:middle;letter-spacing:1px;">////</td>
          <td style="text-align:center;vertical-align:middle;letter-spacing:1px;">////</td>
          <td style="text-align:center;vertical-align:middle;letter-spacing:1px;">////</td>
          <td style="text-align:center;vertical-align:middle;letter-spacing:1px;">////</td>
          <td style="text-align:center;vertical-align:middle;letter-spacing:1px;">////</td>
          <td style="text-align:center;vertical-align:middle;letter-spacing:1px;">////</td>
          <td style="text-align:center;vertical-align:middle;letter-spacing:1px;">////</td>
        </tr>
      `
      )
      .join("");

    return `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8" />
  <title>Flight Crew Allowance Receipt - ${escapeHtml(acftReg)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: Arial, 'Helvetica Neue', 'Noto Sans Arabic', Tahoma, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 100%;
      max-width: 190mm;
      margin: 0 auto;
      padding: 14px 10px;
      background: #ffffff;
      color: #000000;
    }
    .hdr {
      display: table;
      width: 100%;
      border: 1.5px solid #000000;
      border-collapse: collapse;
    }
    .hdr-cell {
      display: table-cell;
      vertical-align: middle;
      text-align: center;
      padding: 10px 8px;
      border-left: 1px solid #000000;
    }
    .hdr-cell:last-child { border-left: 0; }
    h1 {
      font-size: 16px;
      font-weight: 800;
      margin: 18px 0 2px;
      text-align: center;
      color: #000000;
    }
    h2 {
      font-size: 14px;
      font-weight: 700;
      margin: 0 0 18px;
      text-align: center;
      color: #000000;
    }
    .sec-title {
      font-size: 12.5px;
      font-weight: 700;
      margin: 10px 0 4px;
      text-align: right;
      color: #000000;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      border: 1.5px solid #000000;
      text-align: center;
      font-size: 11.5px;
      background: #ffffff;
      color: #000000;
    }
    th, td {
      border: 1px solid #000000;
      padding: 6px 5px;
      text-align: center;
      vertical-align: middle;
      color: #000000;
      background: #ffffff;
    }
    thead th {
      font-weight: 700;
      background: #ffffff;
    }
    .sub {
      font-size: 11px;
      font-weight: 600;
      display: block;
      margin-top: 1px;
    }
    .total-row td {
      border-top: 1.5px solid #000000;
      font-weight: 700;
      font-size: 12.5px;
      padding: 7px 6px;
      text-align: center;
      vertical-align: middle;
      background: #ffffff;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="hdr">
      <div class="hdr-cell" style="width:36%;">
        <div style="font-weight:700;font-size:13.5px;">${escapeHtml(companyNameAr)}</div>
        <div style="font-size:12px;font-weight:600;margin-top:3px;line-height:1.25;">${escapeHtml(companyNameEn)}</div>
      </div>
      <div class="hdr-cell" style="width:28%;">
        ${resolvedLogo ? `<img src="${escapeHtml(resolvedLogo)}" style="height:52px;width:auto;object-fit:contain;margin:0 auto 2px;display:block;" />` : ""}
        <div style="font-weight:800;font-size:13px;letter-spacing:1.5px;">EACS</div>
      </div>
      <div class="hdr-cell" style="width:36%;">
        <div style="font-weight:700;font-size:13.5px;">إدارة العمليّات الجويّة</div>
        <div style="font-size:12px;font-weight:600;margin-top:3px;">Flight Operations Department</div>
      </div>
    </div>

    <h1>إيصال علاوة سفر ومبيت طاقم جوّي</h1>
    <h2>Flight Crew Allowance/per diem Receipt</h2>

    <div class="sec-title">1 معلومات الطائرة (A/C Info):</div>
    <table style="margin-bottom:4px;">
      <tbody>
        <tr>
          <td style="width:17%;font-weight:600;">الطراز (Type)</td>
          <td style="width:28%;font-weight:800;font-size:12.5px;">${escapeHtml(acftType)}</td>
          <td style="width:29%;font-weight:600;">علامة التّسجيل (Registration)</td>
          <td style="width:26%;font-weight:800;font-size:12.5px;">${escapeHtml(acftReg)}</td>
        </tr>
      </tbody>
    </table>

    <div class="sec-title" style="margin-top:4px;">2 خط سير الرحلة (Flight Itinerary):</div>
    <table style="margin-bottom:4px;">
      <thead>
        <tr>
          <th style="width:130px;">التّاريخ<span class="sub">(Date)</span></th>
          <th style="width:95px;">رقم الرحلة<span class="sub">(Call Sign)</span></th>
          <th>مطار الإقلاع<span class="sub">(Departure A/D)</span></th>
          <th>مطار الوصول<span class="sub">(Destination A/D)</span></th>
          <th style="width:85px;">ملاحظات<span class="sub">(Remarks)</span></th>
        </tr>
      </thead>
      <tbody>${itineraryHtml}</tbody>
    </table>

    <div class="sec-title" style="margin-top:4px;">3. الطاقم المكلف بالرحلة (Assigned Flight Crew):</div>
    <table>
      <thead>
        <tr>
          <th style="width:92px;">الوظيفة<span class="sub">Rank</span></th>
          <th>الإسم<span class="sub">Name</span></th>
          <th style="width:92px;">رقم التّعريف<span class="sub">ID No</span></th>
          <th style="width:76px;">قيمة العلاوة<span class="sub">Per diem</span></th>
          <th style="width:74px;">عدد اللّيالي<span class="sub">Night Stop</span></th>
          <th style="width:92px;">إجمالي العلاوة<span class="sub">Total Allowance</span></th>
          <th style="width:78px;">التّوقيع<span class="sub">Sig</span></th>
        </tr>
      </thead>
      <tbody>
        ${crewHtml}
        ${emptyHtml}
        <tr class="total-row">
          <td colspan="5" style="text-align:center;vertical-align:middle;">إجمالي قيمة علاوة السفر و المبيت للرحلة Total Allowance &gt;&gt;&gt;&gt;&gt;&gt;&gt;&gt;&gt;&gt;&gt;</td>
          <td style="font-size:13.5px;font-weight:800;text-align:center;vertical-align:middle;">${escapeHtml(currency)}${totalAllowanceAmount}</td>
          <td style="font-weight:700;text-align:center;vertical-align:middle;">&lt;&lt;&lt;&lt;&lt;&lt;</td>
        </tr>
      </tbody>
    </table>
  </div>
</body>
</html>`;
  };

  // Printing via clean hidden A4 iframe
  const handlePrint = async () => {
    const inlineLogo = await resolveInlineLogoUrl(logoUrl);
    const html = buildPrintableDocument(inlineLogo);
    printHTMLContent(html, `Allowance_Receipt_${acftReg}`);
  };

  // Direct A4 PDF Download via isolated pure-HTML iframe (avoids Tailwind oklch issues)
  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    let iframe = null;
    try {
      const wasEditing = isEditing;
      if (wasEditing) setIsEditing(false);

      const [jspdfModule, html2canvasModule, inlineLogo] = await Promise.all([
        import("jspdf"),
        import("html2canvas"),
        resolveInlineLogoUrl(logoUrl),
      ]);
      const jsPDF = jspdfModule.jsPDF || jspdfModule.default;
      const html2canvas = html2canvasModule.default || html2canvasModule;

      const fullHtml = buildPrintableDocument(inlineLogo);

      iframe = document.createElement("iframe");
      iframe.style.cssText =
        "position:fixed;left:-12000px;top:0;width:794px;height:1123px;border:0;opacity:1;visibility:visible;background:#ffffff;pointer-events:none;";
      document.body.appendChild(iframe);

      iframe.contentDocument.open();
      iframe.contentDocument.write(fullHtml);
      iframe.contentDocument.close();

      await new Promise((resolve) => {
        const doc = iframe.contentDocument;
        const finish = async () => {
          try {
            if (doc?.fonts?.ready) await doc.fonts.ready;
          } catch {}
          const imgs = Array.from(doc?.images || []);
          await Promise.all(
            imgs.map(
              (img) =>
                img.complete ||
                new Promise((r) => {
                  img.onload = r;
                  img.onerror = r;
                  setTimeout(r, 1200);
                })
            )
          );
          setTimeout(resolve, 180);
        };
        if (doc?.readyState === "complete") {
          finish();
        } else {
          iframe.onload = finish;
          setTimeout(finish, 900);
        }
      });

      const sheetEl = iframe.contentDocument.querySelector(".sheet") || iframe.contentDocument.body;
      const canvas = await html2canvas(sheetEl, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: "#ffffff",
        logging: false,
        windowWidth: 794,
        scrollX: 0,
        scrollY: 0,
      });

      const imgData = canvas.toDataURL("image/jpeg", 0.96);
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
        compress: true,
      });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 6;
      const imgW = pageW - margin * 2;
      const imgH = (canvas.height * imgW) / canvas.width;

      if (imgH <= pageH - margin * 2) {
        pdf.addImage(imgData, "JPEG", margin, margin, imgW, imgH);
      } else {
        let heightLeft = imgH;
        let position = margin;
        pdf.addImage(imgData, "JPEG", margin, position, imgW, imgH);
        heightLeft -= pageH - margin * 2;
        while (heightLeft > 5) {
          position -= pageH;
          pdf.addPage();
          pdf.addImage(imgData, "JPEG", margin, position, imgW, imgH);
          heightLeft -= pageH;
        }
      }

      const fileName = `Crew_Allowance_Receipt_${acftReg || "Flight"}.pdf`;
      pdf.save(fileName);
      showToast(
        lbl(`✅ تم تحميل الإيصال بصيغة PDF (${fileName})`, `Allowance Receipt PDF downloaded (${fileName})`),
        "success"
      );
    } catch (err) {
      console.error("Crew allowance PDF export error:", err);
      showToast(lbl("❌ تعذر تصدير PDF: ", "PDF Export failed: ") + (err?.message || ""), "error");
    } finally {
      if (iframe && iframe.parentNode) {
        try {
          iframe.parentNode.removeChild(iframe);
        } catch {}
      }
      setDownloadingPdf(false);
    }
  };

  const langMode = useLangMode();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto"
      dir={langMode === "en" ? "ltr" : "rtl"}
    >
      <div className="relative w-full max-w-4xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-300 dark:border-slate-800 flex flex-col max-h-[96vh] overflow-hidden my-auto">
        {/* ═══ Top Control Bar ═══ */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 bg-slate-100 dark:bg-slate-800/90 border-b border-slate-300 dark:border-slate-700">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center shadow-xs">
              <Coins className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 leading-tight">
                {lbl("إيصال علاوة سفر ومبيت طاقم جوّي", "Flight Crew Allowance/per diem Receipt")}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {lbl(companyNameAr, companyNameEn || companyNameAr)} · {acftReg} · {acftType}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {flights.length > 0 && (
              <select
                value={selectedFlightId}
                onChange={(e) => setSelectedFlightId(e.target.value)}
                className="h-8 px-2 text-xs font-bold rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 max-w-[190px]"
                title={lbl("اختيار رحلة من الجدول", "Pick flight from schedule")}
              >
                <option value="">{lbl("-- نموذج افتراضي --", "-- Sample Voucher --")}</option>
                {flights.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.flightNo || f.callSign || f.acft || "Flight"} ({f.dep}→{f.arr})
                  </option>
                ))}
              </select>
            )}

            <div className="flex items-center gap-1 bg-white dark:bg-slate-900 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs">
              <span className="text-[11px] font-bold text-slate-500">{lbl("ليالي:", "Nights:")}</span>
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setAllNightStops(n)}
                  className={`px-1.5 py-0.5 rounded text-[11px] font-bold font-mono transition cursor-pointer ${
                    defaultNights === n
                      ? "bg-amber-500 text-slate-900"
                      : "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 bg-white dark:bg-slate-900 px-1.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold">
              {["$", "USD", "EUR", "LYD"].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCurrency(c)}
                  className={`px-1.5 py-0.5 rounded text-[10px] transition cursor-pointer ${
                    currency === c
                      ? "bg-sky-600 text-white"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setIsEditing(!isEditing)}
              className={`h-8 px-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                isEditing
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{isEditing ? lbl("إنهاء التعديل", "Preview") : lbl("تعديل", "Edit")}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              className="h-8 px-3 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white flex items-center gap-1.5 transition shadow-xs cursor-pointer"
            >
              {downloadingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="h-8 px-3 rounded-lg text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white flex items-center gap-1.5 transition shadow-xs cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lbl("طباعة", "Print")}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ═══ Scrollable Document Container (A4 Form Canvas) ═══ */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-200/60 dark:bg-slate-950 flex justify-center">
          <div
            ref={printAreaRef}
            dir="rtl"
            className="w-full max-w-[780px] bg-white text-black p-6 sm:p-9 shadow-xl border border-slate-300 relative"
            style={{
              fontFamily: "Arial, 'Helvetica Neue', 'Noto Sans Arabic', sans-serif",
            }}
          >
            {/* ═══ 1. Official Header (Exact EACS 3-Column Layout) ═══ */}
            <div className="border-[1.5px] border-black grid grid-cols-12 items-center text-center">
              <div className="col-span-4 p-3 border-e border-black flex flex-col justify-center h-full">
                <div className="font-bold text-[13.5px] leading-tight">
                  {companyNameAr}
                </div>
                <div className="text-[11.5px] font-semibold leading-snug mt-0.5">
                  {companyNameEn}
                </div>
              </div>

              <div className="col-span-4 p-2 border-e border-black flex flex-col items-center justify-center h-full">
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt="EACS Logo"
                    className="h-13 w-auto object-contain max-w-[120px]"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                ) : (
                  <Plane className="w-10 h-10 text-sky-700" />
                )}
                <div className="font-extrabold text-[13px] tracking-widest mt-1">
                  EACS
                </div>
              </div>

              <div className="col-span-4 p-3 flex flex-col justify-center h-full">
                <div className="font-bold text-[13.5px] leading-tight">
                  إدارة العمليّات الجويّة
                </div>
                <div className="text-[11.5px] font-semibold leading-snug mt-0.5">
                  Flight Operations Department
                </div>
              </div>
            </div>

            {/* ═══ Title ═══ */}
            <div className="text-center my-5">
              <h1 className="font-extrabold text-[16.5px] leading-tight text-black">
                إيصال علاوة سفر ومبيت طاقم جوّي
              </h1>
              <h2 className="font-bold text-[14px] tracking-tight text-black mt-0.5">
                Flight Crew Allowance/per diem Receipt
              </h2>
            </div>

            {/* ═══ Section 1: Aircraft Info (Single Horizontal 4-Cell Row matching PDF) ═══ */}
            <div className="mb-2">
              <div className="text-[12.5px] font-bold mb-1 text-black text-start">
                1 معلومات الطائرة (A/C Info):
              </div>
              <table className="w-full border-[1.5px] border-black border-collapse text-center text-xs bg-white">
                <tbody>
                  <tr>
                    <td className="p-2 border-e border-black font-semibold text-center align-middle w-[18%]">
                      الطراز (Type)
                    </td>
                    <td className="p-2 border-e border-black font-extrabold text-[13px] text-center align-middle w-[28%]">
                      {isEditing ? (
                        <input
                          type="text"
                          value={acftType}
                          onChange={(e) => setAcftType(e.target.value)}
                          className="w-full text-center font-bold border-b border-dashed border-sky-600 focus:outline-none"
                        />
                      ) : (
                        acftType
                      )}
                    </td>
                    <td className="p-2 border-e border-black font-semibold text-center align-middle w-[28%]">
                      علامة التّسجيل (Registration)
                    </td>
                    <td className="p-2 font-extrabold text-[13px] text-center align-middle w-[26%]">
                      {isEditing ? (
                        <input
                          type="text"
                          value={acftReg}
                          onChange={(e) => setAcftReg(e.target.value.toUpperCase())}
                          className="w-full text-center font-bold border-b border-dashed border-sky-600 focus:outline-none"
                        />
                      ) : (
                        acftReg
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* ═══ Section 2: Flight Itinerary ═══ */}
            <div className="mb-4">
              <div className="flex items-center justify-between text-[12.5px] font-bold mb-1 text-black">
                <span>2 خط سير الرحلة (Flight Itinerary):</span>
                {isEditing && (
                  <button
                    type="button"
                    onClick={addItineraryRow}
                    className="text-[11px] font-bold text-sky-700 flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{lbl("إضافة قطاع", "Add Sector")}</span>
                  </button>
                )}
              </div>
              <table className="w-full border-[1.5px] border-black border-collapse text-center text-[11.5px] bg-white">
                <thead>
                  <tr className="border-b border-black font-bold bg-white">
                    <th className="p-1.5 border-e border-black text-center align-middle w-[140px]">
                      <div>التّاريخ</div>
                      <div className="text-[10.5px] font-semibold">(Date)</div>
                    </th>
                    <th className="p-1.5 border-e border-black text-center align-middle w-[105px]">
                      <div>رقم الرحلة</div>
                      <div className="text-[10.5px] font-semibold">(Call Sign)</div>
                    </th>
                    <th className="p-1.5 border-e border-black text-center align-middle">
                      <div>مطار الإقلاع</div>
                      <div className="text-[10.5px] font-semibold">(Departure A/D)</div>
                    </th>
                    <th className="p-1.5 border-e border-black text-center align-middle">
                      <div>مطار الوصول</div>
                      <div className="text-[10.5px] font-semibold">(Destination A/D)</div>
                    </th>
                    <th className="p-1.5 text-center align-middle w-[90px]">
                      <div>ملاحظات</div>
                      <div className="text-[10.5px] font-semibold">(Remarks)</div>
                    </th>
                    {isEditing && <th className="p-1 text-center align-middle w-8"></th>}
                  </tr>
                </thead>
                <tbody>
                  {itineraryRows.map((row) => {
                    const dt = formatDateParts(row.date);
                    const isDateActive = isEditing || editingDateRowId === row.id;
                    return (
                      <tr key={row.id} className="border-b border-black font-medium">
                        <td
                          className="p-1.5 border-e border-black font-bold text-center align-middle cursor-pointer hover:bg-sky-50/70 transition-colors"
                          onClick={() => {
                            if (!isEditing) setEditingDateRowId(row.id);
                          }}
                          title={lbl("اضغط لتغيير التاريخ يدوياً", "Click to edit date manually")}
                        >
                          {isDateActive ? (
                            <input
                              type="date"
                              value={row.date}
                              autoFocus={editingDateRowId === row.id}
                              onBlur={() => setEditingDateRowId(null)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === "Escape") {
                                  setEditingDateRowId(null);
                                }
                              }}
                              onChange={(e) => updateItineraryRow(row.id, "date", e.target.value)}
                              className="w-full text-center text-xs font-mono border-b border-dashed border-sky-600 bg-transparent focus:outline-none"
                            />
                          ) : (
                            <div dir="ltr" className="flex items-center justify-center gap-3 w-full">
                              <span>{dt.yyyy || "—"}</span>
                              <span>{dt.mm || ""}</span>
                              <span>{dt.dd || ""}</span>
                            </div>
                          )}
                        </td>

                        <td className="p-1.5 border-e border-black font-bold uppercase text-center align-middle">
                          {isEditing ? (
                            <input
                              type="text"
                              value={row.callSign}
                              onChange={(e) => updateItineraryRow(row.id, "callSign", e.target.value)}
                              className="w-full text-center text-xs font-mono font-bold border-b border-dashed border-sky-600 focus:outline-none"
                            />
                          ) : (
                            row.callSign
                          )}
                        </td>

                        <td className="p-1.5 border-e border-black font-bold uppercase text-center align-middle">
                          {isEditing ? (
                            <input
                              type="text"
                              value={row.dep}
                              onChange={(e) => updateItineraryRow(row.id, "dep", e.target.value)}
                              className="w-full text-center text-xs font-bold border-b border-dashed border-sky-600 focus:outline-none"
                            />
                          ) : (
                            row.dep
                          )}
                        </td>

                        <td className="p-1.5 border-e border-black font-bold uppercase text-center align-middle">
                          {isEditing ? (
                            <input
                              type="text"
                              value={row.arr}
                              onChange={(e) => updateItineraryRow(row.id, "arr", e.target.value)}
                              className="w-full text-center text-xs font-bold border-b border-dashed border-sky-600 focus:outline-none"
                            />
                          ) : (
                            row.arr
                          )}
                        </td>

                        <td className="p-1.5 text-center align-middle">
                          {isEditing ? (
                            <input
                              type="text"
                              value={row.remarks}
                              onChange={(e) => updateItineraryRow(row.id, "remarks", e.target.value)}
                              className="w-full text-center text-xs border-b border-dashed border-sky-600 focus:outline-none"
                            />
                          ) : (
                            row.remarks || "-"
                          )}
                        </td>

                        {isEditing && (
                          <td className="p-1 border-s border-black">
                            <button
                              type="button"
                              onClick={() => removeItineraryRow(row.id)}
                              className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                              title={lbl("حذف القطاع", "Delete Sector")}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* ═══ Section 3: Assigned Flight Crew ═══ */}
            <div className="mb-4">
              <div className="flex items-center justify-between text-[12.5px] font-bold mb-1 text-black">
                <span>3. الطاقم المكلف بالرحلة (Assigned Flight Crew):</span>
                {isEditing && (
                  <button
                    type="button"
                    onClick={addCrewRow}
                    className="text-[11px] font-bold text-sky-700 flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{lbl("إضافة عضو طاقم", "Add Crew")}</span>
                  </button>
                )}
              </div>
              <table className="w-full border-[1.5px] border-black border-collapse text-center text-[11.5px] bg-white">
                <thead>
                  <tr className="border-b border-black font-bold bg-white">
                    <th className="p-1.5 border-e border-black text-center align-middle w-[100px]">
                      <div>الوظيفة</div>
                      <div className="text-[10.5px] font-semibold">Rank</div>
                    </th>
                    <th className="p-1.5 border-e border-black text-center align-middle">
                      <div>الإسم</div>
                      <div className="text-[10.5px] font-semibold">Name</div>
                    </th>
                    <th className="p-1.5 border-e border-black text-center align-middle w-[100px]">
                      <div>رقم التّعريف</div>
                      <div className="text-[10.5px] font-semibold">ID No</div>
                    </th>
                    <th className="p-1.5 border-e border-black text-center align-middle w-[84px]">
                      <div>قيمة العلاوة</div>
                      <div className="text-[10.5px] font-semibold">Per diem</div>
                    </th>
                    <th className="p-1.5 border-e border-black text-center align-middle w-[80px]">
                      <div>عدد اللّيالي</div>
                      <div className="text-[10.5px] font-semibold">Night Stop</div>
                    </th>
                    <th className="p-1.5 border-e border-black text-center align-middle w-[100px]">
                      <div>إجمالي العلاوة</div>
                      <div className="text-[10.5px] font-semibold">Total Allowance</div>
                    </th>
                    <th className="p-1.5 text-center align-middle w-[88px]">
                      <div>التّوقيع</div>
                      <div className="text-[10.5px] font-semibold">Sig</div>
                    </th>
                    {isEditing && <th className="p-1 text-center align-middle w-8"></th>}
                  </tr>
                </thead>
                <tbody>
                  {crewRows.map((row) => {
                    const rowTotal =
                      (Number(row.perDiem) || 0) * (Number(row.nightStop) || 0);
                    return (
                      <tr key={row.id} className="border-b border-black font-semibold">
                        <td className="p-1.5 border-e border-black whitespace-pre-line leading-tight text-center align-middle">
                          {isEditing ? (
                            <select
                              value={row.posKey || ""}
                              onChange={(e) => updateCrewRow(row.id, "posKey", e.target.value)}
                              className="w-full text-center text-[11px] font-bold border-b border-dashed border-sky-600 bg-transparent focus:outline-none"
                            >
                              {positionOptions.map((pos) => (
                                <option key={pos.key} value={pos.key}>
                                  {lbl(pos.ar, pos.en || pos.short)} ({pos.short})
                                </option>
                              ))}
                            </select>
                          ) : (
                            row.rank
                          )}
                        </td>

                        <td className="p-1.5 border-e border-black font-bold uppercase tracking-tight text-center align-middle">
                          {isEditing ? (
                            <div className="space-y-1">
                              {crew.length > 0 && (
                                <select
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      updateCrewRow(row.id, "crewMemberId", e.target.value);
                                    }
                                  }}
                                  className="w-full text-[10px] border border-slate-300 rounded px-1 py-0.5 bg-slate-50"
                                >
                                  <option value="">{lbl("-- اختيار من الطاقم --", "-- Pick Crew --")}</option>
                                  {crew.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.fullName} ({c.role || c.position || "Crew"})
                                    </option>
                                  ))}
                                </select>
                              )}
                              <input
                                type="text"
                                value={row.name}
                                onChange={(e) => updateCrewRow(row.id, "name", e.target.value)}
                                placeholder={lbl("الاسم...", "Full Name")}
                                className="w-full text-center text-xs font-bold uppercase border-b border-dashed border-sky-600 focus:outline-none"
                              />
                            </div>
                          ) : (
                            row.name || "—"
                          )}
                        </td>

                        <td className="p-1.5 border-e border-black font-bold text-center align-middle">
                          {isEditing ? (
                            <input
                              type="text"
                              value={row.idNo}
                              onChange={(e) => updateCrewRow(row.id, "idNo", e.target.value)}
                              className="w-full text-center text-xs font-mono font-bold border-b border-dashed border-sky-600 focus:outline-none"
                            />
                          ) : (
                            row.idNo || "—"
                          )}
                        </td>

                        <td className="p-1.5 border-e border-black font-bold text-center align-middle">
                          {isEditing ? (
                            <div className="flex items-center justify-center gap-0.5">
                              <span>{currency}</span>
                              <input
                                type="number"
                                min="0"
                                step="10"
                                value={row.perDiem}
                                onChange={(e) => updateCrewRow(row.id, "perDiem", e.target.value)}
                                className="w-14 text-center text-xs font-mono font-bold border-b border-dashed border-sky-600 focus:outline-none"
                              />
                            </div>
                          ) : (
                            `${currency}${row.perDiem}`
                          )}
                        </td>

                        <td className="p-1.5 border-e border-black font-bold text-center align-middle">
                          {isEditing ? (
                            <input
                              type="number"
                              min="0"
                              max="30"
                              value={row.nightStop}
                              onChange={(e) => updateCrewRow(row.id, "nightStop", e.target.value)}
                              className="w-12 text-center text-xs font-mono font-bold border-b border-dashed border-sky-600 focus:outline-none"
                            />
                          ) : (
                            String(row.nightStop).padStart(2, "0")
                          )}
                        </td>

                        <td className="p-1.5 border-e border-black font-extrabold text-[12px] text-center align-middle">
                          {`${currency}${rowTotal}`}
                        </td>

                        <td className="p-1.5 text-center align-middle"></td>

                        {isEditing && (
                          <td className="p-1 border-s border-black text-center align-middle">
                            <button
                              type="button"
                              onClick={() => removeCrewRow(row.id)}
                              className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                              title={lbl("حذف العضو", "Delete Member")}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}

                  {/* Empty Fill Rows (2 rows with //// across all columns including Rank) */}
                  {Array.from({ length: emptyRowsToRender }).map((_, idx) => (
                    <tr
                      key={`empty-${idx}`}
                      className="border-b border-black text-[11.5px]"
                    >
                      <td className="p-1.5 border-e border-black tracking-widest text-center align-middle">////</td>
                      <td className="p-1.5 border-e border-black tracking-widest text-center align-middle">////</td>
                      <td className="p-1.5 border-e border-black tracking-widest text-center align-middle">////</td>
                      <td className="p-1.5 border-e border-black tracking-widest text-center align-middle">////</td>
                      <td className="p-1.5 border-e border-black tracking-widest text-center align-middle">////</td>
                      <td className="p-1.5 border-e border-black tracking-widest text-center align-middle">////</td>
                      <td className="p-1.5 tracking-widest text-center align-middle">////</td>
                      {isEditing && <td className="p-1 border-s border-black text-center align-middle"></td>}
                    </tr>
                  ))}

                  {/* ═══ Footer Summary Row (Exact PDF Alignment) ═══ */}
                  <tr className="border-t-[1.5px] border-black font-bold text-[12.5px] bg-white">
                    <td
                      colSpan={5}
                      className="p-2 border-e border-black text-center align-middle font-bold tracking-tight text-black"
                    >
                      إجمالي قيمة علاوة السفر و المبيت للرحلة Total Allowance &gt;&gt;&gt;&gt;&gt;&gt;&gt;&gt;&gt;&gt;&gt;
                    </td>
                    <td className="p-2 border-e border-black text-base font-extrabold text-black text-center align-middle">
                      {`${currency}${totalAllowanceAmount}`}
                    </td>
                    <td className="p-2 font-bold text-black text-center align-middle">
                      &lt;&lt;&lt;&lt;&lt;&lt;
                    </td>
                    {isEditing && <td className="p-1 border-s border-black text-center align-middle"></td>}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default FlightCrewAllowanceModal;
