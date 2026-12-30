/* ═══════════════════════════════════════════════════════════
 * SYSTEM RISK ASSESSMENT (SMS / ICAO ANNEX 19) GENERATOR
 * Dynamically synced with SYSTEM_GUIDE_VERSION, active FTL rule,
 * and live permissions schema count on every system update.
 * Exports: A4 PDF (AR / EN / AR+EN), Preview, CSV/Excel & JSON.
 * ═══════════════════════════════════════════════════════════ */
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { toDisplayImageUrl } from "../api";
import { openPreviewModal } from "./dialog";
import { getAllPermissionKeys } from "../config/permissions";
import { getActiveFtlConfig } from "./ftlConfig";
import { SYSTEM_GUIDE_VERSION, SYSTEM_GUIDE_UPDATED_AT } from "./systemGuidePdf";

const A4_W = 794;
const A4_H = 1122;

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getRiskZone(code) {
  const map = {
    "5A": "high", "5B": "high", "5C": "high", "4A": "high", "4B": "high", "3A": "high",
    "5D": "med", "5E": "med", "4C": "med", "4D": "med", "4E": "med",
    "3B": "med", "3C": "med", "3D": "med", "2A": "med", "2B": "med", "2C": "med",
    "3E": "low", "2D": "low", "2E": "low", "1A": "low", "1B": "low", "1C": "low", "1D": "low", "1E": "low",
  };
  return map[code] || "low";
}

function riskBadgeHtml(code, isAr) {
  const zone = getRiskZone(code);
  const styleMap = {
    high: { bg: "#fee2e2", fg: "#b91c1c", bd: "#ef4444", lbl: isAr ? "مرتفع" : "HIGH" },
    med: { bg: "#fef3c7", fg: "#92400e", bd: "#f59e0b", lbl: isAr ? "متوسط" : "MED" },
    low: { bg: "#dcfce7", fg: "#166534", bd: "#22c55e", lbl: isAr ? "مقبول" : "LOW" },
  };
  const s = styleMap[zone];
  return `<span style="display:inline-block;padding:2px 6px;border-radius:4px;font-size:8.5px;font-weight:800;font-family:monospace;background:${s.bg};color:${s.fg};border:1px solid ${s.bd};white-space:nowrap;">${code} · ${s.lbl}</span>`;
}

