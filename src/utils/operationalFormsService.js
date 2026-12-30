/* ═══════════════════════════════════════════════════════════
 * OPERATIONAL FORMS SERVICE — النماذج التشغيلية المربوطة بالرحلات
 * Persists operational templates (HTML & PDF) locally with
 * optional Google Sheets sync ("OperationalForms"), and exposes
 * active templates to FlightContextMenu on ScheduleBoard.
 * ═══════════════════════════════════════════════════════════ */
import {
  operationalFormsAPI,
  syncOperationalFormsCatalogSnapshot,
  uploadFile,
  appConfigAPI,
} from "../api";
import { recognizeHtmlTemplateFields } from "./htmlTemplateEngine";
import { findAirportDetails } from "./airportDatabase";
import { getCountryFromAirport } from "../config/airportCountries";
import { biText, localizeBiLabel } from "./langMode";
import { DEFAULT_FORM_SECTION_NAMES } from "./flightContextMenuConfig";

const STORAGE_KEY = "aeroops.operational_forms_v1";
const SEEDED_KEY = "aeroops.operational_forms_seeded_v1";
const SPARE_ACFT_KEY = "aeroops.spare_aircraft_list_v1";
const SPARE_ACFT_REMOTE_KEY = "spare_aircraft_list_v1";
const PERMIT_TPLS_CACHE_KEY = "aeroops.permit_templates_cache_v1";

const DEFAULT_HANDLING_HTML = `<div style="font-family:'Segoe UI',Tahoma,Arial,sans-serif;direction:rtl;color:#0f172a;padding:8px;">
  <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;">
    <div>
      <div style="font-size:16px;font-weight:800;">{{operatorName}} ({{operatorCode}})</div>
      <div style="font-size:13px;color:#475569;">{{operatorNameAr}}</div>
    </div>
    <div style="text-align:left;direction:ltr;font-family:monospace;font-size:12px;">
      <div><b>DATE:</b> {{date}}</div>
      <div><b>REF:</b> GHR-{{flightNo}}</div>
    </div>
  </div>

  <div style="background:#f1f5f9;border:1px solid #334155;padding:8px 12px;text-align:center;font-weight:800;font-size:14px;margin-bottom:14px;">
    نموذج طلب خدمات مناولة أرضية / GROUND HANDLING REQUEST
  </div>

  <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px;">
    <tbody>
      <tr>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;width:22%;">رقم الرحلة / Flight No</td>
        <td style="border:1px solid #334155;padding:6px 10px;font-family:monospace;font-weight:700;width:28%;">{{flightNo}}</td>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;width:22%;">تسجيل الطائرة / Reg</td>
        <td style="border:1px solid #334155;padding:6px 10px;font-family:monospace;font-weight:700;width:28%;">{{aircraft}} ({{aircraftType}})</td>
      </tr>
      <tr>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;">مطار المغادرة / ADEP</td>
        <td style="border:1px solid #334155;padding:6px 10px;font-family:monospace;">{{departure}} — {{std}}</td>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;">مطار الوصول / ADES</td>
        <td style="border:1px solid #334155;padding:6px 10px;font-family:monospace;">{{arrival}} — {{sta}}</td>
      </tr>
      <tr>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;">قائد الطائرة / PIC</td>
        <td style="border:1px solid #334155;padding:6px 10px;">{{picName}}</td>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;">الركاب والشحن / Load</td>
        <td style="border:1px solid #334155;padding:6px 10px;font-family:monospace;">PAX: {{pax}} | Cargo: {{cargo}} kg</td>
      </tr>
      <tr>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;">وكيل المناولة / Handler</td>
        <td style="border:1px solid #334155;padding:6px 10px;">{{handlingAgent}}</td>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;">الغرض / Purpose</td>
        <td style="border:1px solid #334155;padding:6px 10px;">{{purpose}}</td>
      </tr>
    </tbody>
  </table>

  <div style="font-weight:700;font-size:12px;margin:10px 0 4px;">جدول القطاعات / Flight Sectors:</div>
  <div>{{sectorsTableHtml}}</div>

  <div style="font-weight:700;font-size:12px;margin:12px 0 4px;">كشف الطاقم / Crew Manifest:</div>
  <div>{{crewTableHtml}}</div>

  <div style="margin-top:14px;border:1px solid #334155;padding:8px 10px;font-size:12px;">
    <b>الخدمات الأرضية المطلوبة / Requested Services:</b> GPU · Fueling · Ramp Handling · Crew Transport · VIP/PAX Assistance
  </div>

  <div style="display:flex;justify-content:space-between;margin-top:20px;font-size:11px;color:#334155;">
    <div>أُعد بواسطة / Prepared By: <b>{{preparedBy}}</b></div>
    <div>هاتف العمليات / Ops Tel: <span style="font-family:monospace;">{{phone}}</span> | <span style="font-family:monospace;">{{email}}</span></div>
  </div>
</div>`;

export const JOURNEY_LOG_FORM_ID = "form_journey_log_lwafof03";
const JL_DELETED_KEY = "aeroops.jl_form_deleted_v1";
const JL_ENABLED_KEY = "aeroops.enableJourneyLogForm";

export const PERMIT_RQST_FORM_ID = "form_permit_ppr_rqst_eacs";
const RQST_DELETED_KEY = "aeroops.rqst_form_deleted_v1";
const RQST_ENABLED_KEY = "aeroops.enablePermitRqstForm";

export const CREW_ALLOWANCE_RECEIPT_FORM_ID = "form_crew_allowance_receipt_eacs";

const JL_HEADER_BRANDING_FIELDS = [
  { key: "logoUrl", systemKey: "logoUrl", type: "image", label: "System Logo / شعار المنظومة", x: 38, y: 10, width: 64, height: 46, align: "left", valign: "middle", page: 0, coordUnit: "css_px_075", auto: true, hideWhenEmpty: true },
  { key: "jlCompanyHeader", systemKey: "jlCompanyHeader", label: "System Name (EN) / اسم المنظومة بالإنجليزية", x: 108, y: 12, width: 325, height: 22, fontSize: 11.5, bold: true, align: "left", valign: "middle", page: 0, coordUnit: "css_px_075", auto: true, hideWhenEmpty: true },
  { key: "jlCompanyHeaderAr", systemKey: "jlCompanyHeaderAr", label: "System Name (AR) / اسم المنظومة بالعربية", x: 108, y: 34, width: 325, height: 20, fontSize: 10, bold: true, align: "left", valign: "middle", page: 0, coordUnit: "css_px_075", auto: true, hideWhenEmpty: true },
];

