/* ═══════════════════════════════════════════════════════════
 * AEROOPS AUTONOMOUS SYSTEM AI ENGINE (محرك الذكاء الاصطناعي الذاتي للمنظومة)
 * محرك ذكي مجاني 100% يعمل محلياً وداخلياً داخل المنظومة بدون أي قيود أو حصص استهلاك
 * يفهم الأوامر باللغة العربية والإنجليزية، يحلل ويصمم النماذج التشغيلية،
 * يعدل التصميم والهوية البصرية وأكواد CSS، ويبرمج اللوحات والقوائم بدون توقف
 * ═══════════════════════════════════════════════════════════ */

export const THEME_KEYWORDS = [
  { match: /(كحلي|ذهب|ذهبي|ملكي|navy|gold|royal|vip)/i, id: "navyGold", nameAr: "الملكي VIP — كحلي وذهب فاخر", preview: "#d4af37" },
  { match: /(أزرق|سماوي|تجاري|sky|aero\s*blue|airline)/i, id: "aeroBlue", nameAr: "أزرق الطيران التجاري (Aero Sky)", preview: "#0284c7" },
  { match: /(أخضر|زمرد|بيئي|emerald|green)/i, id: "emeraldHorizon", nameAr: "أخضر زمردي استراتيجي (Emerald)", preview: "#059669" },
  { match: /(أحمر|قرمزي|وطني|crimson|flagship|red)/i, id: "crimsonFlagship", nameAr: "أحمر قرمزي نخبوي (Flagship Red)", preview: "#dc2626" },
  { match: /(رمادي|تكتيكي|شحن|slate|stealth|tactical)/i, id: "slateStealth", nameAr: "رمادي تكتيكي احترافي (Stealth Slate)", preview: "#475569" },
  { match: /(أوليد|سيبر|ليلي\s*فائق|oled|cyber|midnight)/i, id: "midnightCyber", nameAr: "أسود أوليد ليلي مستقبلي (Cyber OLED)", preview: "#06b6d4" },
  { match: /(عنبر|رمال|صحراء|خليجي|amber|desert)/i, id: "desertAmber", nameAr: "عنبر ورمال الصحراء (Gulf Warm Amber)", preview: "#d97706" },
  { match: /(بنفسجي|دبلوماسي|إمبراطوري|purple|violet|royal\s*violet)/i, id: "purpleRoyal", nameAr: "بنفسجي إمبراطوري فاخر (Imperial Violet)", preview: "#9333ea" },
  { match: /(فضي|نورديك|قطبي|nordic|silver|polar)/i, id: "nordicFrosted", nameAr: "نورديك فضي قطبي (Nordic Silver)", preview: "#2563eb" },
  { match: /(افتراضي|حديث|إنديغو|modern|indigo|classic)/i, id: "modern", nameAr: "إنديغو حديث (النمط الافتراضي)", preview: "#6366f1" },
];

export const SCHEDULE_DESIGN_KEYWORDS = [
  { match: /(شبكة|كلاسيك|dispatch_grid|grid)/i, id: "dispatch_grid", nameAr: "الشبكة التشغيلية الكلاسيكية" },
  { match: /(شرائح|تنفيذي|executive_strips|strips)/i, id: "executive_strips", nameAr: "بطاقات العمليات التنفيذية" },
  { match: /(قمرة|تكتيك|داكن|ليلي|avionics_cockpit|cockpit)/i, id: "avionics_cockpit", nameAr: "لوحة العمليات التكتيكية الداكنة" },
  { match: /(مصفوفة|مكثف|compact_matrix|matrix)/i, id: "compact_matrix", nameAr: "المصفوفة التشغيلية المكثفة" },
  { match: /(مطارات|fids_board|fids|رحلات)/i, id: "fids_board", nameAr: "لوحة الرحلات الملاحية FIDS" },
];

export const PORTAL_STYLE_KEYWORDS = [
  { match: /(3d|ثلاثي|أبعاد|vector3d)/i, id: "vector3d", nameAr: "أيقونات ثلاثية الأبعاد (3D Vector)" },
  { match: /(زجاج|زجاجي|شفاف|glassmorphism)/i, id: "glassmorphism", nameAr: "تأثير زجاجي حديث (Glassmorphism)" },
  { match: /(شعار\s*مائي|علامة\s*مائية|watermark_logo)/i, id: "watermark_logo", nameAr: "بطاقات بشعار مائي هادئ (Watermark)" },
  { match: /(مبسط|مينيمال|flat|minimalist)/i, id: "minimalist", nameAr: "نمط مسطح مبسط (Minimalist)" },
];