export function getSystemRiskRegister({ settings = {} } = {}) {
  const ftlCfg = getActiveFtlConfig(settings);
  const permCount = getAllPermissionKeys().length;

  return [
    {
      id: "RA-01",
      categoryAr: "إدارة الإرهاق والـ FTL",
      categoryEn: "FTL & Fatigue Mgmt",
      hazardAr: "خطأ في احتساب أقصى فترة واجب طيران (FDP) بسبب Standby أو Split Duty أو عدم التأقلم.",
      hazardEn: "Incorrect max FDP calculation during Standby, Split Duty, or non-acclimatised operations.",
      initial: "4B",
      residual: "2D",
      mitigationAr: `محرك calculateMaxFdp مدمج يدعم (${ftlCfg.standard} / EASA / FAA / CUSTOM) مع خصم Airport/Home Standby، شرط السكن للـ Split Duty (≥6س)، سقف أقصى مطلق (${ftlCfg.absoluteMaxFdpHours || 16}س)، وتحذيرات OM-A مرئية تلقائياً.`,
      mitigationEn: `Unified calculateMaxFdp engine supports (${ftlCfg.standard} / EASA / FAA / CUSTOM) with Airport/Home Standby deductions, Split Duty accommodation check (≥6h), absolute cap (${ftlCfg.absoluteMaxFdpHours || 16}h), and live OM-A warnings.`,
      ownerAr: "مدير العمليات / FTL",
      ownerEn: "Ops Director / FTL",
      reviewAr: "شهرياً / عند تحديث OM-A",
      reviewEn: "Monthly / OM-A Rev",
    },
    {
      id: "RA-02",
      categoryAr: "سجل الرحلة (Journey Log)",
      categoryEn: "Journey Log Entry",
      hazardAr: "إدخال توقيت رحلة غير منطقي أو معكوس (BLOFF/T/O/LDG/BLON) أو غير متطابق مع الزمن المجدول.",
      hazardEn: "Illogical, reversed, or duration-mismatched OOOI timings entered in Journey Log.",
      initial: "4C",
      residual: "2D",
      mitigationAr: "تحقق آلي فوري (validateJourneyLogTimings) يلوّن الحقول المخالفة بالأحمر، يعرض رسالة سبب الخطأ بالعربية والإنجليزية، ويُطلق تنبيهاً صوتياً فورياً مع منع تكرار الصوت.",
      mitigationEn: "Real-time validateJourneyLogTimings highlights invalid fields red, displays bilingual root-cause alerts, and triggers deduplicated Web Audio warning chimes.",
      ownerAr: "قائد الطائرة / العمليات",
      ownerEn: "PIC / Flight Ops",
      reviewAr: "ربع سنوي",
      reviewEn: "Quarterly",
    },
    {
      id: "RA-03",
      categoryAr: "جدولة الرحلات",
      categoryEn: "Flight Scheduling",
      hazardAr: "الخلط بين الرحلات الملغاة أو المكتملة أو الفارغة في جدول الرحلات.",
      hazardEn: "Misreading cancelled, completed, or unlogged flights on the Schedule Board.",
      initial: "3B",
      residual: "1D",
      mitigationAr: "نقطة حالة Journey Log واضحة بجانب كل رحلة: أحمر (ملغاة)، أخضر (مكتمل السجل)، أبيض (لم يُدخل بعد) مع تلميح وصفي.",
      mitigationEn: "Color-coded Journey Log indicator dot: Red (Cancelled), Green (JL Completed), White (Pending entry) with descriptive tooltip.",
      ownerAr: "قسم الجدولة والترحيل",
      ownerEn: "Dispatch & Scheduling",
      reviewAr: "ربع سنوي",
      reviewEn: "Quarterly",
    },
    {
      id: "RA-04",
      categoryAr: "الصلاحيات والأمن السيبراني",
      categoryEn: "RBAC & Cybersecurity",
      hazardAr: "وصول مستخدم غير مصرح له إلى تعديل سجلات حساسة أو بيانات الرحلات السابقة.",
      hazardEn: "Unauthorized privilege escalation or modification of historical operational records.",
      initial: "4B",
      residual: "2E",
      mitigationAr: `مصفوفة صلاحيات موحّدة (${permCount} صلاحية) تُدار حصرياً من الأدوار، سجل دخول وتدقيق أمني، قفل المسح الكامل للمدير الرئيسي فقط، وحفظ سجل تاريخ التحديثات (Update History) للمدير المصرح.`,
      mitigationEn: `Unified Roles-only RBAC (${permCount} permissions), Login & Audit Logs, Primary-Admin-only double-confirmed wipe, and permission-gated Update History tracking.`,
      ownerAr: "أمن المعلومات / الإدارة",
      ownerEn: "IT Security / Admin",
      reviewAr: "شهرياً",
      reviewEn: "Monthly",
    },
    {
      id: "RA-05",
      categoryAr: "الخدمات الأرضية والمناولة",
      categoryEn: "Ground Handling Ops",
      hazardAr: "تأخر تنسيق خدمات الوقود/السلالم/GPU أو عرض رحلات قديمة على شاشة المشرفين.",
      hazardEn: "Delayed ground service coordination or cluttering live turnaround view with historical flights.",
      initial: "3C",
      residual: "2D",
      mitigationAr: "لوحة هاندلنج حديثة تعرض الرحلات الحية فقط للمستخدمين، مع أرشيف وتعديل وطباعة وسجل تحديثات للمسؤولين، ومحاكاة 3D/2D تعرض شعار الشركة وتسجيل الطائرة وآخر حالة مجمعة للمعدات.",
      mitigationEn: "Handling Dashboard isolates live flights for standard users while providing managers History/Edit/Print archives, plus 3D/2D simulation showing company logo, tail reg & combined live GSE state.",
      ownerAr: "مدير الخدمات الأرضية",
      ownerEn: "Ground Services Mgr",
      reviewAr: "ربع سنوي",
      reviewEn: "Quarterly",
    },
    {
      id: "RA-06",
      categoryAr: "التنبيهات الصوتية والإشعارات",
      categoryEn: "Alerts & Notifications",
      hazardAr: "فوات تنبيه تشغيلي أو تعديل رحلة بسبب كتم الصوت أو عدم فك قفل الصوت في المتصفح.",
      hazardEn: "Missed operational alerts due to muted/suspended browser audio or global notification misconfiguration.",
      initial: "3B",
      residual: "2D",
      mitigationAr: "فك قفل Web Audio تلقائياً مع تفاعل المستخدم على الهاتف والدسكتوب، مستوى افتراضي واضح (70%)، منع تداخل الأصوات، ربط الإشعارات والتوست بالتنبيهات الصوتية، وصلاحية settings.sounds_global.",
      mitigationEn: "Persistent Web Audio unlock on mobile/desktop interaction, 70% default volume, deduplication guard, toast/alarm chimes across all sections, and settings.sounds_global RBAC control.",
      ownerAr: "العمليات / الدعم الفني",
      ownerEn: "Flight Ops / IT",
      reviewAr: "عند كل تحديث",
      reviewEn: "Every Release",
    },
    {
      id: "RA-07",
      categoryAr: "سلامة البيانات والنسخ الاحتياطي",
      categoryEn: "Data Loss & Backup",
      hazardAr: "حذف عرضي للبيانات أو فقدان السجلات التشغيلية عند التحديث.",
      hazardEn: "Accidental data deletion or operational record loss during maintenance/resets.",
      initial: "5C",
      residual: "2E",
      mitigationAr: "تأكيدان مستقلان لمسح النظام مع كتابة عبارة DELETE ALL، خيار الإبقاء على حساب المدير والإعدادات، تصدير JSON/CSV كامل أو حسب القسم، ومزامنة سحابية متعددة الطبقات.",
      mitigationEn: "2-step confirmation with typed DELETE ALL phrase, keep-admin/settings safeguards, full or per-section JSON/CSV export, and multi-tier cloud persistence.",
      ownerAr: "المدير الرئيسي / IT",
      ownerEn: "Primary Admin / IT",
      reviewAr: "أسبوعياً (نسخ احتياطي)",
      reviewEn: "Weekly Backup",
    },
    {
      id: "RA-08",
      categoryAr: "تتبع التعديلات والمراجع",
      categoryEn: "Change Traceability",
      hazardAr: "تعديل بيانات الطاقم أو الطائرات أو الأدلة بدون معرفة من قام بالتعديل أو متى.",
      hazardEn: "Untraced modifications to crew, aircraft, user accounts, or controlled manuals.",
      initial: "3C",
      residual: "1D",
      mitigationAr: "زر سجل التحديثات (History) يوثّق الحقل المعدّل، القيمة القديمة والجديدة، اسم المستخدم، والطابع الزمني في أقسام الرحلات والطاقم والطائرات والمستخدمين والأدلة والمناولة.",
      mitigationEn: "Update History audit drawer logs changed field, before/after diff, user identity, and timestamp across Flights, Crew, Fleet, Users, Manuals, and Handling.",
      ownerAr: "مدير الجودة والامتثال",
      ownerEn: "Quality & Compliance",
      reviewAr: "ربع سنوي",
      reviewEn: "Quarterly",
    },
    {
      id: "RA-09",
      categoryAr: "المصادقة والخصوصية",
      categoryEn: "Auth & Privacy",
      hazardAr: "تسرب رسائل النظام الخاصة لمستخدمين غير معنيين أو ضعف حماية الدخول.",
      hazardEn: "Misrouted internal system messages or weak client-side credential hygiene.",
      initial: "3C",
      residual: "1D",
      mitigationAr: "توجيه رسائل النظام للمستخدم المعني فقط، دخول بالبصمة WebAuthn على الهاتف، عدم حفظ مفاتيح أو كلمات مرور حساسة في التخزين المحلي، وترويسات أمنية مشددة.",
      mitigationEn: "Direct recipient-only system messaging, mobile WebAuthn biometric login, strict exclusion of secrets from client storage, and hardened HTTP security headers.",
      ownerAr: "أمن المعلومات",
      ownerEn: "IT Security",
      reviewAr: "نصف سنوي",
      reviewEn: "Semi-Annual",
    },
    {
      id: "RA-10",
      categoryAr: "العمل دون إنترنت والمزامنة",
      categoryEn: "Offline & Sync",
      hazardAr: "انقطاع الشبكة أثناء رفع صور TFL/JL أو تحديثات الرحلات في المطار.",
      hazardEn: "Network drops while uploading TFL/JL photos or submitting ramp/log updates.",
      initial: "3C",
      residual: "2D",
      mitigationAr: "ذاكرة تخزين محلية مؤقتة للإقلاع الفوري مع آلية حماية من الكتابة فوق بيانات أحدث (Mutation Guard) ومؤشر مزامنة واضح وبديل كاميرا الهاتف الأصلي.",
      mitigationEn: "Local cache hydration with Mutation Guard against stale overwrites, clear sync state, and native mobile camera fallback.",
      ownerAr: "الدعم الفني / الطاقم",
      ownerEn: "IT Support / Crew",
      reviewAr: "ربع سنوي",
      reviewEn: "Quarterly",
    },
    {
      id: "RA-11",
      categoryAr: "حوكمة الوثائق والأدلة",
      categoryEn: "Manuals & Doc Control",
      hazardAr: "الاعتماد على نسخة قديمة من دليل النظام أو لائحة FTL بعد تحديث المنظومة.",
      hazardEn: "Operating on outdated System Guide or FTL reference documentation after app releases.",
      initial: "3C",
      residual: "1D",
      mitigationAr: `تحديث تلقائي متزامن لرقم الإصدار (${SYSTEM_GUIDE_VERSION} · ${SYSTEM_GUIDE_UPDATED_AT}) في دليل النظام وتقرير تقييم المخاطر وقائمة التحديثات ومزامنة الصلاحيات غير التدميرية.`,
      mitigationEn: `Synchronized release version (${SYSTEM_GUIDE_VERSION} · ${SYSTEM_GUIDE_UPDATED_AT}) automatically embedded in System Guide PDF, Risk Assessment, changelog & non-destructive schema sync.`,
      ownerAr: "مسؤول الوثائق / الجودة",
      ownerEn: "Doc Control / QMS",
      reviewAr: "عند كل إصدار",
      reviewEn: "Every Release",
    },
    {
      id: "RA-12",
      categoryAr: "التواصل التشغيلي وتعدد اللغات",
      categoryEn: "Multi-Language & Comms",
      hazardAr: "سوء فهم تعليمات تشغيلية بسبب اختلاف اللغة أو ظهور رموز غير مفهومة.",
      hazardEn: "Operational miscommunication caused by inconsistent UI language or reversed translation strings.",
      initial: "3D",
      residual: "1E",
      mitigationAr: "توحيد نظام اللغة (AR / EN / AR+EN) على كامل المنظومة بما فيها الجودة والتدريب والنماذج والأدلة وتقارير الفورم والـ GenDec.",
      mitigationEn: "Global language mode (AR / EN / AR+EN) strictly enforced across Quality, Training, Manuals, Journey Log, Forms, and GenDec outputs.",
      ownerAr: "مدير العمليات",
      ownerEn: "Flight Ops Mgr",
      reviewAr: "ربع سنوي",
      reviewEn: "Quarterly",
    },
  ];
}