function buildJourneyLogPdfFields() {
  const fields = [
    ...JL_HEADER_BRANDING_FIELDS,
    // Header row (y: 62.57, h: 21.66)
    { key: "acftType", systemKey: "acftType", label: "A/C Type / طراز الطائرة", x: 163.81, y: 62.57, width: 135.97, height: 21.66, fontSize: 11, bold: true, align: "center", valign: "middle", page: 0, coordUnit: "css_px_075", auto: true },
    { key: "aircraft", systemKey: "aircraft", label: "A/C Reg. / تسجيل الطائرة", x: 425.29, y: 62.57, width: 135.97, height: 21.66, fontSize: 11, bold: true, align: "center", valign: "middle", page: 0, coordUnit: "css_px_075", auto: true },
    { key: "date", systemKey: "date", label: "Date / التاريخ", x: 686.77, y: 62.57, width: 135.97, height: 21.66, fontSize: 11, bold: true, align: "center", valign: "middle", page: 0, coordUnit: "css_px_075", auto: true },
    { key: "tflNo", systemKey: "tflNo", label: "TFL NO / رقم السجل", x: 948.25, y: 62.57, width: 135.97, height: 21.66, fontSize: 11, bold: true, align: "center", valign: "middle", page: 0, coordUnit: "css_px_075", auto: true },
  ];

  // Table 1: Flight Data / Schedule / Actual (Sectors 1..5)
  const t1Ys = [127.23, 145.4, 163.57, 181.75, 199.92];
  const t1Cols = [
    ["dateDdMm", 71.68, 77.88],
    ["flightNo", 149.56, 77.89],
    ["dep", 227.45, 66.76],
    ["arr", 294.21, 66.77],
    ["std", 360.98, 66.76],
    ["sta", 427.74, 66.76],
    ["offBk", 494.5, 89.01],
    ["takeoff", 583.51, 89.02],
    ["landing", 672.53, 89.01],
    ["onBk", 761.54, 89.02],
    ["bbTime", 850.56, 77.89],
    ["abTime", 928.45, 77.89],
    ["nightTime", 1006.34, 77.88],
  ];
  t1Ys.forEach((y, idx) => {
    const n = idx + 1;
    t1Cols.forEach(([colKey, x, width]) => {
      const fullKey = `sec${n}_${colKey}`;
      fields.push({
        key: fullKey,
        systemKey: fullKey,
        label: `Sector ${n} ${colKey}`,
        x,
        y,
        width,
        height: 18.17,
        fontSize: 9.5,
        bold: colKey === "flightNo" || colKey === "dep" || colKey === "arr",
        align: "center",
        valign: "middle",
        page: 0,
        coordUnit: "css_px_075",
        auto: true,
        hideWhenEmpty: true,
      });
    });
  });

  // Table 2: PAX / Freight / Fuel / Delays (Sectors 1..5)
  const t2Ys = [261.09, 279.26, 297.43, 315.61, 333.78];
  const t2Cols = [
    ["paxAdult", 72.4, 56.85],
    ["paxChild", 129.25, 56.84],
    ["paxInf", 186.09, 56.84],
    ["freight", 242.93, 79.59],
    ["fuelInitial", 322.52, 90.95],
    ["fuelUplift", 413.47, 90.95],
    ["fuelDensity", 504.42, 90.95],
    ["fuelDepart", 595.37, 90.95],
    ["fuelArrival", 686.32, 90.95],
    ["fuelUsage", 777.27, 90.95],
    ["delayCode", 868.22, 68.21],
    ["delayTime", 936.43, 68.21],
    ["delayTotal", 1004.64, 79.58],
  ];
  const primaryT2Labels = {
    paxAdult: "PAX Adult (Sector 1) / البالغون",
    fuelInitial: "Fuel Initial (Sector 1) / الوقود الأولي",
    fuelUplift: "Fuel Uplift (Sector 1) / كمية التزود",
    fuelDensity: "Fuel Density (Sector 1) / الكثافة",
    fuelDepart: "Fuel Depart (Sector 1) / وقود الإقلاع",
    fuelArrival: "Fuel Arrival (Sector 1) / وقود الوصول",
    fuelUsage: "Fuel Usage (Sector 1) / الوقود المستهلك",
    delayCode: "Delay Code (Sector 1) / كود التأخير",
    delayTime: "Delay Time (Sector 1) / دقائق التأخير",
  };
  t2Ys.forEach((y, idx) => {
    const n = idx + 1;
    t2Cols.forEach(([colKey, x, width]) => {
      const fullKey = `sec${n}_${colKey}`;
      const isPrimaryEditable = n === 1 && Boolean(primaryT2Labels[colKey]);
      fields.push({
        key: fullKey,
        systemKey: fullKey,
        label: isPrimaryEditable ? primaryT2Labels[colKey] : `Sector ${n} ${colKey}`,
        x,
        y,
        width,
        height: 18.17,
        fontSize: 9.5,
        align: "center",
        valign: "middle",
        page: 0,
        coordUnit: "css_px_075",
        auto: true,
        hideWhenEmpty: !isPrimaryEditable,
      });
    });
  });

  // Table 3: Crew Details / Duty Times / Positioning (Rows 1..10)
  const t3Ys = [413.46, 431.64, 449.81, 467.98, 486.15, 504.32, 522.5, 540.67, 558.84, 577.01];
  const t3Cols = [
    ["rank", 69.29, 51.26],
    ["name", 120.55, 181.21],
    ["code", 301.76, 61.28],
    ["staffNo", 363.04, 71.14],
    ["dutyOnDate", 434.18, 61.12],
    ["dutyOnTime", 495.3, 61.19],
    ["dutyOffDate", 556.49, 61.13],
    ["dutyOffTime", 617.62, 61.19],
    ["dutyOffDay", 678.81, 50.99],
    ["dutyOffNight", 729.8, 51.31],
    ["dutyOffTotal", 781.11, 61.19],
    ["totalFdp", 842.3, 71.18],
    ["posDate", 913.48, 71.11],
    ["posOn", 984.59, 50.71],
    ["posOff", 1035.3, 20.78],
    ["posTotal", 1056.08, 28.14],
  ];
  t3Ys.forEach((y, idx) => {
    const r = idx + 1;
    t3Cols.forEach(([colKey, x, width]) => {
      const fullKey = `crew${r}_${colKey}`;
      const isRankCol = colKey === "rank";
      fields.push({
        key: fullKey,
        systemKey: fullKey,
        label: `Crew ${r} ${colKey}`,
        x,
        y,
        width,
        height: 18.17,
        fontSize: colKey === "name" ? 9 : 8.5,
        bold: (colKey === "name" && r <= 2) || isRankCol,
        align: colKey === "name" ? "left" : "center",
        valign: "middle",
        page: 0,
        coordUnit: "css_px_075",
        auto: true,
        hideWhenEmpty: true,
        ...(isRankCol ? { bgColor: "#ffffff", alwaysMask: true } : {}),
      });
    });
  });

  // Bottom: Remarks + PIC Name + PIC Signature
  fields.push(
    {
      key: "jlRemarks",
      systemKey: "jlRemarks",
      label: "Remarks / ملاحظات سجل الرحلة",
      x: 42,
      y: 616,
      width: 1036,
      height: 28,
      fontSize: 9.5,
      align: "left",
      valign: "middle",
      page: 0,
      coordUnit: "css_px_075",
      auto: true,
    },
    {
      key: "picName",
      systemKey: "picName",
      label: "PIC Name / اسم قائد الطائرة",
      x: 202,
      y: 653,
      width: 355,
      height: 20,
      fontSize: 10,
      bold: true,
      align: "center",
      valign: "middle",
      page: 0,
      coordUnit: "css_px_075",
      auto: true,
    },
    {
      key: "picSig",
      systemKey: "picSig",
      label: "PIC Signature / توقيع قائد الطائرة",
      x: 724,
      y: 653,
      width: 355,
      height: 20,
      fontSize: 10,
      align: "center",
      valign: "middle",
      page: 0,
      coordUnit: "css_px_075",
      auto: false,
      hideWhenEmpty: true,
    }
  );

  return fields;
}

