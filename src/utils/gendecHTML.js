/* ═══════════════════════════════════════════════════════════
 * GEN DEC — EACS Template v88 (Iframe-Safe Preview, Print & PDF)
 * Multi-Sector: Separate page per sector
 * ═══════════════════════════════════════════════════════════ */

import { extractDriveFileId } from "../api";
import { findAirportDetails } from "./airportDatabase";
import { openPreviewModal, printHTMLContent, showToast } from "./dialog";

const fmtDateLong = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const day = String(d.getUTCDate()).padStart(2, "0");
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return `${day}-${months[d.getUTCMonth()]}-${d.getUTCFullYear()}`;
};

const fmtDateParts = (iso) => {
  if (!iso) return { d: "", m: "", y: "" };
  const d = new Date(iso);
  if (isNaN(d.getTime())) return { d: "", m: "", y: "" };
  return {
    d: String(d.getUTCDate()).padStart(2, "0"),
    m: String(d.getUTCMonth() + 1).padStart(2, "0"),
    y: String(d.getUTCFullYear()),
  };
};

const roleToPlace = (slotPos, fallbackRole = "") => {
  const candidates = [slotPos, fallbackRole];
  const map = {
    CAPTAIN: "PIC",
    CPT: "PIC",
    PIC: "PIC",
    FIRSTOFFICER: "FO",
    FIRST_OFFICER: "FO",
    FO: "FO",
    SIC: "FO",
    OBSERVER: "ACM",
    OBS: "ACM",
    ACM: "ACM",
    TRI: "TRI",
    FLIGHTATTENDANT: "FA",
    FLIGHT_ATTENDANT: "FA",
    FA: "FA",
    FA1: "FA",
    FA2: "CC",
    CC: "CC",
    ENGINEER: "ENG1",
    ENG: "ENG1",
    ENG1: "ENG1",
    SECURITY: "SEC",
    SEC: "SEC",
    LOADMASTER: "LMC",
    LTC: "LMC",
    LMC: "LMC",
    FLIGHTDISPATCHER: "FD",
    FLIGHT_DISPATCHER: "FD",
    DISPATCHER: "FD",
    FD: "FD",
  };
  for (const raw of candidates) {
    if (!raw) continue;
    const norm = String(raw).toUpperCase().replace(/[^A-Z0-9_]/g, "").trim();
    if (map[norm]) return map[norm];
  }
  const first = String(slotPos || fallbackRole || "").trim().toUpperCase();
  return first ? first.slice(0, 5) : "";
};

const natShort = (nat) => {
  if (!nat) return "LBY";
  const key = String(nat).toLowerCase().trim();
  const map = {
    libya: "LBY",
    libyan: "LBY",
    ليبيا: "LBY",
    egypt: "EGY",
    مصر: "EGY",
    tunisia: "TUN",
    تونس: "TUN",
    algeria: "ALG",
    الجزائر: "ALG",
    morocco: "MAR",
    المغرب: "MAR",
    sudan: "SDN",
    السودان: "SDN",
    italy: "ITA",
    إيطاليا: "ITA",
    france: "FRA",
    فرنسا: "FRA",
    germany: "DEU",
    ألمانيا: "DEU",
    spain: "ESP",
    إسبانيا: "ESP",
    turkey: "TUR",
    تركيا: "TUR",
    uk: "GBR",
    بريطانيا: "GBR",
    usa: "USA",
    أمريكا: "USA",
  };
  return map[key] || String(nat).slice(0, 3).toUpperCase();
};