function buildMatrixHtml(isAr) {
  const rows = [
    { sev: "5", label: isAr ? "كارثي (5)" : "Catastrophic (5)", cells: ["5A", "5B", "5C", "5D", "5E"] },
    { sev: "4", label: isAr ? "خطير (4)" : "Hazardous (4)", cells: ["4A", "4B", "4C", "4D", "4E"] },
    { sev: "3", label: isAr ? "كبير (3)" : "Major (3)", cells: ["3A", "3B", "3C", "3D", "3E"] },
    { sev: "2", label: isAr ? "ثانوي (2)" : "Minor (2)", cells: ["2A", "2B", "2C", "2D", "2E"] },
    { sev: "1", label: isAr ? "ضئيل (1)" : "Negligible (1)", cells: ["1A", "1B", "1C", "1D", "1E"] },
  ];
  const colorMap = {
    high: "#ef4444",
    med: "#f59e0b",
    low: "#22c55e",
  };
  return `
    <table style="width:100%;border-collapse:collapse;font-size:8.8px;text-align:center;">
      <thead>
        <tr>
          <th style="border:1px solid #cbd5e1;background:#0f172a;color:#fff;padding:4px 6px;width:120px;">${isAr ? "الشدة \\ الاحتمالية" : "Severity \\ Prob"}</th>
          <th style="border:1px solid #cbd5e1;background:#1e293b;color:#fff;padding:4px;">${isAr ? "متكرر (A)" : "Frequent (A)"}</th>
          <th style="border:1px solid #cbd5e1;background:#1e293b;color:#fff;padding:4px;">${isAr ? "عرضي (B)" : "Occasional (B)"}</th>
          <th style="border:1px solid #cbd5e1;background:#1e293b;color:#fff;padding:4px;">${isAr ? "نادر (C)" : "Remote (C)"}</th>
          <th style="border:1px solid #cbd5e1;background:#1e293b;color:#fff;padding:4px;">${isAr ? "غير محتمل (D)" : "Improbable (D)"}</th>
          <th style="border:1px solid #cbd5e1;background:#1e293b;color:#fff;padding:4px;">${isAr ? "مستبعد جداً (E)" : "Extremely Imp. (E)"}</th>
        </tr>
      </thead>
      <tbody>
        ${rows
          .map(
            (r) => `
          <tr>
            <td style="border:1px solid #cbd5e1;background:#f1f5f9;font-weight:800;color:#0f172a;padding:4px 6px;">${r.label}</td>
            ${r.cells
              .map((code) => {
                const zone = getRiskZone(code);
                return `<td style="border:1px solid #ffffff;background:${colorMap[zone]};color:#ffffff;font-family:monospace;font-weight:900;padding:4px;">${code}</td>`;
              })
              .join("")}
          </tr>`
          )
          .join("")}
      </tbody>
    </table>
  `;
}