export function buildDefaultJourneyLogForm(showInMenuOverride) {
  let enabledBySetting = true;
  try {
    const raw = localStorage.getItem(JL_ENABLED_KEY);
    if (raw === "false") enabledBySetting = false;
  } catch {}
  const showInContextMenu =
    typeof showInMenuOverride === "boolean" ? showInMenuOverride : enabledBySetting;

  return {
    id: JOURNEY_LOG_FORM_ID,
    name: "سجل الرحلة الرسمي (Journey Log LWA/FO/F03)",
    category: "Flight Ops",
    format: "pdf",
    htmlContent: "",
    fields: buildJourneyLogPdfFields(),
    attachments: [
      {
        name: "LWA_FO_F03_REV00_Journey_Log.pdf",
        url: "/assets/aistudio/journey_log_blank_d057681e.pdf",
        type: "application/pdf",
      },
    ],
    showInContextMenu,
    isBuiltInJourneyLog: true,
    notes: "نموذج سجل الرحلة الرسمي المعتمد (LWA/FO/F03 REV 00) — يُعبأ تلقائياً ببيانات الرحلة والقطاعات والأوقات والوقود والطاقم",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: new Date().toISOString(),
  };
}

export function buildDefaultCrewAllowanceReceiptForm(showInMenuOverride = true) {
  return {
    id: CREW_ALLOWANCE_RECEIPT_FORM_ID,
    name: "إيصال علاوة سفر ومبيت طاقم جوّي (Flight Crew Allowance Receipt)",
    category: "Flight Ops",
    docType: "form",
    permitOperationType: "BOTH",
    countries: [],
    format: "pdf",
    htmlContent: "",
    fields: [],
    attachments: [
      {
        name: "Flight_Crew_Allowance_per_diem_Receipt.pdf",
        url: "/assets/aistudio/01NOV25______________4777af9e.pdf",
        type: "application/pdf",
      },
    ],
    showInContextMenu: showInMenuOverride !== false,
    isBuiltInCrewAllowance: true,
    notes: "نموذج إيصال علاوة سفر ومبيت طاقم جوي الرسمي المعتمد (EACS) — مربوط بمعلومات الطائرة والرحلة والأطقم وأسعار العلاوة لكل وظيفة",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: new Date().toISOString(),
  };
}