function buildGenericOperationalFormHtml(titleAr, titleEn, category, customFields = []) {
  return `<div style="font-family:'Segoe UI',Tahoma,Arial,sans-serif;direction:rtl;color:#0f172a;max-width:850px;margin:0 auto;padding:16px;background:#ffffff;border:1px solid #cbd5e1;">
  <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;">
    <div>
      <div style="font-size:17px;font-weight:800;color:#0f172a;">{{operatorName}} ({{operatorCode}})</div>
      <div style="font-size:13px;color:#475569;font-weight:600;">{{operatorNameAr}}</div>
      <div style="font-size:11px;color:#64748b;">Flight Operations · ${category} Division</div>
    </div>
    <div style="text-align:left;direction:ltr;font-family:monospace;font-size:12px;background:#f8fafc;padding:6px 10px;border:1px solid #e2e8f0;border-radius:4px;">
      <div><b>DATE:</b> {{date}}</div>
      <div><b>FLIGHT:</b> {{flightNo}}</div>
      <div><b>A/C:</b> {{aircraft}} ({{aircraftType}})</div>
    </div>
  </div>

  <div style="background:#0f172a;color:#ffffff;padding:8px 12px;text-align:center;font-weight:800;font-size:14px;border-radius:4px;margin-bottom:14px;letter-spacing:0.5px;">
    ${titleAr} / ${titleEn}
  </div>

  <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px;">
    <tbody>
      <tr>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;width:22%;">رقم الرحلة / Flight No</td>
        <td style="border:1px solid #334155;padding:6px 10px;font-family:monospace;font-weight:700;color:#0369a1;width:28%;">{{flightNo}}</td>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;width:22%;">تاريخ الرحلة / Date</td>
        <td style="border:1px solid #334155;padding:6px 10px;font-family:monospace;width:28%;">{{date}}</td>
      </tr>
      <tr>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;">تسجيل الطائرة / Reg</td>
        <td style="border:1px solid #334155;padding:6px 10px;font-family:monospace;font-weight:700;">{{aircraft}} ({{aircraftType}})</td>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;">المسار / Route</td>
        <td style="border:1px solid #334155;padding:6px 10px;font-family:monospace;">{{route}}</td>
      </tr>
      <tr>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;">مطار المغادرة / ADEP</td>
        <td style="border:1px solid #334155;padding:6px 10px;font-family:monospace;">{{departure}} (STD: {{std}})</td>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;">مطار الوصول / ADES</td>
        <td style="border:1px solid #334155;padding:6px 10px;font-family:monospace;">{{arrival}} (STA: {{sta}})</td>
      </tr>
      <tr>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;">قائد الطائرة / PIC</td>
        <td style="border:1px solid #334155;padding:6px 10px;">{{picName}}</td>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;">المساعد / SIC</td>
        <td style="border:1px solid #334155;padding:6px 10px;">{{foName}}</td>
      </tr>
      <tr>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;">الركاب والشحن / Load</td>
        <td style="border:1px solid #334155;padding:6px 10px;font-family:monospace;">PAX: {{pax}} | Cargo: {{cargo}} kg</td>
        <td style="border:1px solid #334155;background:#f8fafc;padding:6px 10px;font-weight:700;">وكيل المناولة / Handler</td>
        <td style="border:1px solid #334155;padding:6px 10px;">{{handlingAgent}}</td>
      </tr>
    </tbody>
  </table>

  ${
    customFields.length > 0
      ? `<div style="background:#f1f5f9;border:1px solid #cbd5e1;padding:8px 10px;margin-bottom:12px;font-size:12px;">
      <div style="font-weight:700;margin-bottom:6px;color:#0f172a;">بيانات النموذج التشغيلية / Form Operational Parameters:</div>
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;">
        ${customFields
          .map(
            (cf) =>
              `<div style="display:flex;justify-content:space-between;border-bottom:1px dashed #cbd5e1;padding-bottom:3px;">
                <span style="font-weight:600;color:#334155;">${cf.label}:</span>
                <span style="font-family:monospace;font-weight:700;color:#0284c7;">{{${cf.systemKey || cf.key}}}</span>
              </div>`
          )
          .join("")}
      </div>
    </div>`
      : ""
  }

  <div style="font-weight:700;font-size:12px;margin:10px 0 4px;color:#0f172a;">جدول القطاعات / Flight Sectors:</div>
  <div style="margin-bottom:10px;">{{sectorsTableHtml}}</div>

  <div style="font-weight:700;font-size:12px;margin:10px 0 4px;color:#0f172a;">كشف الطاقم الملاحي / Assigned Crew Manifest:</div>
  <div style="margin-bottom:14px;">{{crewTableHtml}}</div>

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:20px;border-top:1px solid #cbd5e1;padding-top:12px;font-size:11px;">
    <div>
      <div>أُعد بواسطة / Prepared By: <b>{{preparedBy}}</b></div>
      <div style="color:#64748b;margin-top:2px;">Ops Contact: {{phone}} · {{email}}</div>
    </div>
    <div style="text-align:left;direction:ltr;">
      <div>Authorized Signature: _______________________</div>
      <div style="color:#64748b;margin-top:2px;">Official Stamp / الختم الرسمي المعتمد</div>
    </div>
  </div>
</div>`;
}