function buildSingleLangRiskHtml({ settings = {}, lang = "ar", pageOffset = 0, totalPagesAll = 3 }) {
  const isAr = lang !== "en";
  const dir = isAr ? "rtl" : "ltr";
  const companyName =
    (isAr ? settings.companyNameAr : settings.companyName) ||
    settings.companyName ||
    settings.companyNameAr ||
    "AeroOps Flight Operations";
  const operatorCode = (settings.operatorCode || "AERO").toUpperCase();
  const logoUrl = toDisplayImageUrl(settings.logo);
  const ftlCfg = getActiveFtlConfig(settings);
  const generatedAt = new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC";
  const docRef = `${operatorCode}-SMS-RA-${SYSTEM_GUIDE_VERSION}`;
  const hazards = getSystemRiskRegister({ settings });

  const highInit = hazards.filter((h) => getRiskZone(h.initial) === "high").length;
  const medInit = hazards.filter((h) => getRiskZone(h.initial) === "med").length;
  const lowRes = hazards.filter((h) => getRiskZone(h.residual) === "low").length;

  const pageShell = (inner) => `
    <div data-ra-page="1" dir="${dir}" style="width:${A4_W}px;height:${A4_H}px;background:#ffffff;color:#0f172a;padding:28px 30px;box-sizing:border-box;display:flex;flex-direction:column;font-family:'Tajawal','Cairo','Segoe UI',Tahoma,Arial,sans-serif;overflow:hidden;">
      ${inner}
    </div>
  `;

  const header = (p, title) => `
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #dc2626;padding-bottom:8px;margin-bottom:12px;">
      <div style="display:flex;align-items:center;gap:9px;">
        <div style="background:#0f172a;color:#fff;font-family:monospace;font-weight:900;font-size:11px;padding:4px 9px;border-radius:5px;">${escapeHtml(operatorCode)}</div>
        <div>
          <div style="font-size:12px;font-weight:800;color:#0f172a;">${escapeHtml(companyName)}</div>
          <div style="font-size:9px;color:#64748b;font-family:monospace;">${escapeHtml(docRef)} · ICAO Annex 19 SMS</div>
        </div>
      </div>
      <div style="text-align:end;">
        <div style="font-size:11.5px;font-weight:800;color:#b91c1c;">${escapeHtml(title)}</div>
        <div style="font-size:9px;color:#64748b;font-family:monospace;">${SYSTEM_GUIDE_VERSION} · Page ${pageOffset + p} / ${totalPagesAll}</div>
      </div>
    </div>
  `;

  const footer = `
    <div style="margin-top:auto;padding-top:8px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;font-size:8.5px;color:#64748b;">
      <span>${escapeHtml(docRef)} — System Risk Assessment (Updated ${SYSTEM_GUIDE_UPDATED_AT})</span>
      <span style="font-family:monospace;">${escapeHtml(companyName)} · ${escapeHtml(generatedAt)}</span>
    </div>
  `;

  const renderHazardRows = (list) =>
    list
      .map(
        (h) => `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:6px 5px;font-family:monospace;font-weight:900;font-size:9px;text-align:center;background:#f8fafc;">${h.id}</td>
        <td style="border:1px solid #cbd5e1;padding:6px 7px;font-size:9px;vertical-align:top;">
          <div style="font-weight:800;color:#0f172a;margin-bottom:2px;">${escapeHtml(isAr ? h.categoryAr : h.categoryEn)}</div>
          <div style="color:#334155;line-height:1.38;">${escapeHtml(isAr ? h.hazardAr : h.hazardEn)}</div>
        </td>
        <td style="border:1px solid #cbd5e1;padding:6px 4px;text-align:center;vertical-align:middle;">${riskBadgeHtml(h.initial, isAr)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px 7px;font-size:8.8px;color:#1e293b;line-height:1.38;vertical-align:top;">${escapeHtml(isAr ? h.mitigationAr : h.mitigationEn)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px 4px;text-align:center;vertical-align:middle;">${riskBadgeHtml(h.residual, isAr)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px 5px;font-size:8.2px;color:#475569;text-align:center;vertical-align:middle;">
          <div style="font-weight:700;color:#0f172a;">${escapeHtml(isAr ? h.ownerAr : h.ownerEn)}</div>
          <div style="margin-top:2px;">${escapeHtml(isAr ? h.reviewAr : h.reviewEn)}</div>
        </td>
      </tr>`
      )
      .join("");

  const tableHead = `
    <thead>
      <tr style="background:#0f172a;color:#ffffff;font-size:8.8px;">
        <th style="border:1px solid #0f172a;padding:6px 4px;width:48px;">ID</th>
        <th style="border:1px solid #0f172a;padding:6px 7px;width:195px;">${isAr ? "الفئة والخطر التشغيلي" : "Category & Hazard"}</th>
        <th style="border:1px solid #0f172a;padding:6px 4px;width:72px;">${isAr ? "الأولي" : "Initial"}</th>
        <th style="border:1px solid #0f172a;padding:6px 7px;">${isAr ? "الضوابط وإجراءات التخفيف المفعّلة بالنظام" : "Implemented Mitigations & Controls"}</th>
        <th style="border:1px solid #0f172a;padding:6px 4px;width:72px;">${isAr ? "المتبقي" : "Residual"}</th>
        <th style="border:1px solid #0f172a;padding:6px 5px;width:90px;">${isAr ? "المالك / المراجعة" : "Owner / Review"}</th>
      </tr>
    </thead>
  `;

  // Page 1: Cover, Scope, Summary KPIs, 5x5 Matrix + Hazards 1..3
  const page1 = pageShell(`
    <div style="background:linear-gradient(135deg,#450a0a 0%,#991b1b 55%,#0f172a 100%);color:#fff;border-radius:12px;padding:18px 22px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;gap:14px;">
      <div style="flex:1;">
        <div style="display:inline-block;background:rgba(255,255,255,0.16);border:1px solid rgba(255,255,255,0.3);padding:2px 9px;border-radius:4px;font-size:9px;font-weight:700;letter-spacing:1px;margin-bottom:6px;">
          SMS RISK ASSESSMENT · ${escapeHtml(docRef)} · ${SYSTEM_GUIDE_UPDATED_AT}
        </div>
        <h1 style="margin:0 0 5px 0;font-size:19px;font-weight:900;line-height:1.25;">
          ${isAr ? "تقييم مخاطر منظومة العمليات الجوية (System Risk Assessment)" : "AeroOps Flight Operations — System Risk Assessment (SMS)"}
        </h1>
        <p style="margin:0;font-size:10px;color:#fee2e2;line-height:1.4;">
          ${isAr ? "وثيقة رسمية محدّثة تلقائياً مع كل إصدار لتقييم مخاطر محرك FTL، سجل الرحلة، الصلاحيات، المناولة، التنبيهات الصوتية، النسخ الاحتياطي، وأمن البيانات وفق ICAO Annex 19." : "Auto-synced official risk register assessing FTL engine, Journey Log, RBAC permissions, Ground Handling, alerts, backups, and data governance per ICAO Annex 19."}
        </p>
      </div>
      <div style="width:74px;height:74px;background:#fff;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:5px;flex-shrink:0;">
        ${logoUrl ? `<img src="${escapeHtml(logoUrl)}" crossorigin="anonymous" style="max-width:58px;max-height:46px;object-fit:contain;" />` : `<div style="font-family:monospace;font-size:15px;font-weight:900;color:#991b1b;">${escapeHtml(operatorCode)}</div>`}
        <div style="font-size:8px;font-weight:800;color:#0f172a;font-family:monospace;margin-top:2px;">${SYSTEM_GUIDE_VERSION}</div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:11px;text-align:center;">
      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:8px;">
        <div style="font-family:monospace;font-size:16px;font-weight:900;color:#0f172a;">${hazards.length}</div>
        <div style="font-size:9px;font-weight:700;color:#475569;">${isAr ? "إجمالي المخاطر" : "Total Hazards"}</div>
      </div>
      <div style="background:#fef2f2;border:1px solid #fca5a5;border-radius:8px;padding:8px;">
        <div style="font-family:monospace;font-size:16px;font-weight:900;color:#b91c1c;">${highInit} / ${medInit}</div>
        <div style="font-size:9px;font-weight:700;color:#991b1b;">${isAr ? "أولي (مرتفع / متوسط)" : "Initial (High / Med)"}</div>
      </div>
      <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:8px;padding:8px;">
        <div style="font-family:monospace;font-size:16px;font-weight:900;color:#15803d;">${lowRes} / ${hazards.length}</div>
        <div style="font-size:9px;font-weight:700;color:#166534;">${isAr ? "متبقي مقبول (LOW)" : "Residual Acceptable"}</div>
      </div>
      <div style="background:#eff6ff;border:1px solid #93c5fd;border-radius:8px;padding:8px;">
        <div style="font-family:monospace;font-size:14px;font-weight:900;color:#0369a1;">${escapeHtml(ftlCfg.standard)}</div>
        <div style="font-size:9px;font-weight:700;color:#075985;">${isAr ? "معيار FTL النشط" : "Active FTL Std"}</div>
      </div>
    </div>

    <div style="font-size:11px;font-weight:800;color:#0f172a;margin-bottom:5px;">
      ${isAr ? "مصفوفة تقييم المخاطر المعتمدة (ICAO 5×5 Risk Matrix)" : "ICAO 5×5 Risk Assessment Matrix"}
    </div>
    <div style="margin-bottom:12px;">${buildMatrixHtml(isAr)}</div>

    <div style="font-size:11px;font-weight:800;color:#0f172a;margin-bottom:5px;">
      ${isAr ? "سجل المخاطر وإجراءات التخفيف — الجزء الأول (RA-01 إلى RA-04)" : "Hazard Register & Mitigations — Part 1 (RA-01 to RA-04)"}
    </div>
    <table style="width:100%;border-collapse:collapse;">
      ${tableHead}
      <tbody>${renderHazardRows(hazards.slice(0, 4))}</tbody>
    </table>
    ${footer}
  `);

  // Page 2: Hazards 5..10
  const page2 = pageShell(`
    ${header(2, isAr ? "سجل المخاطر — الجزء الثاني" : "Hazard Register — Part 2")}
    <table style="width:100%;border-collapse:collapse;margin-bottom:12px;">
      ${tableHead}
      <tbody>${renderHazardRows(hazards.slice(4, 10))}</tbody>
    </table>
    <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:9px;padding:10px 12px;font-size:9.3px;line-height:1.5;color:#334155;">
      <strong style="color:#0f172a;">${isAr ? "منهجية التحديث التلقائي لتقييم المخاطر:" : "Automatic Update Methodology:"}</strong>
      ${isAr
        ? ` يُعاد توليد هذا التقييم تلقائياً بناءً على الإصدار الحي (${SYSTEM_GUIDE_VERSION})، عدد الصلاحيات النشطة (${getAllPermissionKeys().length})، ولائحة FTL المعتمدة حالياً (${ftlCfg.standard} · سقف أقصى ${ftlCfg.absoluteMaxFdpHours || 16}س). يُنصح بتحميل نسخة PDF بعد كل تحديث رئيسي وإرفاقها بملف إدارة السلامة (SMS).`
        : ` This assessment dynamically binds to the live release (${SYSTEM_GUIDE_VERSION}), active permissions schema (${getAllPermissionKeys().length} keys), and configured FTL standard (${ftlCfg.standard} · absolute cap ${ftlCfg.absoluteMaxFdpHours || 16}h). Download and archive after every major update inside your SMS binder.`}
    </div>
    ${footer}
  `);

  // Page 3: Hazards 11..12 + Regulatory References + Sign-off Block
  const page3 = pageShell(`
    ${header(3, isAr ? "سجل المخاطر، المراجع والاعتماد" : "Hazard Register, References & Sign-Off")}
    <table style="width:100%;border-collapse:collapse;margin-bottom:14px;">
      ${tableHead}
      <tbody>${renderHazardRows(hazards.slice(10))}</tbody>
    </table>

    <div style="background:#f0f9ff;border:1px solid #7dd3fc;border-radius:9px;padding:11px 13px;margin-bottom:14px;">
      <div style="font-size:11px;font-weight:800;color:#0369a1;margin-bottom:6px;">
        ${isAr ? "المراجع التنظيمية والمعيارية المعتمدة" : "Applicable Regulatory & Standards References"}
      </div>
      <ul style="margin:0;padding:0;list-style:none;font-size:9.4px;color:#0f172a;line-height:1.55;">
        <li>• <b>ICAO Annex 19</b> — Safety Management Systems (SMS Framework & Risk Matrix)</li>
        <li>• <b>ICAO Annex 6 Part I</b> — Operation of Aircraft (Attachment A: Fatigue & FTL)</li>
        <li>• <b>EASA Reg. (EU) 965/2012 ORO.FTL</b> — FDP, Standby, Split Duty & Acclimatisation</li>
        <li>• <b>FAA 14 CFR Part 117</b> — Flightcrew Member Duty & Rest Requirements (Table B / RAP)</li>
        <li>• <b>Operator OM-A Ch. 7</b> — Company Custom FTL Policy & Reporting Procedures</li>
      </ul>
    </div>

    <div style="border:1px solid #cbd5e1;border-radius:10px;padding:13px;">
      <div style="font-size:11px;font-weight:800;color:#0f172a;margin-bottom:10px;">
        ${isAr ? "اعتماد إدارة السلامة والعمليات (SMS Approval Sign-Off)" : "Management & SMS Approval Sign-Off"}
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;">
        ${[
          { rAr: "مدير السلامة (Safety Manager)", rEn: "Safety Manager" },
          { rAr: "مدير العمليات (Ops Director)", rEn: "Director of Flight Ops" },
          { rAr: "المدير المساءل (Accountable Mgr)", rEn: "Accountable Manager" },
        ]
          .map(
            (s) => `
          <div style="border:1px solid #cbd5e1;border-radius:8px;padding:9px;background:#f8fafc;">
            <div style="font-size:9.2px;font-weight:800;color:#0f172a;margin-bottom:26px;">${isAr ? s.rAr : s.rEn}</div>
            <div style="border-top:1px dashed #94a3b8;padding-top:4px;font-size:8.3px;color:#64748b;display:flex;justify-content:space-between;">
              <span>${isAr ? "التوقيع" : "Signature"}</span>
              <span>${isAr ? "التاريخ" : "Date"}</span>
            </div>
          </div>`
          )
          .join("")}
      </div>
    </div>
    ${footer}
  `);

  return [page1, page2, page3].join("");
}