function buildPermitRqstPdfFields() {
  return [
    { key: "rqstPermitType", systemKey: "rqstPermitType", label: "Permit Type (LND / OVF / PPR) / نوع التصريح", x: 413.5, y: 682.4, width: 165, height: 20, fontSize: 14, bold: true, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true, bgColor: "#ffffff", prefix: "( ", suffix: " )" },
    { key: "rqstTargetState", systemKey: "rqstTargetState", label: "Target CAA State / الدولة المخاطبة (مثال: EGYPT)", x: 185, y: 630.8, width: 355, height: 20, fontSize: 14, bold: true, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true, bgColor: "#ffffff", prefix: "( ", suffix: " - CAA )", underline: true, underlineY: 634.08, underlineHeight: 1.2, underlineMinWidth: 132.125 },
    // Upper Table: Aircraft & Outbound Flight
    { key: "acftType", systemKey: "acftType", label: "Type of A/C / طراز الطائرة", x: 266, y: 544.5, width: 270, height: 13.5, fontSize: 9.5, bold: true, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true },
    { key: "aircraft", systemKey: "aircraft", label: "Registration Marks / علامات التسجيل", x: 266, y: 530.1, width: 270, height: 13.5, fontSize: 9.5, bold: true, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true },
    { key: "rqstSpareAcft", systemKey: "rqstSpareAcft", label: "Spare Aircraft / الطائرة الاحتياطية", x: 266, y: 516.3, width: 270, height: 13.5, fontSize: 9.5, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: false },
    { key: "out_dep", systemKey: "out_dep", label: "Outbound Departure A/D / مطار مغادرة الذهاب", x: 266, y: 488.7, width: 270, height: 13.5, fontSize: 9.5, bold: true, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true },
    { key: "out_std", systemKey: "out_std", label: "Outbound STD (Date Time Group) / موعد المغادرة", x: 266, y: 474.9, width: 270, height: 13.5, fontSize: 9.5, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true },
    { key: "out_route", systemKey: "out_route", label: "Outbound Route (Itinerary) / مسار رحلة الذهاب", x: 266, y: 448.5, width: 270, height: 25.5, fontSize: 9, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true },
    { key: "out_firEet", systemKey: "out_firEet", label: "Outbound FIR Entry & Exit + EET / نقاط العبور والزمن", x: 266, y: 433.4, width: 270, height: 13.5, fontSize: 9, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: false },
    { key: "out_arr", systemKey: "out_arr", label: "Outbound Destination A/D / مطار وصول الذهاب", x: 266, y: 419.6, width: 270, height: 13.5, fontSize: 9.5, bold: true, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true },
    { key: "out_sta", systemKey: "out_sta", label: "Outbound STA (Date Time Group) / موعد الوصول", x: 266, y: 405.2, width: 270, height: 13.5, fontSize: 9.5, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true },
    { key: "out_nature", systemKey: "out_nature", label: "Outbound Nature of Flight / طبيعة رحلة الذهاب", x: 266, y: 391.4, width: 270, height: 13.5, fontSize: 9.5, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true },
    // Lower Table: Return Flight
    { key: "ret_dep", systemKey: "ret_dep", label: "Return Departure A/D / مطار مغادرة العودة", x: 266, y: 360.0, width: 290, height: 12.8, fontSize: 9.5, bold: true, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true, hideWhenEmpty: true },
    { key: "ret_std", systemKey: "ret_std", label: "Return STD (Date Time Group) / موعد مغادرة العودة", x: 266, y: 345.6, width: 290, height: 13.4, fontSize: 9.5, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true, hideWhenEmpty: true },
    { key: "ret_route", systemKey: "ret_route", label: "Return Route (Itinerary) / مسار رحلة العودة", x: 266, y: 318.8, width: 290, height: 25.6, fontSize: 9, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true, hideWhenEmpty: true },
    { key: "ret_firEet", systemKey: "ret_firEet", label: "Return FIR Entry & Exit + EET / نقاط عبور العودة", x: 266, y: 304.8, width: 290, height: 12.8, fontSize: 9, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true, hideWhenEmpty: true },
    { key: "ret_arr", systemKey: "ret_arr", label: "Return Destination A/D / مطار وصول العودة", x: 266, y: 290.8, width: 290, height: 13.0, fontSize: 9.5, bold: true, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true, hideWhenEmpty: true },
    { key: "ret_sta", systemKey: "ret_sta", label: "Return STA (Date Time Group) / موعد وصول العودة", x: 266, y: 277.0, width: 290, height: 13.0, fontSize: 9.5, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true, hideWhenEmpty: true },
    { key: "ret_nature", systemKey: "ret_nature", label: "Return Nature of Flight / طبيعة رحلة العودة", x: 266, y: 262.8, width: 290, height: 13.2, fontSize: 9.5, align: "left", valign: "middle", page: 0, coordUnit: "pdf_pt", auto: true, hideWhenEmpty: true },
  ];
}

export function buildDefaultPermitRqstForm(showInMenuOverride) {
  let enabledBySetting = true;
  try {
    const raw = localStorage.getItem(RQST_ENABLED_KEY);
    if (raw === "false") enabledBySetting = false;
  } catch {}
  const showInContextMenu =
    typeof showInMenuOverride === "boolean" ? showInMenuOverride : enabledBySetting;

  return {
    id: PERMIT_RQST_FORM_ID,
    name: "طلب تصريح الطيران و PPR (Flight Permit & PPR Request)",
    category: "Permits",
    docType: "form",
    permitOperationType: "BOTH",
    countries: [],
    format: "pdf",
    htmlContent: "",
    fields: buildPermitRqstPdfFields(),
    attachments: [
      {
        name: "FLIGHT_PERMIT_PPR_REQUEST.pdf",
        url: "/assets/aistudio/RQST_5da6b438.pdf",
        type: "application/pdf",
      },
    ],
    showInContextMenu,
    isBuiltInPermitRqst: true,
    notes: "نموذج طلب تصريح الطيران والهبوط والـ PPR المعتمد — يُعبأ تلقائياً ببيانات الطائرة وخط سير رحلة الذهاب والعودة",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: new Date().toISOString(),
  };
}

function upgradeBuiltInJourneyLogRecord(form) {
  if (!form || String(form.id) !== JOURNEY_LOG_FORM_ID) return form;
  const existingFields = Array.isArray(form.fields) ? form.fields : [];
  let next = form;
  let updatedFields = existingFields;
  let changed = false;

  if (!next.docType) {
    next = { ...next, docType: "form" };
    changed = true;
  }
  if (updatedFields.length === 0) {
    return { ...next, fields: buildJourneyLogPdfFields() };
  }

  const hasLogo = updatedFields.some((f) => f?.key === "logoUrl");
  const hasHeaderName = updatedFields.some((f) => f?.key === "jlCompanyHeader");
  if (!hasLogo || !hasHeaderName) {
    const filtered = updatedFields.filter(
      (f) => f?.key !== "logoUrl" && f?.key !== "jlCompanyHeader" && f?.key !== "jlCompanyHeaderAr"
    );
    updatedFields = [...JL_HEADER_BRANDING_FIELDS, ...filtered];
    changed = true;
  }

  const hasAllMaskedRanks = [1, 2, 3, 4, 5, 6].every((r) =>
    updatedFields.some((f) => f?.key === `crew${r}_rank` && f?.alwaysMask && f?.bgColor)
  );
  if (!hasAllMaskedRanks) {
    const canonicalRankFields = buildJourneyLogPdfFields().filter((f) =>
      /^crew\d+_rank$/.test(String(f.key || ""))
    );
    const rankMap = new Map(canonicalRankFields.map((f) => [f.key, f]));
    const withoutRankFields = updatedFields.filter(
      (f) => !rankMap.has(String(f?.key || ""))
    );
    updatedFields = [...withoutRankFields, ...canonicalRankFields];
    changed = true;
  }

  return changed ? { ...next, fields: updatedFields } : next;
}