const logoToDisplayUrl = (url) => {
  if (!url) return "";
  const str = String(url).trim().replace(/^'/, "");
  if (!str || str === "undefined" || str === "null") return "";
  if (str.startsWith("data:") || str.startsWith("blob:")) return str;
  const fileId = extractDriveFileId(str);
  if (fileId) return `/api/drive-file/${fileId}`;
  return str;
};

const getAirportInfo = (code) => {
  if (!code) return { code: "", city: "", country: "", full: "", iata: "" };
  const ap = findAirportDetails(code);
  if (!ap) {
    const upper = String(code).toUpperCase().trim();
    return { code: upper, city: upper, country: "", full: upper, iata: "" };
  }
  const city = String(ap.city || ap.cityAr || ap.icao || code).toUpperCase().trim();
  const country = String(ap.country || ap.countryAr || "").toUpperCase().trim();
  return {
    code: ap.icao || String(code).toUpperCase().trim(),
    iata: ap.iata || "",
    city,
    country,
    full: country ? `${city} / ${country}` : city,
  };
};

export function extractSectors(flight) {
  const sectors = [
    {
      index: 1,
      flightNo: flight.flightNo || "",
      dep: flight.dep || "",
      arr: flight.arr || "",
      std: flight.std || "",
      sta: flight.sta || "",
      date: flight.std ? String(flight.std).slice(0, 10) : "",
      acft: flight.acft || "",
      crewSlots: Array.isArray(flight.crewSlots) ? flight.crewSlots : [],
    },
  ];

  const legs = Array.isArray(flight.legs) ? flight.legs : [];
  legs.forEach((leg, idx) => {
    let date = leg.date || "";
    if (!date && leg.std) date = String(leg.std).slice(0, 10);
    sectors.push({
      index: idx + 2,
      flightNo: leg.flightNo || flight.flightNo || "",
      dep: leg.dep || "",
      arr: leg.arr || "",
      std: leg.std || "",
      sta: leg.sta || "",
      date: date || (flight.std ? String(flight.std).slice(0, 10) : ""),
      acft: leg.acft || flight.acft || "",
      crewSlots: Array.isArray(leg.crewSlots) ? leg.crewSlots : flight.crewSlots || [],
    });
  });

  return sectors;
}

function fillTemplateDoc(doc, flight, crew, settings = {}, options = {}) {
  const showStamp = options.showStamp !== false;
  const sector = options.sector || null;

  const sectorDep = sector ? sector.dep : flight.dep;
  const sectorArr = sector ? sector.arr : flight.arr;
  const sectorDate = sector
    ? sector.date
    : flight.std
    ? String(flight.std).slice(0, 10)
    : "";
  const sectorAcft = sector ? sector.acft || flight.acft : flight.acft;
  const sectorSlots = sector && Array.isArray(sector.crewSlots) ? sector.crewSlots : flight.crewSlots || [];

  const roster = sectorSlots
    .map((s) => ({ slot: s, member: crew.find((c) => c.id === s.crewId) }))
    .filter((x) => x.member);

  const companyNameEn =
    settings.companyNameEn ||
    settings.companyName ||
    "EXECUTIVE AUTHORITY FOR SPECIAL FLIGHTS";
  const companyNameAr =
    settings.companyNameAr || "الجهاز التنفيذي للطيران الخاص";
  const operatorCode = (settings.operatorCode || "EACS").toUpperCase().trim();
  const countryDisplay = String(settings.country || "LIBYA").trim();

  const logoUrl = settings.logo ? logoToDisplayUrl(settings.logo) : "";
  const stampUrl = (settings.stampEnabled !== false && settings.stamp) ? logoToDisplayUrl(settings.stamp) : "";
  const flightNo = (sector && sector.flightNo) || flight.flightNo || "";
  const dateParts = fmtDateParts(sectorDate);

  const depInfo = getAirportInfo(sectorDep);
  const arrInfo = getAirportInfo(sectorArr);

  const setFitted = (id, v, basePt, minPt, softLimit) => {
    const el = doc.getElementById(id);
    if (!el) return;
    const text = v ? String(v).trim() : "";
    el.textContent = text;
    if (basePt && minPt && softLimit && text.length > softLimit) {
      const ratio = softLimit / text.length;
      const computed = Math.max(minPt, Math.round(basePt * Math.max(0.65, ratio) * 10) / 10);
      el.style.fontSize = `${computed}pt`;
    } else if (basePt) {
      el.style.fontSize = `${basePt}pt`;
    }
  };

  setFitted("fld-company-en", companyNameEn, 11.5, 8.5, 34);
  setFitted("fld-company-en-op", companyNameEn, 10.5, 8, 36);
  setFitted("fld-company-ar", companyNameAr, 11.5, 8.5, 32);
  setFitted("fld-operator-code", operatorCode, 13, 9, 6);
  setFitted("fld-country", countryDisplay, 10.5, 8, 16);
  setFitted("fld-marks", sectorAcft, 15, 10, 10);
  setFitted("fld-flightno", flightNo, 15, 10, 10);
  setFitted("fld-date-d", dateParts.d, 14, 11, 4);
  setFitted("fld-date-m", dateParts.m, 14, 11, 4);
  setFitted("fld-date-y", dateParts.y, 14, 11, 4);
  setFitted("fld-dep", depInfo.full, 13.5, 9, 22);
  setFitted("fld-dep-code", depInfo.code, 13, 9.5, 8);
  setFitted("fld-arr", arrInfo.full, 13.5, 9, 22);
  setFitted("fld-arr-code", arrInfo.code, 13, 9.5, 8);
  setFitted("fld-dep-place", depInfo.code, 13.5, 9.5, 6);
  setFitted("fld-arr-place", arrInfo.code, 13.5, 9.5, 6);

  if (logoUrl) {
    const img = doc.getElementById("fld-logo");
    if (img) {
      img.src = logoUrl;
      img.style.display = "block";
    }
  }

  const tbody = doc.getElementById("crew-body");
  if (tbody) {
    tbody.innerHTML = "";
    const MAX_ROWS = 10;

    const makeCell = (text, optsCell = {}) => {
      const td = doc.createElement("td");
      if (optsCell.bold) {
        const strong = doc.createElement("strong");
        strong.textContent = text;
        td.appendChild(strong);
      } else {
        td.textContent = text;
      }
      if (optsCell.alignLeft) {
        td.style.textAlign = "left";
        td.style.paddingLeft = "1.5mm";
        td.style.paddingRight = "1mm";
      }
      if (optsCell.fontSize) {
        td.style.fontSize = optsCell.fontSize;
      }
      return td;
    };

    roster.forEach((r, i) => {
      if (i >= MAX_ROWS) return;
      const m = r.member;
      const no = String(i + 1).padStart(2, "0");
      const place = roleToPlace(r.slot?.position, m.role);
      const name = String(m.fullName || m.name || "").trim();
      const passport = String(m.passportNo || "////////////").trim();
      const eacNo = String(m.eNumber || "////////////").trim();
      const dob = m.dob ? fmtDateLong(m.dob) : "////////////";
      const expiry = m.passportExpiry
        ? fmtDateLong(m.passportExpiry)
        : "////////////";
      const nat = natShort(m.nationality);

      const tr = doc.createElement("tr");
      const namePt = name.length > 28 ? "7.5pt" : name.length > 20 ? "8.2pt" : "9pt";
      const passPt = passport.length > 12 ? "7.8pt" : "8.8pt";
      const eacPt = eacNo.length > 12 ? "7.8pt" : "8.8pt";

      tr.appendChild(makeCell(no, { bold: true }));
      tr.appendChild(makeCell(place, { bold: true, fontSize: place.length > 4 ? "7.8pt" : "8.8pt" }));
      tr.appendChild(makeCell(name, { alignLeft: true, fontSize: namePt }));
      tr.appendChild(makeCell(passport, { fontSize: passPt }));
      tr.appendChild(makeCell(eacNo, { fontSize: eacPt }));
      tr.appendChild(makeCell(dob, { fontSize: "8.2pt" }));
      tr.appendChild(makeCell(expiry, { fontSize: "8.2pt" }));
      tr.appendChild(makeCell(nat, { bold: true, fontSize: nat.length > 4 ? "7.8pt" : "8.8pt" }));
      tbody.appendChild(tr);
    });

    const filledCount = Math.min(roster.length, MAX_ROWS);
    for (let i = filledCount; i < MAX_ROWS; i++) {
      const no = String(i + 1).padStart(2, "0");
      const tr = doc.createElement("tr");
      tr.className = "empty-row";
      tr.appendChild(makeCell(no, { bold: true }));
      tr.appendChild(makeCell("/////"));
      tr.appendChild(makeCell("//////////////////"));
      tr.appendChild(makeCell("/////////////"));
      tr.appendChild(makeCell("/////////////"));
      tr.appendChild(makeCell("/////////////"));
      tr.appendChild(makeCell("/////////////"));
      tr.appendChild(makeCell("/////"));
      tbody.appendChild(tr);
    }
  }

  const stampArea = doc.querySelector(".stamp-area");
  if (stampArea) {
    stampArea.innerHTML = "";
    if (stampUrl && showStamp) {
      stampArea.style.cssText = `
        display: flex; align-items: center; justify-content: center;
        padding: 1.5mm; min-height: 44mm;
        height: auto; border: 0;
      `;
      const img = doc.createElement("img");
      img.src = stampUrl;
      img.style.cssText = `
        max-width: 40mm; max-height: 40mm;
        object-fit: contain; opacity: 0.9;
      `;
      stampArea.appendChild(img);
    }
  }
}

const PRINT_CSS = `
  <style id="print-force-a4">
    @page { size: 210mm 297mm !important; margin: 0 !important; }
    html, body {
      width: 210mm !important;
      height: 297mm !important;
      margin: 0 auto !important;
      padding: 0 !important;
      background: #fff !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .page {
      width: 210mm !important;
      height: 297mm !important;
      min-height: 297mm !important;
      margin: 0 auto !important;
      padding: 4mm 5mm !important;
      box-sizing: border-box !important;
      background: #fff !important;
      box-shadow: none !important;
      position: relative !important;
      overflow: hidden !important;
      transform: none !important;
      page-break-after: avoid !important;
      page-break-inside: avoid !important;
    }
    .top-header {
      border: 1.5px solid #000 !important;
      border-bottom: 0 !important;
    }
    table.main {
      height: 100% !important;
      border: 1.5px solid #000 !important;
      border-top: 0 !important;
    }
    table, tr, td, th {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    * {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
  </style>
`;

async function waitForGenDecIframeReady(iframe) {
  const doc = iframe?.contentDocument;
  const win = iframe?.contentWindow;
  if (!doc || !win) return;

  await new Promise((r) => setTimeout(r, 120));

  try {
    if (doc.fonts?.ready) {
      await Promise.race([
        doc.fonts.ready,
        new Promise((r) => setTimeout(r, 1500)),
      ]);
    }
  } catch {}

  const imgs = Array.from(doc.images || []).filter((img) => img.src);
  if (imgs.length > 0) {
    await Promise.race([
      Promise.all(
        imgs.map(
          (img) =>
            new Promise((resolve) => {
              if (img.complete) return resolve();
              img.addEventListener("load", resolve, { once: true });
              img.addEventListener("error", resolve, { once: true });
            })
        )
      ),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  }

  await new Promise((r) =>
    win.requestAnimationFrame(() => win.requestAnimationFrame(r))
  );
}

export async function buildFilledGenDecHTML(flight, crew, settings = {}, options = {}) {
  const res = await fetch("/templates/gendec-template.html");
  if (!res.ok) throw new Error("Template not found");
  let html = await res.text();
  html = html.replace(/@page\s*\{[^}]*\}/g, "");
  html = html.replace("</head>", PRINT_CSS + "</head>");

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  fillTemplateDoc(doc, flight, crew, settings, options);
  return "<!DOCTYPE html>\n" + doc.documentElement.outerHTML;
}

export async function previewGenDec(flight, crew, settings = {}, options = {}) {
  try {
    const fullHtml = await buildFilledGenDecHTML(flight, crew, settings, options);
    openPreviewModal({
      title: `General Declaration — ${flight.flightNo || ""}`,
      html: fullHtml,
    });
  } catch (e) {
    showToast("Preview failed: " + e.message, "error");
    console.error(e);
  }
}

export async function printGenDec(flight, crew, settings = {}, options = {}) {
  try {
    const fullHtml = await buildFilledGenDecHTML(flight, crew, settings, options);
    printHTMLContent(fullHtml, `General Declaration - ${flight.flightNo || ""}`);
  } catch (e) {
    showToast("Print failed: " + e.message, "error");
    console.error(e);
  }
}

export async function downloadGenDec(flight, crew, settings = {}, options = {}) {
  let iframe = null;
  try {
    const jspdfModule = await import("jspdf");
    const html2canvasModule = await import("html2canvas");

    const jsPDF = jspdfModule.jsPDF || jspdfModule.default;
    const html2canvas = html2canvasModule.default || html2canvasModule;

    const fullHtml = await buildFilledGenDecHTML(flight, crew, settings, options);

    iframe = document.createElement("iframe");
    iframe.style.cssText = `
      position: fixed;
      left: -12000px;
      top: 0;
      width: 794px;
      height: 1123px;
      border: 0;
      opacity: 1;
      visibility: visible;
      background: #ffffff;
      pointer-events: none;
    `;
    document.body.appendChild(iframe);

    iframe.contentDocument.open();
    iframe.contentDocument.write(fullHtml);
    iframe.contentDocument.close();

    await waitForGenDecIframeReady(iframe);

    const element = iframe.contentDocument.querySelector(".page");
    if (!element) {
      throw new Error("Page element not found");
    }

    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: "#ffffff",
      logging: false,
      width: 794,
      height: 1123,
      windowWidth: 794,
      windowHeight: 1123,
      scrollX: 0,
      scrollY: 0,
    });

    const imgData = canvas.toDataURL("image/jpeg", 0.98);
    const pdf = new jsPDF({
      unit: "mm",
      format: "a4",
      orientation: "portrait",
      compress: true,
    });

    pdf.addImage(
      imgData,
      "JPEG",
      0,
      0,
      pdf.internal.pageSize.getWidth(),
      pdf.internal.pageSize.getHeight()
    );

    const sec = options.sector || flight;
    const stampSuffix = options.showStamp === false ? "_NoStamp" : "_Stamped";
    const fileName = `GD_${sec.flightNo || flight.flightNo || "flight"}_${sec.dep || flight.dep || ""}-${
      sec.arr || flight.arr || ""
    }_${(sec.date || sec.std || flight.std || "").slice(0, 10)}${stampSuffix}.pdf`;

    pdf.save(fileName);
    showToast(`✅ PDF downloaded: ${fileName}`, "success");
  } catch (e) {
    showToast("Download failed: " + e.message, "error");
    console.error("Download error:", e);
  } finally {
    if (iframe && iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}

export async function buildGenDecPdfBlob(flight, crew, settings = {}, options = {}) {
  let iframe = null;
  try {
    const jspdfModule = await import("jspdf");
    const html2canvasModule = await import("html2canvas");

    const jsPDF = jspdfModule.jsPDF || jspdfModule.default;
    const html2canvas = html2canvasModule.default || html2canvasModule;

    const fullHtml = await buildFilledGenDecHTML(flight, crew, settings, options);

    iframe = document.createElement("iframe");
    iframe.style.cssText = `
      position: fixed;
      left: -12000px;
      top: 0;
      width: 794px;
      height: 1123px;
      border: 0;
      opacity: 1;
      visibility: visible;
      background: #ffffff;
      pointer-events: none;
    `;
    document.body.appendChild(iframe);

    iframe.contentDocument.open();
    iframe.contentDocument.write(fullHtml);
    iframe.contentDocument.close();

    await waitForGenDecIframeReady(iframe);

    const element = iframe.contentDocument.querySelector(".page");
    if (!element) {
      throw new Error("Page element not found");
    }

    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: "#ffffff",
      logging: false,
      width: 794,
      height: 1123,
      windowWidth: 794,
      windowHeight: 1123,
      scrollX: 0,
      scrollY: 0,
    });

    const imgData = canvas.toDataURL("image/jpeg", 0.96);
    const pdf = new jsPDF({
      unit: "mm",
      format: "a4",
      orientation: "portrait",
      compress: true,
    });

    pdf.addImage(
      imgData,
      "JPEG",
      0,
      0,
      pdf.internal.pageSize.getWidth(),
      pdf.internal.pageSize.getHeight()
    );

    const sec = options.sector || flight;
    const stampSuffix = options.showStamp === false ? "_NoStamp" : "_Stamped";
    const fileName = `GD_${sec.flightNo || flight.flightNo || "flight"}_${sec.dep || flight.dep || ""}-${
      sec.arr || flight.arr || ""
    }_${(sec.date || sec.std || flight.std || "").slice(0, 10)}${stampSuffix}.pdf`;

    const blob = pdf.output("blob");
    return { blob, fileName };
  } finally {
    if (iframe && iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}

export async function downloadMultiGenDec(
  flights,
  crew,
  settings = {},
  options = {}
) {
  try {
    const jspdfModule = await import("jspdf");
    const html2canvasModule = await import("html2canvas");

    const jsPDF = jspdfModule.jsPDF || jspdfModule.default;
    const html2canvas = html2canvasModule.default || html2canvasModule;

    if (!Array.isArray(flights) || flights.length === 0) {
      showToast("⚠️ لم يتم تحديد أي رحلة", "warning");
      return;
    }

    const pdf = new jsPDF({
      unit: "mm",
      format: "a4",
      orientation: "portrait",
      compress: true,
    });

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();
    let pageCount = 0;

    for (let fi = 0; fi < flights.length; fi++) {
      const flight = flights[fi];
      const sectors = extractSectors(flight);

      for (let si = 0; si < sectors.length; si++) {
        const sector = sectors[si];
        if (pageCount > 0) pdf.addPage();

        const fullHtml = await buildFilledGenDecHTML(flight, crew, settings, {
          ...options,
          sector,
        });

        const iframe = document.createElement("iframe");
        iframe.style.cssText = `
          position: fixed;
          left: -12000px;
          top: 0;
          width: 794px;
          height: 1123px;
          border: 0;
          opacity: 1;
          visibility: visible;
          background: #ffffff;
          pointer-events: none;
        `;
        document.body.appendChild(iframe);

        try {
          iframe.contentDocument.open();
          iframe.contentDocument.write(fullHtml);
          iframe.contentDocument.close();

          await waitForGenDecIframeReady(iframe);

          const element = iframe.contentDocument.querySelector(".page");
          if (!element) continue;

          const canvas = await html2canvas(element, {
            scale: 2,
            useCORS: true,
            allowTaint: true,
            backgroundColor: "#ffffff",
            logging: false,
            width: 794,
            height: 1123,
            windowWidth: 794,
            windowHeight: 1123,
            scrollX: 0,
            scrollY: 0,
          });

          pdf.addImage(
            canvas.toDataURL("image/jpeg", 0.96),
            "JPEG",
            0,
            0,
            pdfWidth,
            pdfHeight
          );
          pageCount++;
        } finally {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }
      }
    }

    if (pageCount === 0) {
      showToast("⚠️ لم يتم إنشاء أي صفحة", "warning");
      return;
    }

    const stampSuffix = options.showStamp === false ? "_NoStamp" : "_Stamped";
    const today = new Date().toISOString().slice(0, 10);
    const fileName = `GenDec_${today}_${flights.length}flights_${pageCount}pages${stampSuffix}.pdf`;

    pdf.save(fileName);
    showToast(
      `✅ تم توليد ${pageCount} صفحة من ${flights.length} رحلة (${fileName})`,
      "success"
    );
  } catch (e) {
    showToast("Multi-download failed: " + e.message, "error");
    console.error("Multi-download error:", e);
  }
}