export async function generateRiskAssessmentPdf({
  settings = {},
  lang = "ar",
  mode = "download",
} = {}) {
  const normalizedLang = lang === "en" ? "en" : lang === "bi" ? "bi" : "ar";
  const operatorCode = (settings?.operatorCode || "AeroOps").toUpperCase();
  const suffix = normalizedLang === "bi" ? "AR_EN" : normalizedLang.toUpperCase();
  const fileName = `${operatorCode}_System_Risk_Assessment_${SYSTEM_GUIDE_VERSION}_${suffix}_${new Date()
    .toISOString()
    .slice(0, 10)}.pdf`;

  const container = document.createElement("div");
  container.style.cssText = [
    "position:fixed",
    "left:-99999px",
    "top:0",
    `width:${A4_W}px`,
    "background:#ffffff",
    "color:#0f172a",
    "z-index:-1",
    "pointer-events:none",
  ].join(";");

  container.innerHTML =
    normalizedLang === "bi"
      ? buildSingleLangRiskHtml({ settings, lang: "ar", pageOffset: 0, totalPagesAll: 6 }) +
        buildSingleLangRiskHtml({ settings, lang: "en", pageOffset: 3, totalPagesAll: 6 })
      : buildSingleLangRiskHtml({ settings, lang: normalizedLang, pageOffset: 0, totalPagesAll: 3 });

  document.body.appendChild(container);
  try {
    await new Promise((resolve) => setTimeout(resolve, 180));
    const pages = Array.from(container.querySelectorAll("[data-ra-page]"));
    const pdf = new jsPDF({ orientation: "p", unit: "mm", format: "a4" });
    const pw = pdf.internal.pageSize.getWidth();
    const ph = pdf.internal.pageSize.getHeight();

    for (let i = 0; i < pages.length; i++) {
      const canvas = await html2canvas(pages[i], {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: "#ffffff",
        logging: false,
        width: A4_W,
        height: A4_H,
        onclone: (clonedDoc) => {
          clonedDoc
            .querySelectorAll('style, link[rel="stylesheet"]')
            .forEach((node) => node.remove());
        },
      });
      const imgData = canvas.toDataURL("image/jpeg", 0.94);
      if (i > 0) pdf.addPage();
      pdf.addImage(imgData, "JPEG", 0, 0, pw, ph);
    }

    if (mode === "preview") {
      const blobUrl = URL.createObjectURL(pdf.output("blob"));
      openPreviewModal({
        title:
          normalizedLang === "en"
            ? `System Risk Assessment ${SYSTEM_GUIDE_VERSION} (PDF)`
            : `تقييم مخاطر المنظومة ${SYSTEM_GUIDE_VERSION} (PDF)`,
        blobUrl,
        fileName,
      });
      return { ok: true, fileName, blobUrl };
    }

    pdf.save(fileName);
    return { ok: true, fileName };
  } finally {
    if (container.parentNode) container.parentNode.removeChild(container);
  }
}

export function exportRiskAssessmentCsv({ settings = {} } = {}) {
  const operatorCode = (settings?.operatorCode || "AeroOps").toUpperCase();
  const rows = getSystemRiskRegister({ settings });
  const headers = [
    "ID",
    "Version",
    "Category (AR)",
    "Category (EN)",
    "Hazard (AR)",
    "Hazard (EN)",
    "Initial Risk",
    "Mitigations (AR)",
    "Mitigations (EN)",
    "Residual Risk",
    "Owner",
    "Review Cycle",
  ];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    headers.map(esc).join(","),
    ...rows.map((r) =>
      [
        r.id,
        SYSTEM_GUIDE_VERSION,
        r.categoryAr,
        r.categoryEn,
        r.hazardAr,
        r.hazardEn,
        r.initial,
        r.mitigationAr,
        r.mitigationEn,
        r.residual,
        `${r.ownerAr} / ${r.ownerEn}`,
        `${r.reviewAr} / ${r.reviewEn}`,
      ]
        .map(esc)
        .join(",")
    ),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${operatorCode}_System_Risk_Assessment_${SYSTEM_GUIDE_VERSION}_${new Date()
    .toISOString()
    .slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