function upgradeBuiltInPermitRqstRecord(form) {
  if (!form || String(form.id) !== PERMIT_RQST_FORM_ID) return form;
  const canonicalFields = buildPermitRqstPdfFields();
  const canonicalMap = new Map(
    canonicalFields
      .filter((f) => f.key === "rqstPermitType" || f.key === "rqstTargetState")
      .map((f) => [f.key, f])
  );
  const existingFields = Array.isArray(form.fields) ? form.fields : [];
  const pTypeField = existingFields.find((f) => f?.key === "rqstPermitType");
  const stateField = existingFields.find((f) => f?.key === "rqstTargetState");
  const needsHeaderFontUpgrade =
    existingFields.length === 0 ||
    !pTypeField ||
    Number(pTypeField.fontSize || 0) < 13 ||
    !pTypeField.prefix ||
    !stateField ||
    Number(stateField.fontSize || 0) < 13 ||
    !stateField.underline;

  const needsMetaUpgrade =
    form.docType !== "form" ||
    !form.permitOperationType ||
    !Array.isArray(form.countries);

  if (!needsMetaUpgrade && !needsHeaderFontUpgrade) return form;

  let nextFields = existingFields;
  if (existingFields.length === 0) {
    nextFields = canonicalFields;
  } else if (needsHeaderFontUpgrade) {
    const replaced = existingFields.map((f) =>
      canonicalMap.has(f?.key) ? canonicalMap.get(f.key) : f
    );
    if (!pTypeField) replaced.unshift(canonicalMap.get("rqstPermitType"));
    if (!stateField) replaced.splice(1, 0, canonicalMap.get("rqstTargetState"));
    nextFields = replaced;
  }

  return {
    ...form,
    docType: "form",
    permitOperationType: form.permitOperationType || "BOTH",
    countries: Array.isArray(form.countries) ? form.countries : [],
    isBuiltInPermitRqst: true,
    fields: nextFields,
  };
}

const DELETED_IDS_KEY = "aeroops.deleted_form_ids_v1";

function getDeletedFormIdsSet() {
  try {
    const raw = localStorage.getItem(DELETED_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function markFormIdDeleted(id) {
  try {
    const set = getDeletedFormIdsSet();
    set.add(String(id));
    localStorage.setItem(DELETED_IDS_KEY, JSON.stringify(Array.from(set)));
  } catch {}
}

function ensureSeededForms() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const deletedSet = getDeletedFormIdsSet();
    const isJlDeleted = localStorage.getItem(JL_DELETED_KEY) === "1" || deletedSet.has(JOURNEY_LOG_FORM_ID);
    const isRqstDeleted = localStorage.getItem(RQST_DELETED_KEY) === "1" || deletedSet.has(PERMIT_RQST_FORM_ID);

    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        let changed = false;
        let next = parsed
          .filter((f) => f && !deletedSet.has(String(f.id)))
          .map((f) => {
            let cur = upgradeBuiltInJourneyLogRecord(f);
            cur = upgradeBuiltInPermitRqstRecord(cur);
            if (cur && cur.docType !== "form") {
              cur = {
                ...cur,
                docType: "form",
              };
            }
            if (cur !== f) changed = true;
            return cur;
          });

        const hasJl = next.some((f) => String(f?.id) === JOURNEY_LOG_FORM_ID);
        if (!hasJl && !isJlDeleted && !deletedSet.has(JOURNEY_LOG_FORM_ID)) {
          next = [buildDefaultJourneyLogForm(), ...next];
          changed = true;
        }
        const hasRqst = next.some((f) => String(f?.id) === PERMIT_RQST_FORM_ID);
        if (!hasRqst && !isRqstDeleted && !deletedSet.has(PERMIT_RQST_FORM_ID)) {
          const insertIdx = next.findIndex((f) => String(f?.id) === JOURNEY_LOG_FORM_ID);
          const rqstForm = buildDefaultPermitRqstForm();
          if (insertIdx >= 0) {
            next = [
              ...next.slice(0, insertIdx + 1),
              rqstForm,
              ...next.slice(insertIdx + 1),
            ];
          } else {
            next = [rqstForm, ...next];
          }
          changed = true;
        }

        const hasAllowance = next.some((f) => String(f?.id) === CREW_ALLOWANCE_RECEIPT_FORM_ID);
        if (!hasAllowance && !deletedSet.has(CREW_ALLOWANCE_RECEIPT_FORM_ID)) {
          next = [...next, buildDefaultCrewAllowanceReceiptForm()];
          changed = true;
        }

        if (changed) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        }
        return next;
      }
    }
    if (!localStorage.getItem(SEEDED_KEY)) {
      const { annotatedHtml, fields } = recognizeHtmlTemplateFields(DEFAULT_HANDLING_HTML);
      const starter = [
        ...(!isJlDeleted && !deletedSet.has(JOURNEY_LOG_FORM_ID) ? [buildDefaultJourneyLogForm()] : []),
        ...(!isRqstDeleted && !deletedSet.has(PERMIT_RQST_FORM_ID) ? [buildDefaultPermitRqstForm()] : []),
        ...(!deletedSet.has(CREW_ALLOWANCE_RECEIPT_FORM_ID) ? [buildDefaultCrewAllowanceReceiptForm()] : []),
        ...(!deletedSet.has("form_ground_handling_starter") ? [{
          id: "form_ground_handling_starter",
          name: "طلب مناولة أرضية (Handling)",
          category: "Ground Ops",
          docType: "form",
          countries: [],
          format: "html",
          htmlContent: annotatedHtml,
          fields,
          attachments: [],
          showInContextMenu: true,
          notes: "نموذج تشغيلي جاهز مربوط تلقائياً ببيانات الرحلة والقطاعات والطاقم",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }] : []),
      ];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(starter));
      localStorage.setItem(SEEDED_KEY, "1");
      return starter;
    } else {
      const seededBuiltIns = [
        ...(!isJlDeleted && !deletedSet.has(JOURNEY_LOG_FORM_ID) ? [buildDefaultJourneyLogForm()] : []),
        ...(!isRqstDeleted && !deletedSet.has(PERMIT_RQST_FORM_ID) ? [buildDefaultPermitRqstForm()] : []),
      ].filter((f) => !deletedSet.has(String(f.id)));
      if (seededBuiltIns.length > 0) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seededBuiltIns));
        return seededBuiltIns;
      }
    }
  } catch (e) {
    console.warn("Operational forms storage read warning:", e);
  }
  return [];
}

function writeLocalForms(list) {
  const safe = Array.isArray(list) ? list : [];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
    localStorage.setItem(SEEDED_KEY, "1");
    window.dispatchEvent(new CustomEvent("aeroops:forms-updated", { detail: safe }));
  } catch (e) {
    console.warn("Operational forms storage write warning:", e);
  }
  return safe;
}

