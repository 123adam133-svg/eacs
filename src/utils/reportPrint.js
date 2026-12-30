/* ═══════════════════════════════════════════════════════════
 * BILINGUAL (AR + EN) OFFICIAL REPORT PRINT ENGINE + REF. NO.
 * - Uses iframe-safe printHTMLContent (crisp vector UTF-8 Arabic & English)
 * - Auto-generates & tracks sequential Official Reference Numbers (الرقم الإشاري)
 * ═══════════════════════════════════════════════════════════ */
import { printHTMLContent } from "./dialog";
import { toDisplayImageUrl } from "../api";

const REF_COUNTER_STORAGE_KEY = "aeroops.reportRefCounter.v1";

const REPORT_PREFIX_MAP = {
  crewHours: "CRW",
  fullReport: "FLT",
  completedFlights: "CMP",
  leasedFlights: "LSE",
  dutyTime: "DTY",
  ftlReport: "FTL",
  overview: "OVR",
  operations: "OPS",
  sales: "SLS",
  camoFleet: "CAM",
  crewRoster: "RST",
  trainingQuality: "TRQ",
  permitsCatering: "DOC",
};

function escHtml(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Generates an official Reference Number e.g. OPS-20261217-001
 * If advance=true, increments the persisted counter for the day.
 */
export function generateReportRefNo(reportKey = "overview", advance = false) {
  const prefix = REPORT_PREFIX_MAP[reportKey] || "RPT";
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  let seq = 1;
  try {
    const raw = localStorage.getItem(REF_COUNTER_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (parsed && parsed.date === today) {
      const current = Number(parsed.seq) || 1;
      seq = advance ? current + 1 : current;
    }
    if (advance || !parsed || parsed.date !== today) {
      localStorage.setItem(
        REF_COUNTER_STORAGE_KEY,
        JSON.stringify({ date: today, seq })
      );
    }
  } catch {
    seq = 1;
  }
  return `AERO-${prefix}-${today}-${String(seq).padStart(3, "0")}`;
}

/**
 * Normalize a column header definition into { ar, en }
 */
function normalizeColHeader(col) {
  if (!col) return { ar: "", en: "", align: "center" };
  if (typeof col === "string") {
    const parts = col.split("/").map((p) => p.trim());
    if (parts.length === 2) {
      return { ar: parts[0], en: parts[1], align: "center" };
    }
    return { ar: col, en: col, align: "center" };
  }
  return {
    ar: col.ar || col.en || "",
    en: col.en || col.ar || "",
    align: col.align || "center",
    mono: col.mono !== false,
  };
}

/**
 * Prints any report in crisp Bilingual Arabic + English A4 layout with Ref. No.
 */
export function printBilingualReport({
  refNo = "",
  reportKey = "report",
  titleAr = "تقرير تشغيلي",
  titleEn = "Operations Report",
  subtitleAr = "",
  subtitleEn = "",
  periodLabel = "",
  issueDate = "",
  settings = {},
  withStamp = false,
  metaPairs = [],
  summaryCards = [],
  summaryTables = [],
  columns = [],
  rows = [],
  totalsRow = null,
  rowHighlightFn = null,
  noteAr = "",
  noteEn = "",
  orientation = "landscape",
}) {
  const resolvedRef =
    String(refNo || "").trim() || generateReportRefNo(reportKey, true);
  const resolvedIssue =
    issueDate || new Date().toISOString().slice(0, 10);

  const logoUrl = settings?.logo ? toDisplayImageUrl(settings.logo) : "";
  const stampUrl = (settings?.stampEnabled !== false && settings?.stamp) ? toDisplayImageUrl(settings.stamp) : "";
  const companyNameEn = settings?.companyName || "Flight Operations";
  const companyNameAr =
    settings?.companyNameAr || "نظام إدارة العمليات الجوية";
  const country = settings?.country || "";

  const normCols = columns.map(normalizeColHeader);

  const metaHtml =
    metaPairs.length > 0
      ? `<div class="meta-grid">${metaPairs
          .map(
            (m) => `
          <div class="meta-item">
            <div class="meta-lbl">${escHtml(m.ar || "")} <span class="sep">/</span> <span class="en-inline">${escHtml(m.en || "")}</span></div>
            <div class="meta-val">${escHtml(m.value ?? "—")}</div>
          </div>`
          )
          .join("")}</div>`
      : "";

  const cardsHtml =
    summaryCards.length > 0
      ? `<div class="kpi-grid">${summaryCards
          .map(
            (c) => `
          <div class="kpi-card">
            <div class="kpi-lbl">${escHtml(c.ar || "")} <span class="en-sub">${escHtml(c.en || "")}</span></div>
            <div class="kpi-val">${escHtml(c.value ?? "0")}</div>
            ${c.sub ? `<div class="kpi-sub">${escHtml(c.sub)}</div>` : ""}
          </div>`
          )
          .join("")}</div>`
      : "";

  const summaryTablesHtml =
    summaryTables.length > 0
      ? `<div class="subtables-wrap">${summaryTables
          .map(
            (st) => `
          <div class="subtable-card">
            <div class="subtable-title">${escHtml(st.titleAr || "")} — ${escHtml(st.titleEn || "")}</div>
            <table>
              <thead>
                <tr>${(st.headers || [])
                  .map((h) => {
                    const nh = normalizeColHeader(h);
                    return `<th><div>${escHtml(nh.ar)}</div><div class="th-en">${escHtml(nh.en)}</div></th>`;
                  })
                  .join("")}</tr>
              </thead>
              <tbody>
                ${(st.rows || [])
                  .map(
                    (r, idx) =>
                      `<tr class="${idx === 0 && st.highlightFirst ? "row-total" : ""}">${r
                        .map((cell) => `<td>${escHtml(cell ?? "—")}</td>`)
                        .join("")}</tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>`
          )
          .join("")}</div>`
      : "";

  const theadHtml = normCols
    .map(
      (c) => `
      <th style="text-align:${escHtml(c.align)};">
        <div class="th-ar">${escHtml(c.ar)}</div>
        ${c.en && c.en !== c.ar ? `<div class="th-en">${escHtml(c.en)}</div>` : ""}
      </th>`
    )
    .join("");

  const tbodyHtml =
    rows.length === 0
      ? `<tr><td colspan="${Math.max(1, normCols.length)}" class="empty-cell">لا توجد بيانات مطابقة — No matching records found</td></tr>`
      : rows
          .map((r, rIdx) => {
            const hl = typeof rowHighlightFn === "function" ? rowHighlightFn(r, rIdx) : "";
            const cells = Array.isArray(r) ? r : normCols.map((_, ci) => r[ci]);
            return `<tr class="${hl === "danger" ? "row-danger" : hl === "success" ? "row-success" : rIdx % 2 === 1 ? "row-alt" : ""}">${cells
              .map((cell, ci) => {
                const colAlign = normCols[ci]?.align || "center";
                return `<td style="text-align:${escHtml(colAlign)};">${escHtml(cell ?? "—")}</td>`;
              })
              .join("")}</tr>`;
          })
          .join("");

  const tfootHtml =
    Array.isArray(totalsRow) && totalsRow.length > 0
      ? `<tfoot><tr class="row-total">${totalsRow
          .map((cell, ci) => {
            const colAlign = normCols[ci]?.align || "center";
            return `<td style="text-align:${escHtml(colAlign)};">${escHtml(cell ?? "")}</td>`;
          })
          .join("")}</tr></tfoot>`
      : "";

  const stampHtml = withStamp
    ? `
      <div class="stamp-footer">
        <div class="sig-box">
          <div class="sig-line"></div>
          <div class="sig-label">إعداد ومراجعة / Prepared By</div>
        </div>
        <div class="seal-center">
          ${
            stampUrl
              ? `<img src="${escHtml(stampUrl)}" alt="Official Stamp" class="stamp-img" />`
              : `<div class="digital-seal">
                   <div class="seal-ar">معتمد ومختوم رسمياً</div>
                   <div class="seal-en">OFFICIAL VERIFIED</div>
                   <div class="seal-ref">${escHtml(resolvedRef)}</div>
                 </div>`
          }
        </div>
        <div class="sig-box">
          <div class="sig-line"></div>
          <div class="sig-label">اعتماد مدير العمليات / Operations Director</div>
        </div>
      </div>`
    : `
      <div class="plain-footer">
        <span>${escHtml(companyNameAr)} | ${escHtml(companyNameEn)}</span>
        <span dir="ltr">Ref: ${escHtml(resolvedRef)} · Issued: ${escHtml(resolvedIssue)} UTC</span>
      </div>`;

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>${escHtml(resolvedRef)} — ${escHtml(titleEn)}</title>
  <style>
    @page {
      size: A4 ${orientation === "portrait" ? "portrait" : "landscape"};
      margin: 10mm;
    }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body {
      font-family: "Cairo", "Tajawal", "Segoe UI", Tahoma, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 0;
      font-size: 10.5px;
      line-height: 1.35;
    }
    .page-wrap { width: 100%; }
    .header-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 14px;
      border-bottom: 2.5px solid #0f172a;
      padding-bottom: 10px;
      margin-bottom: 10px;
    }
    .brand-block { display: flex; align-items: center; gap: 12px; }
    .logo-img { max-height: 54px; max-width: 150px; object-fit: contain; }
    .logo-fallback {
      width: 48px; height: 48px; border-radius: 10px;
      background: #0f172a; color: #fff;
      display: flex; align-items: center; justify-content: center;
      font-size: 22px; font-weight: 900;
    }
    .comp-ar { font-size: 15px; font-weight: 800; color: #0f172a; }
    .comp-en { font-size: 11px; font-weight: 700; color: #334155; direction: ltr; text-align: right; }
    .comp-country { font-size: 10px; font-weight: 700; color: #0369a1; margin-top: 2px; }

    .ref-box {
      border: 1.5px solid #1e293b;
      border-radius: 8px;
      background: #f8fafc;
      padding: 6px 12px;
      min-width: 230px;
      text-align: center;
    }
    .ref-row { display: flex; justify-content: space-between; gap: 10px; font-size: 10px; padding: 1.5px 0; border-bottom: 1px dashed #cbd5e1; }
    .ref-row:last-child { border-bottom: none; }
    .ref-k { font-weight: 700; color: #475569; }
    .ref-v { font-weight: 800; color: #0f172a; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; direction: ltr; }
    .ref-highlight { color: #0369a1; font-size: 11px; }

    .title-banner {
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 8px 14px;
      margin-bottom: 10px;
      text-align: center;
    }
    .title-ar { font-size: 15px; font-weight: 900; color: #0f172a; }
    .title-en { font-size: 12px; font-weight: 800; color: #1e3a8a; letter-spacing: 0.4px; direction: ltr; margin-top: 2px; }
    .subtitle { font-size: 10px; color: #475569; margin-top: 3px; }

    .meta-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 6px;
      margin-bottom: 10px;
    }
    .meta-item {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 5px 8px;
      background: #ffffff;
    }
    .meta-lbl { font-size: 9px; font-weight: 700; color: #64748b; }
    .meta-lbl .en-inline { font-family: ui-sans-serif, sans-serif; }
    .meta-val { font-size: 11px; font-weight: 800; color: #0f172a; margin-top: 1px; }

    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
      gap: 6px;
      margin-bottom: 10px;
    }
    .kpi-card {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 6px 8px;
      background: #f8fafc;
      text-align: center;
    }
    .kpi-lbl { font-size: 9px; font-weight: 700; color: #475569; }
    .kpi-lbl .en-sub { display: block; font-size: 8.5px; color: #64748b; }
    .kpi-val { font-size: 13px; font-weight: 900; color: #0369a1; font-family: ui-monospace, monospace; margin-top: 2px; }
    .kpi-sub { font-size: 8.5px; color: #64748b; }

    .subtables-wrap {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 10px;
      margin-bottom: 10px;
    }
    .subtable-card { border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; }
    .subtable-title {
      background: #e2e8f0;
      padding: 4px 8px;
      font-size: 9.5px;
      font-weight: 800;
      color: #0f172a;
    }

    table { width: 100%; border-collapse: collapse; }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 4px 5px;
      font-size: 9.5px;
      vertical-align: middle;
    }
    thead th {
      background: #1e293b;
      color: #ffffff;
      font-weight: 800;
      white-space: nowrap;
    }
    .subtable-card thead th {
      background: #f1f5f9;
      color: #0f172a;
    }
    .th-ar { font-size: 9.5px; font-weight: 800; }
    .th-en { font-size: 8px; font-weight: 600; opacity: 0.85; direction: ltr; }
    .row-alt { background: #f8fafc; }
    .row-danger { background: #fee2e2; color: #991b1b; font-weight: 700; }
    .row-success { background: #dcfce7; color: #166534; font-weight: 700; }
    .row-total td { background: #e2e8f0; font-weight: 900; color: #0f172a; border-top: 2px solid #475569; }
    .empty-cell { text-align: center; padding: 18px; color: #64748b; font-weight: 700; }

    .note-box {
      margin-top: 8px;
      padding: 6px 10px;
      border: 1px dashed #94a3b8;
      border-radius: 6px;
      font-size: 9.5px;
      color: #334155;
      background: #f8fafc;
    }

    .stamp-footer {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1.5px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 20px;
      page-break-inside: avoid;
    }
    .sig-box { width: 210px; text-align: center; }
    .sig-line { border-bottom: 1.5px solid #334155; height: 28px; margin-bottom: 4px; }
    .sig-label { font-size: 9.5px; font-weight: 700; color: #334155; }
    .seal-center { text-align: center; }
    .stamp-img { max-height: 70px; max-width: 140px; object-fit: contain; opacity: 0.92; }
    .digital-seal {
      border: 2px solid #059669;
      border-radius: 8px;
      padding: 5px 14px;
      color: #059669;
      background: #ecfdf5;
      display: inline-block;
    }
    .seal-ar { font-size: 10.5px; font-weight: 900; }
    .seal-en { font-size: 9px; font-weight: 800; letter-spacing: 0.5px; }
    .seal-ref { font-size: 8.5px; font-family: monospace; margin-top: 2px; }

    .plain-footer {
      margin-top: 12px;
      padding-top: 6px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      font-size: 9px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="page-wrap">
    <div class="header-bar">
      <div class="brand-block">
        ${logoUrl ? `<img src="${escHtml(logoUrl)}" alt="Logo" class="logo-img" />` : `<div class="logo-fallback">✈</div>`}
        <div>
          <div class="comp-ar">${escHtml(companyNameAr)}</div>
          <div class="comp-en">${escHtml(companyNameEn)}</div>
          ${country ? `<div class="comp-country">${escHtml(country)}</div>` : ""}
        </div>
      </div>

      <div class="ref-box">
        <div class="ref-row">
          <span class="ref-k">الرقم الإشاري / Ref. No.</span>
          <span class="ref-v ref-highlight">${escHtml(resolvedRef)}</span>
        </div>
        <div class="ref-row">
          <span class="ref-k">تاريخ الإصدار / Issued</span>
          <span class="ref-v">${escHtml(resolvedIssue)}</span>
        </div>
        ${
          periodLabel
            ? `<div class="ref-row"><span class="ref-k">الفترة / Period</span><span class="ref-v">${escHtml(periodLabel)}</span></div>`
            : ""
        }
      </div>
    </div>

    <div class="title-banner">
      <div class="title-ar">${escHtml(titleAr)}</div>
      <div class="title-en">${escHtml(titleEn)}</div>
      ${
        subtitleAr || subtitleEn
          ? `<div class="subtitle">${escHtml(subtitleAr)}${subtitleAr && subtitleEn ? " · " : ""}${escHtml(subtitleEn)}</div>`
          : ""
      }
    </div>

    ${metaHtml}
    ${cardsHtml}
    ${summaryTablesHtml}

    <table>
      <thead><tr>${theadHtml}</tr></thead>
      <tbody>${tbodyHtml}</tbody>
      ${tfootHtml}
    </table>

    ${
      noteAr || noteEn
        ? `<div class="note-box"><strong>ملاحظة / Note:</strong> ${escHtml(noteAr)}${noteAr && noteEn ? " — " : ""}${escHtml(noteEn)}</div>`
        : ""
    }

    ${stampHtml}
  </div>
</body>
</html>`;

  printHTMLContent(html, `${resolvedRef}_${titleEn}`);
  return resolvedRef;
}