function detectFormIntent(msg = "", attachments = []) {
  const norm = String(msg).toLowerCase();
  const hasAtt = Array.isArray(attachments) && attachments.length > 0;
  const attName = hasAtt ? String(attachments[0]?.name || "") : "";

  const isFuel = /(وقود|fuel|تزود|بنزين|uplift)/i.test(norm) || /(fuel|uplift)/i.test(attName);
  const isHandling = /(مناولة|handling|خدمات\s*أرضية|ground)/i.test(norm) || /(handling|ground)/i.test(attName);
  const isLoadSheet = /(حمولة|ميزان|وزن|load\s*sheet|trim|wb)/i.test(norm) || /(load|trim)/i.test(attName);
  const isRelease = /(إذن\s*طيران|تصريح\s*تشغيلي|ترحيل|release|dispatch)/i.test(norm) || /(release|dispatch)/i.test(attName);
  const isPax = /(كشف\s*ركاب|قائمة\s*ركاب|manifest|passenger)/i.test(norm) || /(manifest|pax)/i.test(attName);
  const isTechLog = /(سجل\s*الرحلة|فني|صيانة|tech\s*log|maintenance)/i.test(norm) || /(tech|journey)/i.test(attName);
  const isCatering = /(تموين|وجبات|catering)/i.test(norm) || /(catering)/i.test(attName);
  const isPermit = /(تصريح|عبور|هبوط|overflight|permit)/i.test(norm) || /(permit)/i.test(attName);
  const isGeneralForm = /(نموذج|استمارة|form|وثيقة|ocr|تعرف\s*على)/i.test(norm) || hasAtt;

  if (!isGeneralForm && !isFuel && !isHandling && !isLoadSheet && !isRelease && !isPax && !isTechLog && !isCatering && !isPermit) {
    return null;
  }

  if (isFuel) {
    return {
      titleAr: "نموذج طلب وتزود بالوقود",
      titleEn: "Fuel Uplift Order",
      category: "Load & Fuel",
      customFields: [
        { key: "fuelInitial", systemKey: "fuelInitial", label: "الوقود المتبقي / Fuel Initial (kg)", category: "flight" },
        { key: "fuelUplift", systemKey: "fuelUplift", label: "الكمية المطلوبة / Requested Uplift (kg)", category: "flight" },
        { key: "fuelDensity", systemKey: "fuelDensity", label: "كثافة الوقود / Density", category: "flight" },
        { key: "fuelDepart", systemKey: "fuelDepart", label: "وقود الإقلاع الكلي / Total Block Fuel", category: "flight" },
      ],
    };
  }

  if (isHandling) {
    return {
      titleAr: "طلب خدمات مناولة أرضية",
      titleEn: "Ground Handling Request",
      category: "Handling",
      customFields: [
        { key: "handlingAgent", systemKey: "handlingAgent", label: "وكيل المناولة / Ground Handler", category: "operator" },
        { key: "requestedServices", systemKey: "purpose", label: "الخدمات المطلوبة / Requested Services", category: "flight" },
      ],
    };
  }

  if (isLoadSheet) {
    return {
      titleAr: "ميزان الحمولة وتوزيع الأوزان",
      titleEn: "Aircraft Load & Trim Sheet",
      category: "Load & Fuel",
      customFields: [
        { key: "pax", systemKey: "pax", label: "إجمالي الركاب / Total PAX", category: "flight" },
        { key: "cargo", systemKey: "cargo", label: "وزن الشحن والحقائب / Cargo (kg)", category: "flight" },
        { key: "seatCapacity", systemKey: "seatCapacity", label: "السعة المقعدية / Seat Capacity", category: "aircraft" },
      ],
    };
  }

  if (isRelease) {
    return {
      titleAr: "إذن ترحيل وإقلاع جوي",
      titleEn: "Flight Operational Release",
      category: "Dispatch",
      customFields: [
        { key: "altn", systemKey: "altn", label: "المطار البديل / Alternate Airport", category: "route" },
        { key: "flightType", systemKey: "flightType", label: "نوع الرحلة / Flight Nature", category: "flight" },
      ],
    };
  }

  if (isPax) {
    return {
      titleAr: "كشف ركاب الرحلة",
      titleEn: "Passenger Manifest",
      category: "Crew & GenDec",
      customFields: [
        { key: "pax", systemKey: "pax", label: "عدد الركاب / PAX Count", category: "flight" },
        { key: "picPassport", systemKey: "picPassport", label: "جواز القائد / PIC Passport", category: "crew" },
      ],
    };
  }

  // Fallback generic form inferred from title or file name
  const nameMatch = norm.match(/(?:باسم|بعنوان|name|form)\s+([a-z0-9\u0600-\u06FF\s_-]{3,40})/i);
  const inferredTitle = nameMatch ? nameMatch[1].trim() : attName ? attName.replace(/\.[a-z0-9]+$/i, "").trim() : "Operational Document Form";

  return {
    titleAr: `نموذج تشغيلي — ${inferredTitle}`,
    titleEn: inferredTitle,
    category: "Operations",
    customFields: [
      { key: "handlingAgent", systemKey: "handlingAgent", label: "وكيل المناولة / Handling Agent", category: "operator" },
      { key: "permitsNotes", systemKey: "permitsNotes", label: "التصاريح والملاحظات / Permits & Remarks", category: "flight" },
    ],
  };
}