export async function ensureCloudReadyAttachments(
  attachments = [],
  folder = "operational-forms"
) {
  const arr = Array.isArray(attachments) ? attachments : [];
  if (arr.length === 0) return [];
  const next = [];
  for (const att of arr) {
    if (!att || typeof att !== "object") continue;
    const rawUrl = String(att.url || att.fileUrl || "").trim();
    const isDataUrl = rawUrl.startsWith("data:");
    if (isDataUrl && !att.fileId) {
      try {
        const commaIdx = rawUrl.indexOf(",");
        if (commaIdx > 0) {
          const metaPart = rawUrl.slice(5, commaIdx);
          const mimeType =
            metaPart.split(";")[0] || att.type || "application/octet-stream";
          const b64 = rawUrl.slice(commaIdx + 1);
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const fileName = att.name || att.fileName || `form_${Date.now()}.bin`;
          const fileObj = new File([bytes], fileName, { type: mimeType });
          const uploaded = await uploadFile(fileObj, folder);
          if (uploaded?.fileUrl) {
            next.push({
              ...att,
              url: uploaded.fileUrl,
              fileUrl: uploaded.fileUrl,
              viewUrl: uploaded.viewUrl || att.viewUrl || "",
              fileId: uploaded.fileId || "",
              path: uploaded.filePath || "",
              size: uploaded.size || bytes.length,
            });
            continue;
          }
        }
      } catch (e) {
        console.warn("Attachment cloud upload retry notice:", e?.message || e);
      }
    }
    next.push(att);
  }
  return next;
}

export function listOperationalFormsSync() {
  return ensureSeededForms();
}

export function getContextMenuFormsSync() {
  return ensureSeededForms().filter((f) => f && f.showInContextMenu !== false && f.name);
}

let _reconcilingFormsPromise = null;

export async function fetchOperationalForms() {
  const local = ensureSeededForms();
  try {
    const remote = await operationalFormsAPI.list();
    if (Array.isArray(remote) && remote.length > 0) {
      const localMap = new Map(local.map((l) => [String(l.id), l]));
      const remoteMap = new Map(remote.map((r) => [String(r.id), r]));
      let needsCloudPush = false;

      const healedRemote = remote.map((r) => {
        const loc = localMap.get(String(r.id));
        if (!loc) return upgradeBuiltInPermitRqstRecord(upgradeBuiltInJourneyLogRecord(r));

        const rAtts = Array.isArray(r.attachments) ? r.attachments : [];
        const lAtts = Array.isArray(loc.attachments) ? loc.attachments : [];
        const fixedAtts = rAtts.map((att, idx) => {
          if (
            (!att.url || att.url === "[Data URL - Local Only]") &&
            lAtts[idx]?.url &&
            lAtts[idx].url !== "[Data URL - Local Only]"
          ) {
            needsCloudPush = true;
            return { ...att, url: lAtts[idx].url };
          }
          return att;
        });

        const isBuiltIn =
          String(r.id) === JOURNEY_LOG_FORM_ID ||
          String(r.id) === PERMIT_RQST_FORM_ID ||
          String(r.id) === CREW_ALLOWANCE_RECEIPT_FORM_ID;
        const rTs = Date.parse(r.updatedAt || "") || 0;
        const lTs = Date.parse(loc.updatedAt || "") || 0;
        const preferLocal = lTs > rTs + 2000;
        if (preferLocal) needsCloudPush = true;

        const baseMerged = preferLocal
          ? {
              ...r,
              ...loc,
              _sheetRowId: r._sheetRowId || loc._sheetRowId,
              docType: "form",
              ...(String(r.id) === CREW_ALLOWANCE_RECEIPT_FORM_ID
                ? { isBuiltInCrewAllowance: true }
                : {}),
              attachments:
                lAtts.length > 0 ? lAtts : fixedAtts.length > 0 ? fixedAtts : rAtts,
            }
          : {
              ...loc,
              ...r,
              docType: "form",
              ...(String(r.id) === CREW_ALLOWANCE_RECEIPT_FORM_ID
                ? { isBuiltInCrewAllowance: true }
                : {}),
              countries:
                Array.isArray(r.countries) && r.countries.length > 0
                  ? r.countries
                  : Array.isArray(loc.countries)
                  ? loc.countries
                  : [],
              permitOperationType:
                r.permitOperationType || loc.permitOperationType || "BOTH",
              htmlContent: r.htmlContent || loc.htmlContent || "",
              fields:
                isBuiltIn && (!Array.isArray(r.fields) || r.fields.length === 0)
                  ? loc.fields
                  : Array.isArray(r.fields) && r.fields.length > 0
                  ? r.fields
                  : loc.fields || [],
              attachments: fixedAtts.length > 0 ? fixedAtts : lAtts,
            };
        return upgradeBuiltInPermitRqstRecord(upgradeBuiltInJourneyLogRecord(baseMerged));
      });

      const unsyncedLocal = local.filter((l) => !remoteMap.has(String(l.id)));
      const hasCustomUnsynced = unsyncedLocal.some(
        (l) => l.id !== "form_ground_handling_starter"
      );
      if (hasCustomUnsynced) needsCloudPush = true;

      const merged = [
        ...healedRemote,
        ...unsyncedLocal.filter((l) => l.id !== "form_ground_handling_starter"),
      ];

      writeLocalForms(merged);

      if (needsCloudPush && !_reconcilingFormsPromise) {
        _reconcilingFormsPromise = (async () => {
          try {
            const promoted = [];
            for (const f of merged) {
              const cloudAtts = await ensureCloudReadyAttachments(f.attachments);
              const nextForm = { ...f, attachments: cloudAtts };
              if (!remoteMap.has(String(f.id))) {
                await operationalFormsAPI.create(nextForm).catch(() => {});
              }
              promoted.push(nextForm);
            }
            writeLocalForms(promoted);
            await syncOperationalFormsCatalogSnapshot(promoted);
          } finally {
            _reconcilingFormsPromise = null;
          }
        })();
      }
      return merged;
    }

    // Remote has no forms yet: promote local forms (custom or seeded) to cloud once
    if (local.length > 0 && !_reconcilingFormsPromise) {
      _reconcilingFormsPromise = (async () => {
        try {
          const promoted = [];
          for (const f of local) {
            const cloudAtts = await ensureCloudReadyAttachments(f.attachments);
            const nextForm = { ...f, attachments: cloudAtts };
            await operationalFormsAPI.create(nextForm).catch(() => {});
            promoted.push(nextForm);
          }
          writeLocalForms(promoted);
          await syncOperationalFormsCatalogSnapshot(promoted);
        } finally {
          _reconcilingFormsPromise = null;
        }
      })();
    }
  } catch (err) {
    console.warn("OperationalForms fetch warning:", err?.message || err);
  }
  return local;
}

