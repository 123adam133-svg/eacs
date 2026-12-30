/* ═══════════════════════════════════════════════════════════
 * SYSTEM DEPARTMENT REPORTS — تقارير المنظومة لجميع الأقسام
 * Unified Reporting Engine across:
 *   - System Overview Matrix
 *   - Flight Operations & Schedule
 *   - Commercial Sales & Charter
 *   - Fleet, CAMO & MEL Airworthiness
 *   - Crew, Roster, Standby & Leave
 *   - Training & Quality Management (CAPA)
 *   - Permits, Catering & Documents Hub
 * Supports CSV export (UTF-8 BOM) & Official PDF Print (Stamp/No-Stamp)
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo } from "react";
import {
  Layers,
  Plane,
  Briefcase,
  ShieldCheck,
  Users,
  GraduationCap,
  FileSignature,
  Search,
  Download,
  Stamp,
  FileX,
  Lock,
} from "lucide-react";
import { generateReportRefNo, printBilingualReport } from "../utils/reportPrint";
import {
  readSheetCache,
  salesAPI,
  cateringOrdersAPI,
  documentsAPI,
  qualityAuditsAPI,
} from "../api";
import { daysUntil, safeArray } from "../utils/helpers";
import { showToast } from "../utils/dialog";
import { useBiText, useLangMode } from "../contexts";

const DEPT_TABS = [
  { id: "overview", icon: Layers, ar: "ملخص المنظومة", en: "System Overview" },
  { id: "operations", icon: Plane, ar: "العمليات والجدول", en: "Operations" },
  { id: "sales", icon: Briefcase, ar: "المبيعات والعارضة", en: "Sales & Charter" },
  { id: "camoFleet", icon: ShieldCheck, ar: "الأسطول و CAMO/MEL", en: "Fleet & CAMO" },
  { id: "crewRoster", icon: Users, ar: "الأطقم والروستر", en: "Crew & Roster" },
  { id: "trainingQuality", icon: GraduationCap, ar: "التدريب والجودة", en: "Training & Quality" },
  { id: "permitsCatering", icon: FileSignature, ar: "التموين والوثائق", en: "Catering & Docs" },
];

function csvEscape(v) {
  const s = String(v ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

function downloadCSV(filename, headers, rows) {
  const csv = [
    headers.map(csvEscape).join(","),
    ...rows.map((r) => r.map(csvEscape).join(",")),
  ].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function SystemDepartmentReports({
  flights = [],
  crew = [],
  fleet = [],
  camoList = [],
  melList = [],
  roster = [],
  standby = [],
  leave = [],
  training = [],
  users = [],
  roles = [],
  fromDate = "",
  toDate = "",
  settings = {},
  canExportStamp = false,
  canExportNoStamp = false,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();
  const isRtl = langMode !== "en";
  const [dept, setDept] = useState("overview");
  const [search, setSearch] = useState("");
  const [reportRefNo, setReportRefNo] = useState(() => generateReportRefNo("overview", false));

  useEffect(() => {
    setReportRefNo(generateReportRefNo(dept, false));
  }, [dept]);

  const [salesData, setSalesData] = useState(() =>
    readSheetCache("SalesData", { trips: [], quotes: [], clients: [], contracts: [], emptyLegs: [] })
  );
  const [cateringOrders, setCateringOrders] = useState(() => readSheetCache("CateringOrders", []));
  const [documentsList, setDocumentsList] = useState(() => readSheetCache("Documents", []));
  const [qualityAudits, setQualityAudits] = useState(() => readSheetCache("QualityAudits", []));

  useEffect(() => {
    salesAPI.getSalesData().then((d) => d && setSalesData(d)).catch(() => {});
    cateringOrdersAPI.list().then((d) => Array.isArray(d) && setCateringOrders(d)).catch(() => {});
    documentsAPI.list().then((d) => Array.isArray(d) && setDocumentsList(d)).catch(() => {});
    qualityAuditsAPI.list().then((d) => Array.isArray(d) && setQualityAudits(d)).catch(() => {});
  }, []);

  const rangeFlights = useMemo(() => {
    return safeArray(flights).filter((f) => {
      if (fromDate && f.date && f.date < fromDate) return false;
      if (toDate && f.date && f.date > toDate) return false;
      return true;
    });
  }, [flights, fromDate, toDate]);

  /* ── Cross-Department Health Metrics ── */
  const metrics = useMemo(() => {
    const opsCompleted = rangeFlights.filter((f) => f.status === "completed").length;
    const opsDelayed = rangeFlights.filter((f) => f.delayCode || Number(f.delayMinutes) > 15).length;

    const trips = safeArray(salesData?.trips);
    const contracts = safeArray(salesData?.contracts);
    const salesTotal = trips.reduce((s, t) => s + (Number(t.price) || 0), 0);
    const salesPaid = contracts
      .filter((c) => c.status === "Paid")
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);

    const acServiceable = safeArray(fleet).filter((a) => a.status !== "AOG" && a.status !== "Maintenance").length;
    const openMel = safeArray(melList).filter((m) => m.status !== "Closed" && m.status !== "Rectified").length;

    const crewExpiredDocs = safeArray(crew).filter(
      (c) =>
        (c.medicalExpiry && daysUntil(c.medicalExpiry) < 0) ||
        (c.licenseExpiry && daysUntil(c.licenseExpiry) < 0) ||
        (c.passportExpiry && daysUntil(c.passportExpiry) < 0)
    ).length;

    const expiredTraining = safeArray(training).filter(
      (tr) => tr.expiryDate && daysUntil(tr.expiryDate) < 0
    ).length;
    const openAudits = safeArray(qualityAudits).filter(
      (qa) => qa.status !== "Closed" && qa.status !== "Completed"
    ).length;

    const expiredDocs = safeArray(documentsList).filter(
      (d) => d.expiryDate && daysUntil(d.expiryDate) < 0
    ).length;

    return {
      opsTotal: rangeFlights.length,
      opsCompleted,
      opsDelayed,
      salesTrips: trips.length,
      salesTotal,
      salesPaid,
      acTotal: fleet.length,
      acServiceable,
      camoCount: camoList.length,
      openMel,
      crewTotal: crew.length,
      crewExpiredDocs,
      rosterCount: roster.length,
      standbyCount: standby.length,
      leavePending: safeArray(leave).filter((l) => l.status === "Pending").length,
      trainingTotal: training.length,
      expiredTraining,
      auditsTotal: qualityAudits.length,
      openAudits,
      cateringCount: cateringOrders.length,
      docsTotal: documentsList.length,
      expiredDocs,
      usersCount: users.length,
      rolesCount: roles.length,
    };
  }, [
    rangeFlights,
    salesData,
    fleet,
    melList,
    camoList,
    crew,
    roster,
    standby,
    leave,
    training,
    qualityAudits,
    cateringOrders,
    documentsList,
    users,
    roles,
  ]);

  /* Build active table dataset per selected department */
  const activeDataset = useMemo(() => {
    const q = search.trim().toLowerCase();
    let titleEn = "System Executive Overview";
    let titleAr = "ملخص منظومة الأقسام الشامل";
    let headers = [];
    let rows = [];

    if (dept === "overview") {
      headers = [
        lbl("القسم / المنظومة", "Department"),
        lbl("إجمالي السجلات", "Total Records"),
        lbl("حالة التشغيل / الإنجاز", "Active / Completed"),
        lbl("الملاحظات والتنبيهات", "Alerts & Exceptions"),
      ];
      rows = [
        [
          lbl("العمليات وجدول الرحلات", "Flight Operations & Schedule"),
          metrics.opsTotal,
          `${metrics.opsCompleted} ${lbl("مكتملة", "completed")}`,
          `${metrics.opsDelayed} ${lbl("تأخيرات", "delayed")}`,
        ],
        [
          lbl("المبيعات والرحلات العارضة", "Commercial Sales & Charter"),
          `${metrics.salesTrips} ${lbl("طلب", "trips")}`,
          `$${metrics.salesTotal.toLocaleString()} ($${metrics.salesPaid.toLocaleString()} ${lbl("محصل", "paid")})`,
          `${safeArray(salesData?.emptyLegs).length} ${lbl("رحلات فارغة", "empty legs")}`,
        ],
        [
          lbl("الأسطول وصلاحية الطائرات CAMO", "Fleet, CAMO & MEL"),
          `${metrics.acTotal} ${lbl("طائرات", "aircraft")}`,
          `${metrics.acServiceable} ${lbl("جاهزة للطيران", "serviceable")}`,
          `${metrics.openMel} ${lbl("بنود MEL مفتوحة", "open MEL")}`,
        ],
        [
          lbl("الأطقم والروستر والاحتياطي", "Crew, Roster & Leave"),
          `${metrics.crewTotal} ${lbl("عضو طاقم", "crew")} · ${metrics.rosterCount} ${lbl("مناوبة", "shifts")}`,
          `${metrics.standbyCount} ${lbl("احتياطي", "standby")}`,
          `${metrics.crewExpiredDocs} ${lbl("وثائق طاقم منتهية", "expired crew docs")} · ${metrics.leavePending} ${lbl("إجازات معلقة", "pending leave")}`,
        ],
        [
          lbl("التدريب وإدارة الجودة (QMS)", "Training & Quality (CAPA)"),
          `${metrics.trainingTotal} ${lbl("دورة", "training")} · ${metrics.auditsTotal} ${lbl("تدقيق", "audits")}`,
          `${Math.max(0, metrics.trainingTotal - metrics.expiredTraining)} ${lbl("شهادات صالحة", "valid")}`,
          `${metrics.expiredTraining} ${lbl("تدريب منتهي", "expired")} · ${metrics.openAudits} ${lbl("ملاحظات مفتوحة", "open findings")}`,
        ],
        [
          lbl("التموين ومركز الوثائق", "Catering & Documents Hub"),
          `${metrics.cateringCount} ${lbl("تموين", "catering")} · ${metrics.docsTotal} ${lbl("وثيقة", "docs")}`,
          `${metrics.docsTotal} ${lbl("وثيقة نظامية", "documents")}`,
          `${metrics.expiredDocs} ${lbl("وثائق منتهية", "expired docs")}`,
        ],
      ];
    } else if (dept === "operations") {
      titleEn = "Operations & Schedule Report";
      titleAr = "تقرير العمليات وجدول الرحلات";
      headers = [
        lbl("رقم الرحلة", "Flight #"),
        lbl("التاريخ", "Date"),
        lbl("المسار", "Route"),
        lbl("الطائرة", "Aircraft"),
        lbl("النوع", "Type"),
        lbl("الحالة", "Status"),
        lbl("ملاحظات", "Notes"),
      ];
      rows = rangeFlights.map((f) => [
        f.flightNo || "—",
        f.date || "—",
        `${f.dep || ""} -> ${f.arr || ""}`,
        f.aircraft || "—",
        f.flightType || "Schedule",
        f.status || "scheduled",
        f.notes || "",
      ]);
    } else if (dept === "sales") {
      titleEn = "Sales & Charter Commercial Report";
      titleAr = "تقرير المبيعات والرحلات العارضة";
      headers = [
        lbl("رقم الطلب", "Trip ID"),
        lbl("العميل", "Client"),
        lbl("التصنيف", "Category"),
        lbl("المسار", "Route"),
        lbl("التاريخ", "Date"),
        lbl("الطائرة", "Aircraft"),
        lbl("القيمة (USD)", "Price (USD)"),
        lbl("الحالة", "Status"),
      ];
      rows = safeArray(salesData?.trips).map((t) => [
        t.id,
        t.client || "—",
        t.category || "Charter",
        `${t.dep || ""} -> ${t.arr || ""}`,
        t.date || "—",
        t.aircraft || "—",
        `$${(Number(t.price) || 0).toLocaleString()}`,
        t.status || "inquiry",
      ]);
    } else if (dept === "camoFleet") {
      titleEn = "Fleet, CAMO & MEL Airworthiness Report";
      titleAr = "تقرير الأسطول وصلاحية الطائرات CAMO / MEL";
      headers = [
        lbl("التسجيل", "Reg"),
        lbl("الطراز", "Type"),
        lbl("الحالة", "Status"),
        lbl("ساعات الهيكل TAH", "TAH"),
        lbl("انتهاء C of A", "C of A Expiry"),
        lbl("انتهاء التأمين", "Insurance Expiry"),
        lbl("بنود MEL المفتوحة", "Open MEL"),
      ];
      rows = safeArray(fleet).map((a) => {
        const acMelCount = safeArray(melList).filter(
          (m) => m.aircraft === a.reg && m.status !== "Closed" && m.status !== "Rectified"
        ).length;
        return [
          a.reg || "—",
          a.type || "—",
          a.status || "Active",
          a.totalHours || a.tah || "0",
          a.coaExpiry || "—",
          a.insuranceExpiry || "—",
          acMelCount,
        ];
      });
    } else if (dept === "crewRoster") {
      titleEn = "Crew, Licensing & Roster Report";
      titleAr = "تقرير الأطقم والتراخيص والمناوبات";
      headers = [
        lbl("الكود", "Emp #"),
        lbl("الاسم الكامل", "Full Name"),
        lbl("المنصب", "Role"),
        lbl("القسم", "Department"),
        lbl("القاعدة", "Base"),
        lbl("انتهاء الرخصة", "License Exp"),
        lbl("انتهاء الطبي", "Medical Exp"),
      ];
      rows = safeArray(crew).map((c) => [
        c.empNo || "—",
        c.fullName || "—",
        c.role || "—",
        c.department || c.category || "Flight Crew",
        c.base || "—",
        c.licenseExpiry || "—",
        c.medicalExpiry || "—",
      ]);
    } else if (dept === "trainingQuality") {
      titleEn = "Training & Quality (CAPA) Report";
      titleAr = "تقرير التدريب وإدارة الجودة والتدقيق";
      headers = [
        lbl("المصدر", "Source"),
        lbl("العنصر / الموظف", "Subject / Crew"),
        lbl("النوع / المعيار", "Type / Standard"),
        lbl("التاريخ / الانتهاء", "Date / Expiry"),
        lbl("الحالة", "Status"),
      ];
      rows = [
        ...safeArray(training).map((tr) => [
          lbl("التدريب", "Training"),
          tr.crewName || tr.crewId || "—",
          tr.type || "Recurrent",
          tr.expiryDate || tr.date || "—",
          tr.expiryDate && daysUntil(tr.expiryDate) < 0 ? "Expired" : "Valid",
        ]),
        ...safeArray(qualityAudits).map((qa) => [
          lbl("تدقيق الجودة", "Quality Audit"),
          qa.title || qa.department || "Audit",
          qa.standard || qa.severity || "QMS",
          qa.dueDate || qa.date || "—",
          qa.status || "Open",
        ]),
      ];
    } else if (dept === "permitsCatering") {
      titleEn = "Catering & Documents Hub Report";
      titleAr = "تقرير التموين ومركز الوثائق";
      headers = [
        lbl("القسم", "Module"),
        lbl("المرجع / العنوان", "Title / Ref"),
        lbl("الرحلة / القسم", "Flight / Dept"),
        lbl("التاريخ / الانتهاء", "Date / Expiry"),
        lbl("الحالة", "Status"),
      ];
      rows = [
        ...safeArray(cateringOrders).map((co) => [
          lbl("التموين", "Catering"),
          co.templateName || co.mealType || "Catering Order",
          `${co.flightNo || "—"} (${co.paxCount || 0} PAX)`,
          co.date || "—",
          co.status || "PENDING",
        ]),
        ...safeArray(documentsList).map((docItem) => [
          lbl("الوثائق", "Document"),
          docItem.title || docItem.name || "Document",
          docItem.department || "General",
          docItem.expiryDate || "—",
          docItem.expiryDate && daysUntil(docItem.expiryDate) < 0 ? "Expired" : "Valid",
        ]),
      ];
    }

    let bilingualColumns = [];
    if (dept === "overview") {
      bilingualColumns = [
        { ar: "القسم / المنظومة", en: "Department", align: "start" },
        { ar: "إجمالي السجلات", en: "Total Records" },
        { ar: "حالة التشغيل / الإنجاز", en: "Active / Completed" },
        { ar: "الملاحظات والتنبيهات", en: "Alerts & Exceptions" },
      ];
    } else if (dept === "operations") {
      bilingualColumns = [
        { ar: "رقم الرحلة", en: "Flight #" },
        { ar: "التاريخ", en: "Date" },
        { ar: "المسار", en: "Route" },
        { ar: "الطائرة", en: "Aircraft" },
        { ar: "النوع", en: "Type" },
        { ar: "الحالة", en: "Status" },
        { ar: "ملاحظات", en: "Notes", align: "start" },
      ];
    } else if (dept === "sales") {
      bilingualColumns = [
        { ar: "رقم الطلب", en: "Trip ID" },
        { ar: "العميل", en: "Client", align: "start" },
        { ar: "التصنيف", en: "Category" },
        { ar: "المسار", en: "Route" },
        { ar: "التاريخ", en: "Date" },
        { ar: "الطائرة", en: "Aircraft" },
        { ar: "القيمة (USD)", en: "Price (USD)" },
        { ar: "الحالة", en: "Status" },
      ];
    } else if (dept === "camoFleet") {
      bilingualColumns = [
        { ar: "التسجيل", en: "Reg" },
        { ar: "الطراز", en: "Type" },
        { ar: "الحالة", en: "Status" },
        { ar: "ساعات الهيكل TAH", en: "TAH" },
        { ar: "انتهاء C of A", en: "C of A Expiry" },
        { ar: "انتهاء التأمين", en: "Insurance Expiry" },
        { ar: "بنود MEL المفتوحة", en: "Open MEL" },
      ];
    } else if (dept === "crewRoster") {
      bilingualColumns = [
        { ar: "الكود", en: "Emp #" },
        { ar: "الاسم الكامل", en: "Full Name", align: "start" },
        { ar: "المنصب", en: "Role" },
        { ar: "القسم", en: "Department" },
        { ar: "القاعدة", en: "Base" },
        { ar: "انتهاء الرخصة", en: "License Exp" },
        { ar: "انتهاء الطبي", en: "Medical Exp" },
      ];
    } else if (dept === "trainingQuality") {
      bilingualColumns = [
        { ar: "المصدر", en: "Source" },
        { ar: "العنصر / الموظف", en: "Subject / Crew", align: "start" },
        { ar: "النوع / المعيار", en: "Type / Standard" },
        { ar: "التاريخ / الانتهاء", en: "Date / Expiry" },
        { ar: "الحالة", en: "Status" },
      ];
    } else if (dept === "permitsCatering") {
      bilingualColumns = [
        { ar: "القسم", en: "Module" },
        { ar: "المرجع / العنوان", en: "Title / Ref", align: "start" },
        { ar: "الرحلة / القسم", en: "Flight / Dept" },
        { ar: "التاريخ / الانتهاء", en: "Date / Expiry" },
        { ar: "الحالة", en: "Status" },
      ];
    }

    const filteredRows = !q
      ? rows
      : rows.filter((r) => r.some((cell) => String(cell || "").toLowerCase().includes(q)));

    return { titleEn, titleAr, headers, bilingualColumns, rows: filteredRows };
  }, [dept, search, langMode, metrics, rangeFlights, salesData, fleet, melList, crew, training, qualityAudits, cateringOrders, documentsList]);

  const exportDepartmentPDF = (withStamp) => {
    if (withStamp && !canExportStamp) return;
    if (!withStamp && !canExportNoStamp) return;
    try {
      const nextRef = printBilingualReport({
        refNo: reportRefNo,
        reportKey: dept,
        titleAr: activeDataset.titleAr,
        titleEn: activeDataset.titleEn,
        periodLabel: fromDate || toDate ? `${fromDate || "—"} → ${toDate || "—"}` : "الكل / All",
        issueDate: new Date().toISOString().slice(0, 10),
        settings,
        withStamp,
        metaPairs: [
          { ar: "القسم", en: "Department", value: `${activeDataset.titleAr} / ${activeDataset.titleEn}` },
          { ar: "إجمالي السجلات", en: "Records", value: activeDataset.rows.length },
        ],
        columns:
          activeDataset.bilingualColumns && activeDataset.bilingualColumns.length > 0
            ? activeDataset.bilingualColumns
            : activeDataset.headers.map((h) => ({ ar: h, en: h })),
        rows: activeDataset.rows,
      });
      setReportRefNo(generateReportRefNo(dept, true));
      showToast(lbl(`✅ تم تجهيز التقرير (${nextRef})`, `✅ Report ready (${nextRef})`), "success");
    } catch {
      showToast(lbl("تعذر إنشاء التقرير بصيغة PDF", "Failed to generate PDF report"), "error");
    }
  };

  return (
    <div className="space-y-4 fade-in" dir={isRtl ? "rtl" : "ltr"}>
      {/* ═══ Department Segmented Navigation ═══ */}
      <div
        className="rounded-xl border p-2.5 flex flex-wrap items-center justify-between gap-2"
        style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
      >
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg" style={{ backgroundColor: "var(--bg-app)" }}>
          {DEPT_TABS.map((dt) => {
            const Icon = dt.icon;
            const active = dept === dt.id;
            return (
              <button
                key={dt.id}
                type="button"
                onClick={() => setDept(dt.id)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-bold transition whitespace-nowrap cursor-pointer"
                style={
                  active
                    ? { background: "var(--brand-gradient)", color: "#ffffff" }
                    : { color: "var(--text-muted)" }
                }
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{lbl(dt.ar, dt.en)}</span>
              </button>
            );
          })}
        </div>

        {/* Search + CSV / PDF Actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lbl("تصفية التقرير...", "Filter report...")}
              className="ps-8 pe-3 py-1.5 rounded-lg border text-xs bg-transparent outline-none w-44"
              style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            />
          </div>

          <button
            type="button"
            onClick={() =>
              downloadCSV(
                `AeroOps_${dept}_${new Date().toISOString().slice(0, 10)}.csv`,
                activeDataset.headers,
                activeDataset.rows
              )
            }
            className="px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 hover:bg-sky-50 dark:hover:bg-sky-950/30 cursor-pointer"
            style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          >
            <Download className="w-3.5 h-3.5 text-sky-600" />
            CSV
          </button>

          <button
            type="button"
            disabled={!canExportStamp}
            onClick={() => exportDepartmentPDF(true)}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-45 cursor-pointer"
          >
            <Stamp className="w-3.5 h-3.5" />
            {lbl("PDF بالختم", "PDF Stamp")}
            {!canExportStamp && <Lock className="w-3 h-3" />}
          </button>

          <button
            type="button"
            disabled={!canExportNoStamp}
            onClick={() => exportDepartmentPDF(false)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-45 cursor-pointer"
          >
            <FileX className="w-3.5 h-3.5" />
            {lbl("PDF بدون ختم", "PDF Plain")}
            {!canExportNoStamp && <Lock className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* ═══ Quick Executive Cards when Overview is active ═══ */}
      {dept === "overview" && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            { label: lbl("الرحلات التشغيلية", "Ops Flights"), val: metrics.opsTotal, sub: `${metrics.opsCompleted} ${lbl("منفذة", "done")}`, cls: "text-sky-600 dark:text-sky-400" },
            { label: lbl("مبيعات العارضة", "Charter Sales"), val: `$${metrics.salesTotal.toLocaleString()}`, sub: `${metrics.salesTrips} ${lbl("طلب", "trips")}`, cls: "text-indigo-600 dark:text-indigo-400" },
            { label: lbl("جاهزية الأسطول", "Fleet Serviceable"), val: `${metrics.acServiceable}/${metrics.acTotal}`, sub: `${metrics.openMel} MEL`, cls: "text-emerald-600 dark:text-emerald-400" },
            { label: lbl("الأطقم والمناوبات", "Crew & Roster"), val: metrics.crewTotal, sub: `${metrics.rosterCount} ${lbl("مناوبة", "shifts")}`, cls: "text-purple-600 dark:text-purple-400" },
            { label: lbl("التدريب والجودة", "Training & Audits"), val: `${metrics.trainingTotal} / ${metrics.auditsTotal}`, sub: `${metrics.openAudits} CAPA`, cls: "text-amber-600 dark:text-amber-400" },
            { label: lbl("التصاريح والوثائق", "Permits & Docs"), val: `${metrics.permitsTotal} / ${metrics.docsTotal}`, sub: `${metrics.pendingPermits} ${lbl("معلقة", "pending")}`, cls: "text-rose-600 dark:text-rose-400" },
          ].map((c, idx) => (
            <div key={idx} className="rounded-xl border p-3" style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}>
              <div className="text-[10.5px] font-bold truncate" style={{ color: "var(--text-muted)" }}>{c.label}</div>
              <div className={`text-lg font-black font-mono tabular-nums mt-0.5 ${c.cls}`}>{c.val}</div>
              <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>{c.sub}</div>
            </div>
          ))}
        </div>
      )}

      {/* ═══ Structured Data Table ═══ */}
      <div className="rounded-xl border overflow-hidden" style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}>
        <div className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2" style={{ borderColor: "var(--border-default)" }}>
          <h3 className="text-xs sm:text-sm font-extrabold" style={{ color: "var(--text-primary)" }}>
            {lbl(activeDataset.titleAr, activeDataset.titleEn)}
          </h3>
          <div className="flex items-center gap-2 flex-wrap">
            <label className="inline-flex items-center gap-1.5 text-[11px] font-bold" style={{ color: "var(--text-muted)" }}>
              <span>{lbl("الرقم الإشاري:", "Ref. No.:")}</span>
              <input
                type="text"
                value={reportRefNo}
                onChange={(e) => setReportRefNo(e.target.value)}
                dir="ltr"
                className="px-2 py-0.5 rounded border text-[11px] font-mono font-bold w-40 bg-transparent outline-none"
                style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              />
            </label>
            <span className="text-[11px] font-mono font-bold" style={{ color: "var(--text-muted)" }}>
              {activeDataset.rows.length} {lbl("سجل", "records")}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[540px]">
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 z-10" style={{ backgroundColor: "var(--bg-app)" }}>
              <tr className="border-b text-[11px] font-bold uppercase" style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}>
                {activeDataset.headers.map((h, i) => (
                  <th key={i} className="py-2.5 px-3 text-start whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
              {activeDataset.rows.length === 0 ? (
                <tr>
                  <td colSpan={activeDataset.headers.length} className="py-10 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                    {lbl("لا توجد بيانات مطابقة للبحث أو النطاق المحدد", "No records match the current filter")}
                  </td>
                </tr>
              ) : (
                activeDataset.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="py-2 px-3 whitespace-nowrap" style={{ color: cIdx === 0 ? "var(--text-primary)" : "var(--text-muted)", fontWeight: cIdx === 0 ? 700 : 500 }}>
                        {String(cell ?? "—")}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default SystemDepartmentReports;