/**
 * @param {Object} [param0]
 * @param {string} [param0.message]
 * @param {any[]} [param0.attachments]
 * @param {Record<string, any>} [param0.currentSettings]
 * @param {Record<string, any>} [param0.systemContext]
 * @param {Record<string, any>} [param0.permissions]
 * @returns {any}
 */
export function generateAutonomousArchitectResponse({
  message = "",
  attachments = [],
  currentSettings = {},
  systemContext = {},
  permissions = {},
} = {}) {
  const norm = String(message || "").trim().toLowerCase();
  const rawMsg = String(message || "").trim();
  const canEditDesign = permissions?.canEditDesign !== false;
  const canEditSystem = permissions?.canEditSystem !== false;

  const patch = {};
  const diff = [];
  const operations = [];
  let customCss = "";
  let formDraft = null;
  let statusDraft = null;
  let dashboardDraft = null;
  let navigateTab = null;
  const advice = [];
  const choices = [];

  // 1. Check for Theme & Palette requests
  for (const t of THEME_KEYWORDS) {
    if (t.match.test(norm)) {
      if (canEditDesign) {
        patch.globalTheme = t.id;
        patch.portalTheme = t.id;
        diff.push({ key: "globalTheme", label: "النمط العام والهوية", from: currentSettings.globalTheme || "modern", to: t.id });
        advice.push(`تم اعتماد ثيم (${t.nameAr}) للهوية البصرية واللوحات وبوابة الطاقم.`);
      }
      break;
    }
  }

  // Dark / Light Mode
  if (/(وضع\s*داكن|الوضع\s*الليلي|ثيم\s*داكن|dark\s*mode|dark)/i.test(norm)) {
    if (canEditDesign && !currentSettings.darkMode) {
      patch.darkMode = true;
      diff.push({ key: "darkMode", label: "الوضع الداكن (Dark Mode)", from: "معطل", to: "مفعل" });
      advice.push("تم تفعيل الوضع الداكن لتقليل إجهاد العين أثناء العمليات الليلية.");
    }
  } else if (/(وضع\s*فاتح|الوضع\s*النهاري|light\s*mode|light)/i.test(norm)) {
    if (canEditDesign && currentSettings.darkMode) {
      patch.darkMode = false;
      diff.push({ key: "darkMode", label: "الوضع الداكن (Dark Mode)", from: "مفعل", to: "معطل" });
    }
  }

  // Density & Spacing
  if (/(تصغير\s*المسافات|تقليل\s*المسافات|مكثف|مضغوط|compact|ultra)/i.test(norm)) {
    if (canEditDesign) {
      patch.densityMode = "compact";
      patch.compactDensity = true;
      diff.push({ key: "densityMode", label: "كثافة العرض والمسافات", from: currentSettings.densityMode || "comfortable", to: "compact" });
      advice.push("تم ضبط كثافة العرض على النمط المكثف (Compact) لتوفير أكبر مساحة رؤية للشاشات التشغيلية.");
    }
  }

  // Schedule Board Design
  for (const sd of SCHEDULE_DESIGN_KEYWORDS) {
    if (sd.match.test(norm)) {
      if (canEditDesign) {
        patch.scheduleDesign = sd.id;
        diff.push({ key: "scheduleDesign", label: "تصميم جدول الرحلات", from: systemContext?.scheduleDesign || "dispatch_grid", to: sd.id });
        advice.push(`تم تعيين تصميم جدول الرحلات على (${sd.nameAr}).`);
      }
      break;
    }
  }

  // Portal Icon Style
  for (const ps of PORTAL_STYLE_KEYWORDS) {
    if (ps.match.test(norm)) {
      if (canEditDesign) {
        patch.portalIconStyle = ps.id;
        diff.push({ key: "portalIconStyle", label: "نمط أيقونات بوابة الطاقم", from: currentSettings.portalIconStyle || "vector3d", to: ps.id });
      }
      break;
    }
  }

  // Custom CSS requests
  if (/(css|تنسيق|حواف|زوايا|أزرار|تدرج|خط|فونت)/i.test(norm)) {
    if (canEditDesign) {
      if (/(حواف\s*دائرية|زوايا\s*ناعمة|rounded)/i.test(norm)) {
        customCss = `:root { --radius: 10px !important; }\n.rounded-2xl { border-radius: 10px !important; }\n.rounded-xl { border-radius: 8px !important; }`;
        diff.push({ key: "customCss", label: "تعديل انحناء الحواف عبر CSS", from: "—", to: "10px radius" });
      } else if (/(شريط|هيدر|header)/i.test(norm)) {
        customCss = `header { backdrop-filter: blur(12px) !important; }\ntable th { text-transform: uppercase !important; letter-spacing: 0.5px; }`;
      }
    }
  }

  // 2. Check for Operational Forms Intent (Recognition / Creation / Update)
  const formIntent = detectFormIntent(norm, attachments);
  if (formIntent && canEditSystem) {
    const isOriginalReq = /(أصلي|ملف\s*أصلي|original|pdf\s*overlay)/i.test(norm);
    const hasSourceFile = Array.isArray(attachments) && attachments.length > 0;
    const baseFields = [
      { key: "flightNo", systemKey: "flightNo", label: "رقم الرحلة / Flight No", category: "flight", align: "center", fontSize: 10, x: 170, y: 695, width: 120, height: 20, page: 0 },
      { key: "date", systemKey: "date", label: "تاريخ الرحلة / Date", category: "flight", align: "center", fontSize: 10, x: 390, y: 695, width: 120, height: 20, page: 0 },
      { key: "departure", systemKey: "departure", label: "مطار المغادرة / ADEP", category: "route", align: "center", fontSize: 10, x: 170, y: 660, width: 120, height: 20, page: 0 },
      { key: "arrival", systemKey: "arrival", label: "مطار الوصول / ADES", category: "route", align: "center", fontSize: 10, x: 390, y: 660, width: 120, height: 20, page: 0 },
      { key: "aircraft", systemKey: "aircraft", label: "تسجيل الطائرة / Reg", category: "aircraft", align: "center", fontSize: 10, x: 170, y: 625, width: 120, height: 20, page: 0 },
      { key: "aircraftType", systemKey: "aircraftType", label: "طراز الطائرة / Type", category: "aircraft", align: "center", fontSize: 10, x: 390, y: 625, width: 120, height: 20, page: 0 },
      { key: "picName", systemKey: "picName", label: "قائد الطائرة / PIC", category: "crew", align: "center", fontSize: 10, x: 170, y: 590, width: 150, height: 20, page: 0 },
      { key: "pax", systemKey: "pax", label: "عدد الركاب / PAX", category: "flight", align: "center", fontSize: 10, x: 390, y: 590, width: 90, height: 20, page: 0 },
      ...(formIntent.customFields || []),
    ];

    const htmlContent = buildGenericOperationalFormHtml(
      formIntent.titleAr,
      formIntent.titleEn,
      formIntent.category,
      formIntent.customFields || []
    );

    formDraft = {
      name: `${formIntent.titleAr} (${formIntent.titleEn})`,
      category: formIntent.category,
      format: isOriginalReq && hasSourceFile ? "original" : "html",
      showInContextMenu: true,
      attachSourceFileIndex: hasSourceFile ? 0 : undefined,
      htmlContent,
      fields: baseFields,
      notes: "تم التعرف والإنشاء عبر الذكاء الاصطناعي الداخلي للمنظومة مع ربط الحقول التلقائي",
    };

    operations.push({ op: "create_or_update_form", form: formDraft });
    diff.push({
      key: "operationalForm",
      label: "إدراج نموذج تشغيلي جديد",
      from: "غير موجود",
      to: `${formDraft.name} [${formDraft.category}]`,
    });

    advice.push("النموذج الجديد سيظهر تلقائياً في قائمة كليك يمين على الرحلة وفي قسم النماذج (Forms Hub).");
    advice.push("جميع الحقول مربوطة تلقائياً ببيانات الرحلة والقطاعات والطاقم وسيتم ملؤها بضغطة زر.");

    // Provide 2 fast choices for the user
    choices.push(
      {
        id: "choice_form_html",
        label: "حفظ كقالب HTML تفاعلي وقابل للطباعة",
        description: "إنشاء النموذج بهيكلية HTML قابلة للتعديل والطباعة بحجم A4",
        requiredPermission: "ai.edit_system",
        patchJson: "{}",
        formDraft: { ...formDraft, format: "html" },
      },
      {
        id: "choice_form_overlay",
        label: "تطبيق على الملف الأصلي المرفق (PDF Overlay)",
        description: "الحفاظ على خلفية الملف المرفق مع وضع مربعات التعبئة المباشرة",
        requiredPermission: "ai.edit_system",
        patchJson: "{}",
        formDraft: { ...formDraft, format: "original", attachSourceFileIndex: 0 },
      }
    );
  }

  // 3. Aircraft Statuses (e.g. VIP_READY, AOG, etc.)
  const statusMatch = norm.match(/(?:أضف|إنشاء|إضافة)\s*حالة\s*(?:طائرة|جديدة)?\s*(?:باسم|كود)?\s*([a-z0-9_\u0600-\u06FF\s]{2,20})/i);
  if (statusMatch && canEditSystem && !formIntent) {
    const rawName = statusMatch[1].trim();
    const cleanId = rawName.toUpperCase().replace(/\s+/g, "_");
    const code = cleanId.slice(0, 3);
    const color = /(أزرق|blue)/i.test(norm) ? "blue" : /(بنفسجي|purple)/i.test(norm) ? "purple" : /(أصفر|برتقالي|amber)/i.test(norm) ? "amber" : /(أحمر|red)/i.test(norm) ? "rose" : "emerald";

    statusDraft = {
      id: cleanId,
      code,
      labelAr: rawName,
      labelEn: cleanId.replace(/_/g, " "),
      color,
    };
    operations.push({ op: "upsert_aircraft_status", status: statusDraft });
    diff.push({ key: "aircraftStatus", label: "إضافة حالة طائرة", from: "—", to: `${statusDraft.labelAr} (${code})` });
    advice.push(`تم تجهيز حالة الطائرة الجديدة (${cleanId}) مع الكود الملاحي ولون التمييز.`);
  }

  // 4. Dashboards & Navigation
  if (/(داشبورد|لوحة\s*تحكم|dashboard)/i.test(norm) && /(جديدة|إنشاء|مخصصة|create)/i.test(norm) && canEditSystem) {
    dashboardDraft = {
      name: "Ops Executive Pulse",
      nameAr: "لوحة العمليات والقيادة الذكية",
      scope: "main",
      description: "لوحة ذكية مخصصة لمتابعة العمليات والأساطيل وحالات الامتثال",
      visibility: "all",
      isDefault: false,
      widgets: [
        { id: "ops-kpi-overview", size: "large" },
        { id: "flight-watch", size: "medium" },
        { id: "compliance-score", size: "medium" },
        { id: "fleet-readiness", size: "small" },
        { id: "crew-duty-ftl", size: "small" },
      ],
    };
    operations.push({ op: "create_or_update_dashboard", dashboard: dashboardDraft });
    diff.push({ key: "namedDashboard", label: "إنشاء لوحة تحكم جديدة", from: "—", to: dashboardDraft.nameAr });
  }

  // Compose user reply
  let reply = "";
  const hasChanges = Object.keys(patch).length > 0 || customCss || formDraft || statusDraft || dashboardDraft || operations.length > 0;

  if (hasChanges) {
    const parts = [];
    if (formDraft) parts.push(`إنشاء وتجهيز النموذج التشغيلي (${formDraft.name}) وربطه ببيانات الرحلة التلقائية وحقول الطباعة`);
    if (patch.globalTheme) parts.push(`تطبيق نمط الهوية (${patch.globalTheme})`);
    if (patch.darkMode != null) parts.push(`تحديث وضع العرض (${patch.darkMode ? "الداكن" : "الفاتح"})`);
    if (patch.densityMode) parts.push(`ضبط مسافات وكثافة المنظومة على النمط المكثف`);
    if (patch.scheduleDesign) parts.push(`تغيير تصميم جدول الرحلات إلى (${patch.scheduleDesign})`);
    if (statusDraft) parts.push(`إضافة حالة الطائرة الجديدة (${statusDraft.labelAr})`);
    if (dashboardDraft) parts.push(`بناء لوحة التحكم (${dashboardDraft.nameAr}) مع بطاقات العمليات`);
    if (customCss) parts.push(`توليد قواعد CSS مخصصة`);

    reply = `تمت معالجة أمرك عبر **محرك الذكاء الاصطناعي الذاتي للمنظومة (المجاني بالكامل)**:\n${parts.map((p, i) => `${i + 1}. ${p}`).join("\n")}.\n\nيمكنك مراجعة ملخص التغييرات بالأسفل والضغط على زر (تنفيذ واعتماد الآن) لتطبيقها حياً على الفور!`;
  } else {
    // Interactive Full-System Live Ops & Guidance Q&A
    const ops = systemContext?.liveOpsSnapshot || {};
    const fSum = ops.flightsSummary || {};
    const flSummary = ops.fleetSummary || {};
    const melCamo = ops.melAndCamo || {};
    const cSum = ops.crewSummary || {};
    const counts = ops.operationsCounts || {};

    if (/(فلايت\s*بلان|خطة\s*الطيران|لودشيت|وزن|توازن|وقود|الروت|خرائط\s*الطقس|اي\s*تي\s*سي|ملف\s*الرحلة|جيبسن|loadsheet|ofp|jeppesen|atc|swx|metar|notam)/i.test(norm)) {
      reply =
        `دليل قسم **خطة الطيران واللودشيت المتكامل (Flight Plan & Loadsheet Workbench)**:\n` +
        `1. **تحديد الرحلة وبيانات الإقلاع (Flight Data):** اختر أي رحلة مجدولة لتعبئة المسار والطائرة والأوزان والطاقم تلقائياً، مع إمكانية اختيار **المسار التلقائي (Auto Route)** أو **مسار مخصص (Custom Route)** ورسم **حدود الـ FIR** مباشرة على الخريطة التفاعلية.\n` +
        `2. **حاسبة الارتفاع والوقود والأوزان (Optimum FL & W&B):** يقارن النظام استهلاك الوقود والرياح عبر مستويات الطيران ويحسب أوزان الإقلاع والهبوط ومركز الثقل مع رسم **مخطط التوازن (Flight Envelope)**.\n` +
        `3. **نموذج ICAO ATC v2.0 وخرائط الطقس الجوية:** يعرض الخطة القياسية بصناديق الإدخال المعتمدة وخرائط **الرياح والحرارة (FL340/FL320)** و**المقطع الرأسي للرياح (Cross Section)** و**الطقس الهام (SWX)**.\n` +
        `4. **أيقونة ملف الرحلة الكامل (Complete Flight Package):** من الشريط العلوي أو الأيقونة العائمة أسفل الشاشة يمكنك استخراج ملف موحد جاهز للطباعة/PDF يضم اللودشيت والإنفلوب والـ OFP والـ ATC والخرائط الجوية والـ METAR والـ NOTAM.\n\n` +
        `📊 سجلات اللودشيت المحفوظة حالياً بالنظام: **${counts.savedLoadsheetsCount ?? 0}** سجل.`;
      advice.push("يمكنك فتح تبويب إعدادات الطائرات داخل اللودشيت لضبط الأوزان الفارغة القياسية (DOW/DOI) وحدود التوازن لكل طائرة.");
    } else if (/(رحلات|الجدول|رحلة\s*اليوم|جدول\s*الرحلات|flights|schedule|today)/i.test(norm)) {
      const recents = Array.isArray(fSum.recentAndToday) ? fSum.recentAndToday.slice(0, 8) : [];
      const lines = recents.map(
        (f, i) => `${i + 1}. **${f.flightNo || "—"}** (${f.date}) · ${f.dep} ➔ ${f.arr} · STD ${f.std || "--:--"} · ${f.acft || "—"} · ${f.status || "Scheduled"}`
      );
      reply =
        `📅 **ملخص جدول الرحلات الحية (${ops.todayUtc || "اليوم"}):**\n` +
        `• إجمالي الرحلات بالنظام: **${fSum.totalFlights ?? 0}** رحلة (منها **${fSum.todayCount ?? 0}** رحلة بتاريخ اليوم).\n` +
        (lines.length > 0 ? `\nأحدث الرحلات المسجلة:\n${lines.join("\n")}` : "\nلا توجد رحلات مسجلة حالياً في الذاكرة المحلية.");
      advice.push("اضغط كليك يمين على أي رحلة في الجدول لفتح اللودشيت/خطة الطيران، الإقرار العام GenDec، سجل الرحلة، أو النماذج التشغيلية.");
    } else if (/(طائرة|طائرات|أسطول|صيانة|اعطال|كامو|fleet|aircraft|mel|camo|aog)/i.test(norm)) {
      const acLines = (flSummary.aircraft || []).slice(0, 10).map(
        (a) => `• **${a.reg}** (${a.type || "—"}) — الحالة: ${a.status}${a.openMelCount > 0 ? ` · [${a.openMelCount} MEL مفتوح]` : ""}`
      );
      const melLines = (melCamo.openMels || []).slice(0, 6).map(
        (m) => `• ${m.reg} | ${m.item} (Cat ${m.category || "-"}) — ينتهي: ${m.dueDate || "—"}`
      );
      reply =
        `✈️ **ملخص الأسطول والصلاحية (Fleet, CAMO & MEL):**\n` +
        `• إجمالي الطائرات: **${flSummary.totalAircraft ?? 0}** (جاهزة للعمليات: **${flSummary.operationalCount ?? 0}** | صيانة/AOG: **${flSummary.aogOrMaintCount ?? 0}**).\n` +
        `• بنود MEL المفتوحة: **${melCamo.openMelCount ?? 0}** | سجلات CAMO: **${melCamo.camoItemsCount ?? 0}**.\n` +
        (acLines.length > 0 ? `\nحالة الطائرات:\n${acLines.join("\n")}` : "") +
        (melLines.length > 0 ? `\n\nأبرز أعطال MEL المفتوحة:\n${melLines.join("\n")}` : "");
      advice.push("يمكنك من قسم الفليت أو الكامو تعديل حالة أي طائرة أو مراجعة تواريخ الفحوصات الدورية.");
    } else if (/(طاقم|اطقم|طيار|رخص|جواز|تراخيص|ميديكال|روستر|إجازة|ساعات|crew|pilot|ftl|roster|leave|expiry)/i.test(norm)) {
      const expLines = (cSum.expiringSoon || []).slice(0, 8).map(
        (d) => `• **${d.name || d.code}** (${d.role || "Crew"}) — ${d.doc}: ينتهي ${d.expiryDate} (${d.daysLeft <= 0 ? "منتهي" : `متبقي ${d.daysLeft} يوم`})`
      );
      reply =
        `🧑‍✈️ **ملخص الأطقم والتراخيص وساعات العمل (Crew & FTL):**\n` +
        `• إجمالي أعضاء الطاقم: **${cSum.totalCrew ?? 0}** | جداول الروستر: **${counts.rosterCount ?? 0}** | طلبات الإجازة المعلقة: **${counts.leavePendingCount ?? 0}** | سجلات التدريب: **${counts.trainingRecordsCount ?? 0}**.\n` +
        `• وثائق وتراخيص تنتهي خلال 60 يوماً: **${cSum.expiringWithin60DaysCount ?? 0}**.\n` +
        (expLines.length > 0 ? `\nأقرب التواريخ للاستحقاق:\n${expLines.join("\n")}` : "\nجميع وثائق الأطقم المسجلة سارية حالياً أو بدون تواريخ حرجة.");
      advice.push("نظام الـ FTL يتحقق تلقائياً من حدود FDP (EASA Oro.FTL) وفترات الراحة قبل التوزيع في الروستر.");
    } else if (/(تصريح|تصاريح|تموين|مستخدم|صلاحيات|أدوار|permit|catering|user|role|quality|manual)/i.test(norm)) {
      reply =
        `🛡️ **ملخص الأقسام الإدارية والتشغيلية بالمنظومة:**\n` +
        `• تصاريح الطيران والعبور (Permits): **${counts.permitsCount ?? 0}** تصريح.\n` +
        `• طلبات التموين (Catering Orders): **${counts.cateringOrdersCount ?? 0}** طلب.\n` +
        `• النماذج التشغيلية المربوطة: **${(systemContext?.operationalForms || []).length}** نموذج.\n` +
        `• لوحات التحكم المخصصة: **${(systemContext?.namedDashboards || []).length}** لوحة.\n` +
        `• المستخدمون والأدوار: **${counts.usersCount ?? 0}** مستخدم ضمن **${counts.rolesCount ?? 0}** دور بصلاحيات مفصلة (RBAC).`;
      advice.push("يمكنك سؤالي عن أي وحدة بالتفصيل أو طلب إنشاء نموذج/لوحة تحكم جديدة وسأجهزها لك فوراً.");
    } else if (/(كيف|شرح|طريقة|استعمال|أين|ما\s*هو|help|guide)/i.test(norm)) {
      reply =
        `أهلاً بك في الدليل التفاعلي لمنظومة **AeroOps**:\n` +
        `• **جدول الرحلات (Schedule):** إدارة الرحلات بقطاعات فردية أو متعددة، تعيين الطواقم، وطباعة GenDec والنماذج من كليك يمين.\n` +
        `• **خطة الطيران واللودشيت (Flight Plan & Loadsheet):** حساب الوقود والارتفاع الأمثل، عرض حدود الـ FIR، خرائط الطقس WAFC، ورقة ICAO ATC v2.0، وتصدير ملف الرحلة الكامل بضغطة زر.\n` +
        `• **الأسطول وCAMO/MEL والأطقم وFTL:** متابعة حالة الطائرات، النواقص الفنية، صلاحية التراخيص، والروستر الآلي.\n` +
        `• **التصاريح والتموين والنماذج والذكاء الاصطناعي:** اسألني مباشرة عن أرقام اليوم أو حالة أي طائرة أو طاقم، أو اطلب تعديل التصميم والألوان والمسافات أو إرفاق ملف PDF لإنشاء نموذج.`;
      advice.push("جرّب مثلاً أن تسأل: (ما هي رحلات اليوم؟) أو (ما هي أعطال MEL المفتوحة؟) أو (اجعل التصميم مكثفاً).");
    } else {
      reply =
        `تم استلام رسالتك: **"${rawMsg.slice(0, 120)}"**.\n` +
        `لدى المنظومة حالياً **${fSum.totalFlights ?? 0}** رحلة، **${flSummary.totalAircraft ?? 0}** طائرة، و**${cSum.totalCrew ?? 0}** فرد طاقم، و**${melCamo.openMelCount ?? 0}** عطل MEL مفتوح.\n` +
        `يمكنك سؤالي عن أي بيانات تشغيلية محددة (الرحلات، الطائرات، الأطقم، خطة الطيران واللودشيت، التصاريح، الإحصائيات) أو إعطائي أمراً لتعديل التصميم/النماذج وسأنفذه فوراً!`;
    }
  }

  let proposedAction = null;
  if (hasChanges) {
    proposedAction = {
      title: formDraft ? `إنشاء نموذج: ${formDraft.name}` : patch.globalTheme ? `تعديل مظهر النظام: ${patch.globalTheme}` : "تعديل إعدادات وبرمجة المنظومة",
      description: formDraft ? "إدراج نموذج تشغيلي جديد مربوط تلقائياً ببيانات الرحلات" : "تطبيق تعديلات التصميم والبرمجة المختارة على كامل النظام",
      category: formDraft ? "forms" : patch.globalTheme ? "design" : "programming",
      requiredPermission: formDraft || statusDraft || dashboardDraft ? "ai.edit_system" : "ai.edit_design",
      allowed: true,
      diff,
      patch,
      customCss: customCss || undefined,
      formDraft: formDraft || undefined,
      statusDraft: statusDraft || undefined,
      dashboardDraft: dashboardDraft || undefined,
      navigateTab: navigateTab || (formDraft ? "forms" : undefined),
      operations,
    };
  }

  return {
    ok: true,
    source: "aeroops-autonomous-free",
    reply,
    advice,
    choices,
    proposedAction,
  };
}