export async function saveOperationalForm(draft) {
  const current = ensureSeededForms();
  const isNew = !draft.id || !current.some((x) => String(x.id) === String(draft.id));
  const id = draft.id || `opform_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const docType = "form";
  const countries = Array.isArray(draft.countries)
    ? [...new Set(draft.countries.map((c) => String(c || "").trim()).filter(Boolean))]
    : [];

  const cloudAttachments = await ensureCloudReadyAttachments(
    Array.isArray(draft.attachments) ? draft.attachments : [],
    "operational-forms"
  );

  const record = {
    ...draft,
    id,
    name: String(draft.name || "").trim(),
    category: draft.category || "Operations",
    docType,
    countries,
    permitOperationType: draft.permitOperationType || "BOTH",
    format: draft.format || "html",
    htmlContent: draft.htmlContent || "",
    fields: Array.isArray(draft.fields) ? draft.fields : [],
    attachments: cloudAttachments,
    showInContextMenu: draft.showInContextMenu !== false,
    notes: draft.notes || "",
    createdAt: draft.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  if (String(id) === JOURNEY_LOG_FORM_ID) {
    try {
      localStorage.removeItem(JL_DELETED_KEY);
      localStorage.setItem(JL_ENABLED_KEY, String(record.showInContextMenu));
    } catch {}
  }
  if (String(id) === PERMIT_RQST_FORM_ID) {
    try {
      localStorage.removeItem(RQST_DELETED_KEY);
      localStorage.setItem(RQST_ENABLED_KEY, String(record.showInContextMenu));
    } catch {}
  }

  // Sync row to Google Sheets ("OperationalForms")
  try {
    if (isNew) {
      const created = await operationalFormsAPI.create(record);
      if (created?._sheetRowId) record._sheetRowId = created._sheetRowId;
    } else {
      await operationalFormsAPI.update(record.id, record);
    }
  } catch (err) {
    console.warn("OperationalForms Sheet sync warning:", err?.message || err);
  }

  const next = isNew
    ? [...current, record]
    : current.map((x) => (String(x.id) === String(draft.id) ? record : x));

  writeLocalForms(next);
  await syncOperationalFormsCatalogSnapshot(next).catch(() => {});
  return record;
}

export async function setJourneyLogFormEnabledInSettings(enabled) {
  const flag = enabled !== false;
  try {
    localStorage.setItem(JL_ENABLED_KEY, String(flag));
    if (flag) localStorage.removeItem(JL_DELETED_KEY);
  } catch {}
  const current = ensureSeededForms();
  const existing = current.find((f) => String(f?.id) === JOURNEY_LOG_FORM_ID);
  if (existing && Boolean(existing.showInContextMenu !== false) === flag) {
    return existing;
  }
  const target = existing
    ? { ...existing, showInContextMenu: flag }
    : buildDefaultJourneyLogForm(flag);
  return await saveOperationalForm(target);
}

export async function setPermitRqstFormEnabledInSettings(enabled) {
  const flag = enabled !== false;
  try {
    localStorage.setItem(RQST_ENABLED_KEY, String(flag));
    if (flag) localStorage.removeItem(RQST_DELETED_KEY);
  } catch {}
  const current = ensureSeededForms();
  const existing = current.find((f) => String(f?.id) === PERMIT_RQST_FORM_ID);
  if (existing && Boolean(existing.showInContextMenu !== false) === flag) {
    return existing;
  }
  const target = existing
    ? { ...existing, showInContextMenu: flag }
    : buildDefaultPermitRqstForm(flag);
  return await saveOperationalForm(target);
}

export async function deleteOperationalForm(id) {
  markFormIdDeleted(id);
  if (String(id) === JOURNEY_LOG_FORM_ID) {
    try {
      localStorage.setItem(JL_DELETED_KEY, "1");
    } catch {}
  }
  if (String(id) === PERMIT_RQST_FORM_ID) {
    try {
      localStorage.setItem(RQST_DELETED_KEY, "1");
    } catch {}
  }
  const current = ensureSeededForms();
  const targetForm = current.find((x) => String(x.id) === String(id));
  const extraDuplicateIds = Array.isArray(targetForm?._duplicateRowIds)
    ? targetForm._duplicateRowIds
    : [];
  const deletedSet = getDeletedFormIdsSet();
  const next = current.filter((x) => String(x.id) !== String(id) && !deletedSet.has(String(x.id)));
  writeLocalForms(next);
  try {
    await operationalFormsAPI.remove(id, extraDuplicateIds).catch(() => null);
  } catch {
    // Ignore remote error if sheet isn't created
  }
  await syncOperationalFormsCatalogSnapshot(next).catch(() => {});
  return next;
}

/* ═══════════════════════════════════════════════════════════
 * SPARE AIRCRAFT CATALOG & ROUTE COUNTRY HELPERS
 * ═══════════════════════════════════════════════════════════ */
export function getCustomSpareAircraftList() {
  try {
    const raw = localStorage.getItem(SPARE_ACFT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomSpareAircraftList(list) {
  const safe = Array.isArray(list) ? list : [];
  try {
    localStorage.setItem(SPARE_ACFT_KEY, JSON.stringify(safe));
    window.dispatchEvent(new CustomEvent("aeroops:spare-acft-updated", { detail: safe }));
  } catch {}
  appConfigAPI.set(SPARE_ACFT_REMOTE_KEY, safe).catch(() => {});
  return safe;
}

export async function hydrateSpareAircraftFromSheet() {
  try {
    const remote = await appConfigAPI.get(SPARE_ACFT_REMOTE_KEY).catch(() => null);
    if (Array.isArray(remote)) {
      localStorage.setItem(SPARE_ACFT_KEY, JSON.stringify(remote));
      window.dispatchEvent(new CustomEvent("aeroops:spare-acft-updated", { detail: remote }));
      return remote;
    }
  } catch {}
  return getCustomSpareAircraftList();
}

export function addCustomSpareAircraft(reg, type = "") {
  const cleanReg = String(reg || "").trim().toUpperCase();
  if (!cleanReg) return getCustomSpareAircraftList();
  const cleanType = String(type || "").trim().toUpperCase();
  const existing = getCustomSpareAircraftList();
  const filtered = existing.filter(
    (x) => String(x?.reg || "").trim().toUpperCase() !== cleanReg
  );
  return saveCustomSpareAircraftList([...filtered, { reg: cleanReg, type: cleanType }]);
}

export function removeCustomSpareAircraft(reg) {
  const cleanReg = String(reg || "").trim().toUpperCase();
  const next = getCustomSpareAircraftList().filter(
    (x) => String(x?.reg || "").trim().toUpperCase() !== cleanReg
  );
  return saveCustomSpareAircraftList(next);
}

export function getSpareAircraftCatalog(fleet = [], settings = {}) {
  const map = new Map();
  (fleet || []).forEach((a) => {
    const reg = String(a?.reg || "").trim().toUpperCase();
    if (!reg) return;
    map.set(reg, { reg, type: String(a?.type || "").trim(), source: "fleet" });
  });
  if (settings?.spareAircraft) {
    String(settings.spareAircraft)
      .split(/[,/\n]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .forEach((reg) => {
        if (!map.has(reg)) map.set(reg, { reg, type: "", source: "settings" });
      });
  }
  getCustomSpareAircraftList().forEach((item) => {
    const reg = String(item?.reg || "").trim().toUpperCase();
    if (!reg) return;
    if (!map.has(reg)) {
      map.set(reg, { reg, type: String(item?.type || "").trim(), source: "custom" });
    }
  });
  return Array.from(map.values());
}

export function resolveCountryNameFromIcao(icao) {
  const code = String(icao || "").trim().toUpperCase();
  if (!code) return "";
  const ap = findAirportDetails(code);
  const rawCountry = String(ap?.country || "").trim();
  if (rawCountry && !/^[A-Z]{2}$/.test(rawCountry)) {
    return rawCountry;
  }
  const mapped = getCountryFromAirport(code);
  return mapped && mapped !== code ? mapped : rawCountry || "";
}

export function extractFlightRouteCountries(flight, selectedFlights = []) {
  const list =
    Array.isArray(selectedFlights) && selectedFlights.length > 0
      ? selectedFlights
      : flight
      ? [flight]
      : [];

  const destOrdered = [];
  const allOrdered = [];
  const pushCountry = (arr, c) => {
    const clean = String(c || "").trim();
    if (!clean) return;
    if (!arr.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      arr.push(clean);
    }
  };

  list.forEach((f) => {
    if (f?.arr) {
      const c = resolveCountryNameFromIcao(f.arr);
      pushCountry(destOrdered, c);
      pushCountry(allOrdered, c);
    }
    if (Array.isArray(f?.legs)) {
      f.legs.forEach((leg) => {
        if (leg?.arr) {
          const c = resolveCountryNameFromIcao(leg.arr);
          pushCountry(destOrdered, c);
          pushCountry(allOrdered, c);
        }
        if (leg?.dep) {
          pushCountry(allOrdered, resolveCountryNameFromIcao(leg.dep));
        }
      });
    }
    if (f?.dep) {
      pushCountry(allOrdered, resolveCountryNameFromIcao(f.dep));
    }
    if (f?.altn) {
      pushCountry(allOrdered, resolveCountryNameFromIcao(f.altn));
    }
    if (f?.altn2) {
      pushCountry(allOrdered, resolveCountryNameFromIcao(f.altn2));
    }
  });

  return {
    destinationCountries: destOrdered,
    allCountries: allOrdered,
  };
}

export function parseTemplateCountries(tpl) {
  if (!tpl) return [];
  if (Array.isArray(tpl.countries) && tpl.countries.length > 0) {
    return [...new Set(tpl.countries.map((c) => String(c || "").trim()).filter(Boolean))];
  }
  if (tpl.country) {
    return [
      ...new Set(
        String(tpl.country)
          .split(/[,،/|]+/)
          .map((c) => c.trim())
          .filter(Boolean)
      ),
    ];
  }
  return [];
}

export function getCachedPermitTemplatesSync() {
  try {
    const raw = localStorage.getItem(PERMIT_TPLS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function setCachedPermitTemplatesSync(list) {
  const safe = Array.isArray(list) ? list : [];
  try {
    localStorage.setItem(PERMIT_TPLS_CACHE_KEY, JSON.stringify(safe));
    window.dispatchEvent(new CustomEvent("aeroops:permit-templates-updated", { detail: safe }));
  } catch {}
  return safe;
}

export const BUILT_IN_FORM_TITLES = {
  [JOURNEY_LOG_FORM_ID]: {
    ar: "سجل الرحلة الرسمي (LWA/FO/F03)",
    en: "Official Journey Log (LWA/FO/F03)",
  },
  [CREW_ALLOWANCE_RECEIPT_FORM_ID]: {
    ar: "إيصال علاوة سفر ومبيت طاقم جوّي",
    en: "Flight Crew Allowance Receipt",
  },
  [PERMIT_RQST_FORM_ID]: {
    ar: "طلب تصريح الطيران و PPR",
    en: "Flight Permit & PPR Request",
  },
  form_ground_handling_starter: {
    ar: "طلب مناولة أرضية",
    en: "Ground Handling Request",
  },
};

export function getLocalizedFormName(formOrObj, mode = "bi") {
  if (!formOrObj) return "";
  if (typeof formOrObj === "string") return localizeBiLabel(formOrObj, mode);
  if (formOrObj.nameAr || formOrObj.nameEn) {
    return biText(
      mode,
      formOrObj.nameAr || formOrObj.nameEn || formOrObj.name || "",
      formOrObj.nameEn || formOrObj.nameAr || formOrObj.name || ""
    );
  }
  const builtIn = BUILT_IN_FORM_TITLES[String(formOrObj.id || "")];
  if (builtIn) {
    return biText(mode, builtIn.ar, builtIn.en);
  }
  return localizeBiLabel(formOrObj.name || "", mode);
}

export function getLocalizedFormCategory(category, mode = "bi", customSectionNames = null) {
  const cat = String(category || "").trim();
  if (!cat) return "";
  const custom = customSectionNames?.[cat];
  const def = DEFAULT_FORM_SECTION_NAMES?.[cat];
  if (custom || def) {
    return biText(
      mode,
      custom?.ar || def?.ar || cat,
      custom?.en || def?.en || cat
    );
  }
  return localizeBiLabel(cat, mode);
}

