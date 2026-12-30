/* ═══════════════════════════════════════════════════════════
 * SYSTEM GUIDE & FEATURES PDF GENERATOR (v10.0)
 * Generates discrete multi-page A4 PDF in Arabic (AR),
 * English (EN), or Combined Bilingual (AR + EN — 14 pages).
 * Always reflects every active service, feature, recent update,
 * and complete Settings / Export / Wipe operational guide.
 * Uses pure inline hex/rgb styling + onclone stylesheet strip
 * to guarantee clean html2canvas rendering in any theme.
 * ═══════════════════════════════════════════════════════════ */
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { toDisplayImageUrl } from "../api";
import { openPreviewModal } from "./dialog";
import { getAllPermissionKeys } from "../config/permissions";

export const SYSTEM_GUIDE_VERSION = "v11.0";
export const SYSTEM_GUIDE_UPDATED_AT = "2026-12-30";

export const SYSTEM_GUIDE_CHANGELOG = [
  {
    ar: "تحديث شامل لمحرك FTL (v11.0): دمج حساب أقصى FDP المتقدم (Standby للمطار والمنزل، Split Duty مع شرط السكن، التمديد المخطط، حالة التأقلم، والسقف الأقصى المطلق) مع توافق كامل مع البيانات القديمة، وإضافة التبديل الفوري وحاسبة المقارنة المباشرة بين EASA و FAA و CUSTOM (OM-A).",
    en: "Major FTL Engine upgrade (v11.0): integrated advanced calculateMaxFdp (Airport/Home Standby, Split Duty with accommodation check, Planned Extension, Acclimatisation & absolute max cap) with full backward compatibility, plus live EASA / FAA / CUSTOM switcher and interactive comparator modal.",
  },
  {
    ar: "إضافة وثيقة تقييم مخاطر المنظومة (System Risk Assessment — ICAO Annex 19) القابلة للتحميل من الإعدادات بصيغة PDF (عربي/إنجليزي/باللغتين) وCSV/Excel ومحدّثة تلقائياً مع رقم الإصدار ومعيار FTL النشط وعدد الصلاحيات.",
    en: "Added auto-synced downloadable System Risk Assessment (ICAO Annex 19 SMS) in Settings supporting AR / EN / Bilingual A4 PDF, live preview, and Excel-ready CSV tied to the active release version, FTL rule & permissions schema.",
  },
  {
    ar: "تفعيل التحقق الذكي من توقيت سجل الرحلة (Journey Log): تلوين الحقول المخالفة بالأحمر وإطلاق تنبيه صوتي فوري مع رسالة توضح سبب الخطأ عند إدخال توقيت معكوس أو غير متناسب مع زمن الرحلة المجدول.",
    en: "Added smart Journey Log timing validation turning illogical or duration-mismatched OOOI fields red with root-cause alert banner and deduplicated Web Audio warning chime.",
  },
  {
    ar: "تحديث نقطة دخول الجورني لوق في جدول الرحلات (أحمر: ملغاة · أخضر: مكتمل · أبيض: فارغ)، وتفعيل التنبيهات الصوتية على كامل المنظومة مع تحديث صلاحيات schedule.simulate_2d و portal.ground_services_history و settings.sounds_global.",
    en: "Updated Schedule Journey Log status dot (Red: Cancelled, Green: Completed, White: Empty), enabled system-wide Web Audio alerts, and added schedule.simulate_2d, portal.ground_services_history & settings.sounds_global permissions.",
  },
  {
    ar: "تطوير محاكاة الطائرات 3D/2D (شعار الشركة على الذيل، تسجيل الطائرة على البودي، وعرض الحالة الحية المجمعة للسلالم وGPU والباب المفتوح) وتحديث لوحة الهاندلنج لعرض الرحلات الحية فقط للمستخدمين والأرشيف والتعديل والطباعة وسجل التحديثات للمسؤولين.",
    en: "Enhanced 3D/2D aircraft handling simulation (tail company logo, bold fuselage registration & combined live GSE state) and upgraded Handling Dashboard (live-only for users; archive/edit/print/history for managers).",
  },
  {
    ar: "إضافة سجل التحديثات (History) في أقسام الطاقم والطائرات والمستخدمين والمراجع والأدلة (مع عرض التغيير واسم المستخدم والتوقيت)، وحصر رسائل النظام على المستخدم المعني فقط، وإخفاء المربعات الفارغة في الشهادات والملفات داخل كرو بورتال.",
    en: "Added Update History audit modal across Crew, Fleet, Users, and Manuals (diff, actor & timestamp), scoped system messages to target user only, and hid empty certificate slots inside Crew Portal.",
  },
  {
    ar: "تحديث قسم كرو بورتال (داشبورد خدمات الطيران والمناولة): إزالة بطاقة المناولة القديمة وتنظيم المعلومات وتصغير المسافات لتتلائم باحترافية مع الهاتف، مع تسهيل البحث السريع عن الرحلات وتعديلها؛ وتحديث قسم الإعدادات بالكامل بنظام الأيقونات والبطاقات مع إخفاء القائمة الجانبية عند فتح أي تبويب ليظهر المحتوى بالعرض الكامل (Immersive Full-Width)، وإضافة قسم (خدمات الطيران) المخصص لإدارة كتالوج الخدمات الإضافية والمشرفين.",
    en: "Updated Crew Portal Handling Dashboard: removed legacy Handling Card view, optimized compact mobile spacing and streamlined instant flight search and editing; modernized Settings with an icon hub and full-width immersive tab view without sidebars, plus a dedicated 'Flight Services' tab for custom services and admin management.",
  },
  {
    ar: "إضافة مفتاح تفعيل أو إلغاء الختم (Stamp Toggle) في إعدادات الهوية (Identity) بحيث ينعكس ويُطبق فوراً على كامل المنظومة (GenDec، النماذج، التقارير، والتموين)، مع فرض وتوحيد لغة العرض في قسمي الجودة والتدريب لتتطابق تلقائياً مع لغة النظام المعتمدة.",
    en: "Added a system-wide stamp enable/disable toggle in Identity settings that instantly applies across all documents (GenDec, forms, reports, and catering), alongside strict language enforcement in Quality & Training sections aligned with system language mode.",
  },
  {
    ar: "إضافة إدارة كاملة لأنواع الرحلات (Type of Flight) وحالات الرحلات (Status of Flight) داخل إعدادات الرحلات (إضافة، تعديل، حذف، واستعادة الافتراضي مع معاينة حية للألوان والشارات)، وتطبيق التغييرات فوراً ومباشرة على كامل النظام (جدول الرحلات، درج العمليات، إنشاء الرحلات السريع، بطاقات التمرير، وإكمال الرحلة) مع مزامنة سحابية تلقائية.",
    en: "Added full CRUD management for Type of Flight and Status of Flight in Flight Settings (add, edit, delete, and reset defaults with live color badge previews), synced live across the entire system (Schedule Board, Ops Drawer, Quick Hub, Hover Cards, and Complete Flight) with automatic cloud sync.",
  },
  {
    ar: "إصلاح خطأ ترتيب معاملات دالة الترجمة (biText) في قسمي الأدلة والكتيبات (Manuals) وجورني لوق (Journey Log) الذي كان يتسبب في ظهور رمز اللغة (en) بدلاً من أسماء الأزرار والعناوين ورؤوس الجداول، وضبط اتجاه العرض في جورني لوق ليتوافق مع الوضع ثنائي اللغة (عربي/إنجليزي).",
    en: "Fixed reversed biText argument order in Manuals and Journey Log that caused literal language codes (en) to display instead of button labels, icons, and table headers, and aligned Journey Log RTL direction with bilingual mode.",
  },
  {
    ar: "مراجعة وتحديث شامل للنظام: تنظيم وتوحيد ألوان وتباين ودجت داش بورد كرو بورتال مع جميع الثيمات (الفاتح والداكن والذهبي) وتحسين تخطيط بحث METAR للهاتف وإلغاء الإطارات المربعة حول الأيقونات؛ تطوير قسم الأدلة والكتيبات (Manuals) ليعمل بكفاءة عالية على الدسكتوب (جدول منظم مع زر تبديل بين القائمة والبطاقات) والهاتف (قائمة PDF عمودية مبسطة) مع توافق كامل مع الثيمات؛ وتحديث قسم جورني لوق (Journey Log) على الدسكتوب بواجهة حديثة ومنظمة تضم مؤشرات KPI تفاعلية وجدول عمليات واضح مع عرض صور JL و TFL عند التوسيع.",
    en: "System-wide verification and UI modernization: harmonized Crew Portal dashboard widgets contrast and layout across light, dark, and gold themes with a streamlined mobile METAR search and unboxed vector icons; upgraded Manuals for both Desktop (structured table with List/Cards toggle) and Mobile (compact Leon-style vertical PDF list) with full theme CSS variable parity and real dates; and modernized the desktop Journey Log workspace with interactive KPI cards, a structured operations table, and expandable inline JL/TFL photo drawers.",
  },
  {
    ar: "إضافة بحث بالرمز الدولي للمطار (ICAO) داخل ودجت المتار (METAR) للبحث عن أي مطار عالمي وعرض تقريره الفعلي لحظياً، وتحديث جميع أيقونات وشعارات الودجت لتكون متسقة، واضحة، وجميلة بدون إطارات مربعة أو رموز تعبيرية (Emojis).",
    en: "Added custom ICAO airport code search inside the METAR widget to instantly lookup and decode any airport worldwide, alongside clean, unboxed, vector aviation iconography across all dashboard widgets.",
  },
  {
    ar: "إطلاق التحديث المائي الشامل لداشبورد كرو بورتال (Fluid Aquatic Widgets): إضافة ودجت المتار الحي (METAR) بفك شيفرة حية وتصنيف الطيران (VFR/IFR)، ودجت أحوال الطقس الملاحي (Aviation Weather) وسرعة الرياح وسقف الغيوم، ودجت الساعات العالمية وساعات الطيران المتبقية وانتهاء الوثائق؛ اعتماد تصميم مائي زجاجي انسيابي متناسق وبدون حدود داكنة مع أيقونات أكبر مائية متألقة، دعم السحب والإفلات الكامل (Drag & Drop) مع مؤشرات تموضع مضيئة وأسهم لمس سريعة، ونقل أدوات تخصيص وتعديل الودجت بالكامل إلى درج الإعدادات مع إخفاء عداد الودجت النشطة من الشاشة الرئيسية، وإظهار الاسم الكامل باللقب الرسمي المهني (كابتن / ضابط أول / مهندس) في الترحيب وعند فتح القائمة الجانبية مع إظهار بادج البوزشن الكامل تحته مباشرة.",
    en: "Major Fluid Aquatic Dashboard overhaul for Crew Portal: added Live decoded METAR widget with real-time flight category (VFR/MVFR/IFR/LIFR), Aviation Weather widget with ceiling/icing/crosswinds, World Clocks, Duty margins & Documents currency; introduced translucent aquatic glassmorphism without harsh dark borders and larger glowing aquatic icons; native Drag & Drop reordering with ambient glow drop-targets & touch controls; moved widget customization entirely into Crew Portal Settings while keeping the main header clean; and displaying full name with official professional title (Capt., F.O., Eng.) in greeting and side drawer with position badge & full title directly underneath.",
  },
  {
    ar: "تحويل قائمة كرو بورتال إلى لوحة تحكم وودجت كاملة باسم «داش بورد / Dashboard» مع إظهار الاسم الكامل للمستخدم بعد الترحيب: إضافة ودجت التواقيت الحية (UTC / المحلي) والتاريخ، وودجت الطقس الحي للمطارات أو موقع GPS، وودجت ملخصات لجميع الأقسام المصرّح بها، مع إمكانية الإضافة والإخفاء وتغيير الحجم (صغير/متوسط/كبير/كامل) والتثبيت والترتيب والحفظ المستقل لكل مستخدم.",
    en: "Upgraded Crew Portal menu into a customizable Dashboard widget system (renamed header to Dashboard and displaying full user name after Welcome): added live UTC/local clock & date widget, real-time airport/GPS weather widget, permission-gated section summary widgets, plus add/hide/resize (S/M/L/Full)/pin/reorder/save layout controls per user.",
  },
  {
    ar: "إضافة فلتر خاص بالبوزشن (Position) داخل أيقونة الطاقم (Crew) في كرو بورتال مع عدد الأعضاء لكل بوزشن ودعم الأدوار الإضافية، وتوضيح فلتر البوزشن في قسم الطاقم الرئيسي.",
    en: "Added a dedicated Position filter with live counts and secondary-role matching inside Crew Portal → Crew, and clarified the Position filter in the main Crew module.",
  },
  {
    ar: "تعزيز الأمان والخصوصية والسرعة مع كل تحديث: إضافة ترويسات حماية المتصفح ومنع كشف هوية الخادم، منع حفظ أي بيانات دخول حساسة داخل تخزين المتصفح المحلي، وتأمين عرض حقول النماذج المطبوعة نصياً بالكامل.",
    en: "Strengthened security, privacy & performance safeguards on every update: hardened browser security headers & disabled server fingerprinting, stripped sensitive credential fields from client storage, and switched dynamic empty-form badge rendering to safe text nodes.",
  },
  {
    ar: "تفعيل التحديث التلقائي لدليل النظام ومزامنة صلاحيات المستخدمين والأدوار عند كل تحديث جديد تلقائياً دون الحاجة لتسجيل الخروج أو إعادة الحفظ اليدوي (مع الحفاظ التام على الصلاحيات المقيدة وعدم منحها إلا بموافقة المدير).",
    en: "Enabled automatic System Guide refresh and non-destructive role/user permissions sync on every new app update without requiring re-login or manual role re-saves (restricted opt-in permissions stay off unless explicitly granted by an admin).",
  },
  {
    ar: "تحسين توافق كاميرا السكنر الذكي مع جميع الهواتف (iPhone / iPad Safari، Android Chrome، Samsung Internet، Firefox، ووضع الشاشة الرئيسية PWA): دعم التبديل بين الكاميرا الخلفية والأمامية، تصحيح اتجاه الصور الملتقطة تلقائياً (EXIF)، احترام الحواف الآمنة للشاشات (Notch / Dynamic Island)، إغلاق الكاميرا تلقائياً عند الخروج للتطبيق الآخر، وتوجيهات مخصصة لكل نظام عند رفض الإذن.",
    en: "Enhanced Smart Scanner camera compatibility across all phones (iPhone/iPad Safari, Android Chrome, Samsung Internet, Firefox, and standalone PWA): rear/front camera switch, automatic EXIF photo orientation fix, fallback decoding/encoding for older mobile WebViews, dynamic viewport (100dvh) with safe-area notch/home-bar insets, background camera release, and iOS/Android-specific permission recovery guidance.",
  },
  {
    ar: "تحديث مسمى تصوير النماذج في ماي سكجول والجورني لوق والسكنر إلى تي إف إل (TFL) فقط، تفعيل صلاحية الكاميرا داخل التطبيق مع طلب تصريح لمرة واحدة دائماً وفتح الكاميرا تلقائياً بعد الموافقة (مع بديل كاميرا الهاتف المباشرة)، وإضافة صلاحية رئيسية لتفعيل تنبيهات وإشعارات كرو بورتال لجميع الأقسام أو أقسام محددة بحيث يلتزم الجرس والقائمة والتنبيهات بها بدقة.",
    en: "Renamed photo capture labels in My Schedule, Journey Log, and Scanner to TFL only; enabled iframe camera permission with one-time cached consent and instant camera launch (plus native phone camera fallback); added master notifications.all permission so admins can enable Crew Portal alerts for all departments or specific departments with strict bell, list, and alert filtering.",
  },
  {
    ar: "إضافة خيار إظهار وإخفاء الأيقونات المصرّح بها داخل إعدادات كرو بورتال لكل مستخدم بشكل مستقل مع زر لإظهار الكل فوراً.",
    en: "Added per-user Show / Hide toggles for permitted Crew Portal icons inside Crew Portal Settings with a one-tap Show All button.",
  },
  {
    ar: "إضافة إرسال النماذج والإقرار العام (GD) عبر واتساب (مشاركة PDF مباشرة أو النص الجاهز)، وإتاحة عرض روستر جميع الأقسام في ماي روستر للمدراء حسب صلاحية واضحة مع بقاء الافتراضي روستر العضو فقط، وضبط صلاحية عرض كل الرحلات في ماي سكجول (الافتراضي: المعيّنة فقط).",
    en: "Added WhatsApp sharing (direct PDF file or formatted message) for Flight Forms & GenDec, enabled permission-gated All-Departments Roster view for managers in My Roster (default: own roster only), and clarified My Schedule view-all flights permission (default: assigned only).",
  },
  {
    ar: "تفعيل السكنر الذكي بالكاميرا في كرو بورتال لتصوير الجورني لوق (JL) و TFL/FTL مع تحديد حواف النموذج تلقائياً، قص وتعديل المنظور، وتحسين الوضوح (ملون/أبيض وأسود)، وتبسيط ماي روستر لعرض الروستر الشخصي فقط مع مزامنة محلية تلقائية.",
    en: "Added Smart Camera Document Scanner in Crew Portal for JL & TFL/FTL with live edge detection, perspective straighten, and shadow-free scan enhancement; simplified My Roster to personal roster only with automatic local background sync.",
  },
  {
    ar: "إضافة جورني لوق كقسم أساسي في الشريط الرئيسي مع التحكم به من إعدادات القوائم، عرض صور JL و TFL/FTL المصوّرة من ماي سكجول فقط مربوطة بكل رحلة دون أزرار تصوير داخل الجورني لوق، وإزالة زر النسخ من FW عند إكمال السجل.",
    en: "Added Journey Log as a primary main-bar section controllable from Settings → Tabs & Menus, linked view-only JL & TFL/FTL photos captured from My Schedule only (no capture buttons inside Journey Log), and removed the Copy from FW button.",
  },
  {
    ar: "إضافة تصدير كامل بيانات النظام أو حسب القسم بصيغة JSON / CSV (Excel).",
    en: "Added full-system or per-section Data Export in JSON & Excel-ready CSV.",
  },
  {
    ar: "إضافة مسح جميع البيانات بتأكيدين مستقلين وحصره على المدير الرئيسي فقط.",
    en: "Added double-confirmed System Data Wipe restricted strictly to Primary Main Admin.",
  },
  {
    ar: "تحديث جدولي (My Schedule): السحب بالإصبع لتغيير الأشهر، أيقونات JL و TFL/FTL المصغرة للصور، وصلاحية عرض كل الرحلات (الافتراضي: المعيّنة فقط).",
    en: "My Schedule upgrade: touch swipe month navigation, compact JL & TFL/FTL photo icons, and view-all permission (default: assigned flights only).",
  },
  {
    ar: "تبسيط مصفوفة الصلاحيات وحصرها في قسم الأدوار فقط وإخفاؤها من إضافة المستخدم أو الطاقم.",
    en: "Simplified unified Permissions Matrix shown exclusively inside Roles (removed from Users & Crew forms).",
  },
  {
    ar: "دعم الدخول بالبصمة من الهاتف (WebAuthn) وإدارة التعريف من إعدادات كرو بورتال، مع فرض اللغة الموحدة (AR / EN / AR+EN).",
    en: "Added mobile-only Biometric WebAuthn login & enrollment in Crew Portal Settings, plus global AR/EN/Both language mode.",
  },
];

const A4_W = 794;
const A4_H = 1122;

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildPageHeader({ companyName, operatorCode, pageNum, totalPages, sectionTitle, sectionTag }) {
  return `
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0284c7;padding-bottom:10px;margin-bottom:14px;">
      <div style="display:flex;align-items:center;gap:10px;">
        <div style="background:#0f172a;color:#ffffff;font-family:monospace;font-weight:900;font-size:12px;padding:4px 10px;border-radius:6px;letter-spacing:1.5px;">
          ${escapeHtml(operatorCode || "AEROOPS")}
        </div>
        <div>
          <div style="font-size:13px;font-weight:800;color:#0f172a;">${escapeHtml(companyName)}</div>
          <div style="font-size:9.5px;color:#64748b;font-weight:600;">${escapeHtml(sectionTag)}</div>
        </div>
      </div>
      <div style="text-align:end;">
        <div style="font-size:12px;font-weight:800;color:#0284c7;">${escapeHtml(sectionTitle)}</div>
        <div style="font-size:9.5px;color:#64748b;font-family:monospace;">${SYSTEM_GUIDE_VERSION} · Page ${pageNum} / ${totalPages}</div>
      </div>
    </div>
  `;
}

function buildPageFooter({ generatedAt, companyName }) {
  return `
    <div style="margin-top:auto;padding-top:10px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;font-size:8.8px;color:#64748b;">
      <span>AeroOps Flight Operations Suite — System Guide ${SYSTEM_GUIDE_VERSION} (${SYSTEM_GUIDE_UPDATED_AT})</span>
      <span style="font-family:monospace;">${escapeHtml(companyName)} · ${escapeHtml(generatedAt)}</span>
    </div>
  `;
}

function renderCard({ title, badge, color = "#0284c7", bg = "#f8fafc", points = [] }) {
  const listHtml = points
    .map(
      (pt) => `
      <li style="margin-bottom:4.5px;line-height:1.45;font-size:10.1px;color:#334155;">
        <span style="color:${color};font-weight:800;margin-inline-end:4px;">•</span>
        ${escapeHtml(pt)}
      </li>`
    )
    .join("");
  return `
    <div style="background:${bg};border:1px solid #cbd5e1;border-top:3px solid ${color};border-radius:10px;padding:11px 12px;box-sizing:border-box;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;gap:8px;">
        <div style="font-size:11.6px;font-weight:800;color:#0f172a;">${escapeHtml(title)}</div>
        ${
          badge
            ? `<span style="font-size:8.5px;font-weight:800;color:${color};background:#ffffff;border:1px solid #cbd5e1;padding:2px 6px;border-radius:4px;white-space:nowrap;">${escapeHtml(
                badge
              )}</span>`
            : ""
        }
      </div>
      <ul style="margin:0;padding:0;list-style:none;">
        ${listHtml}
      </ul>
    </div>
  `;
}

function buildSingleLangPagesHtml({ settings = {}, lang = "ar", pageOffset = 0, totalPagesAll = 7 }) {
  const isAr = lang !== "en";
  const dir = isAr ? "rtl" : "ltr";
  const companyName =
    (isAr ? settings.companyNameAr : settings.companyName) ||
    settings.companyName ||
    settings.companyNameAr ||
    "AeroOps Flight Operations";
  const operatorCode = (settings.operatorCode || "AERO").toUpperCase();
  const logoUrl = toDisplayImageUrl(settings.logo);
  const generatedAt = new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC";

  const pageShell = (inner) => `
    <div data-pdf-page="1" dir="${dir}" style="width:${A4_W}px;height:${A4_H}px;background:#ffffff;color:#0f172a;padding:30px 32px;box-sizing:border-box;display:flex;flex-direction:column;font-family:'Tajawal','Cairo','Segoe UI',Tahoma,Arial,sans-serif;position:relative;overflow:hidden;">
      ${inner}
    </div>
  `;

  // PAGE 1 — Cover, Architecture, Security & What's New
  const page1 = pageShell(`
    <div style="background:linear-gradient(135deg,#0f172a 0%,#0369a1 100%);color:#ffffff;border-radius:14px;padding:24px 26px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:16px;">
      <div style="flex:1;">
        <div style="display:inline-block;background:rgba(255,255,255,0.16);border:1px solid rgba(255,255,255,0.3);padding:3px 10px;border-radius:5px;font-size:9.5px;font-weight:700;letter-spacing:1px;margin-bottom:8px;">
          OFFICIAL SYSTEM GUIDE · ${SYSTEM_GUIDE_VERSION} · ${SYSTEM_GUIDE_UPDATED_AT}
        </div>
        <h1 style="margin:0 0 6px 0;font-size:21px;font-weight:900;line-height:1.25;">
          ${isAr ? "الدليل الشامل لخدمات ومزايا منظومة العمليات الجوية وآلية عمل الإعدادات" : "AeroOps Flight Operations — Complete System, Features & Settings Guide"}
        </h1>
        <p style="margin:0;font-size:11px;color:#e0f2fe;line-height:1.48;">
          ${
            isAr
              ? "مرجع رسمي محدّث يغطي كافة الوحدات التشغيلية، بوابة الطاقم المتنقلة، الدخول بالبصمة، نظام الصلاحيات الموحّد، التصدير والنسخ الاحتياطي، وآلية عمل لوحة الإعدادات."
              : "Up-to-date official reference covering all operational modules, mobile Crew Portal, biometric login, unified RBAC permissions, backup/export, data reset, and Settings workflows."
          }
        </p>
      </div>
      <div style="width:82px;height:82px;background:#ffffff;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px;box-sizing:border-box;flex-shrink:0;">
        ${
          logoUrl
            ? `<img src="${escapeHtml(logoUrl)}" crossorigin="anonymous" style="max-width:64px;max-height:52px;object-fit:contain;" />`
            : `<div style="font-family:monospace;font-size:17px;font-weight:900;color:#0284c7;">${escapeHtml(operatorCode)}</div>`
        }
        <div style="font-size:8.5px;font-weight:800;color:#0f172a;font-family:monospace;margin-top:2px;">${escapeHtml(operatorCode)}</div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:9px;margin-bottom:13px;">
      ${[
        { num: "24+", lbl: isAr ? "وحدة تشغيلية متكاملة" : "Integrated Modules", clr: "#0284c7" },
        { num: "3-Tier", lbl: isAr ? "تخزين محلي وسحابي" : "Hybrid Cloud Storage", clr: "#059669" },
        { num: "AR/EN/BI", lbl: isAr ? "لغة موحدة لكل الأقسام" : "Unified Language Mode", clr: "#7c3aed" },
        { num: "WebAuthn", lbl: isAr ? "دخول بالبصمة من الهاتف" : "Mobile Biometric Login", clr: "#0f766e" },
      ]
        .map(
          (k) => `
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:9px 8px;text-align:center;">
          <div style="font-family:monospace;font-size:15px;font-weight:900;color:${k.clr};">${k.num}</div>
          <div style="font-size:9.5px;font-weight:700;color:#334155;margin-top:2px;">${k.lbl}</div>
        </div>`
        )
        .join("")}
    </div>

    <div style="font-size:12.5px;font-weight:800;color:#0f172a;margin-bottom:7px;border-bottom:1px solid #e2e8f0;padding-bottom:4px;">
      ${isAr ? "1. البنية المعمارية وتدفق البيانات السحابي" : "1. System Architecture & Cloud Persistence"}
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:11px;margin-bottom:13px;">
      ${renderCard({
        title: isAr ? "واجهة سريعة وتطبيق هاتف PWA" : "Zero-Latency Frontend & PWA",
        badge: "React + PWA",
        color: "#0284c7",
        points: isAr
          ? [
              "تطبيق ويب تقدمي قابل للتثبيت على الهاتف والكمبيوتر مع استجابة فورية للمس.",
              "ذاكرة تخزين محلية مؤقتة للإقلاع الفوري (0ms) وحماية ضد التداخل أثناء الحفظ.",
              "دخول آمن بالبصمة (Face ID / Touch ID / Fingerprint) متاح حصرياً على الهاتف.",
              "مزامنة فورية لحالة اللغة (عربي / إنجليزي / معاً) والثيم على جميع الأقسام.",
            ]
          : [
              "Installable mobile & desktop PWA with touch-optimized responsiveness.",
              "Instant 0ms cache hydration with Mutation Guard preventing stale overwrites.",
              "Mobile-only Biometric WebAuthn login (Face ID / Fingerprint) with in-app enrollment.",
              "Unified language mode (AR / EN / Both) & theme propagated globally across modules.",
            ],
      })}
      ${renderCard({
        title: isAr ? "تخزين سحابي متعدد الطبقات" : "Google Sheets, Drive & Firestore",
        badge: "Multi-Cloud",
        color: "#059669",
        points: isAr
          ? [
              "خادم Express يوفر مسارات آمنة: /api/gsheet و /api/drive-file و /api/biometric.",
              "تُخزن السجلات التشغيلية والإعدادات في Google Sheets + AppConfig السحابي.",
              "تُرفع الصور، التراخيص، الأدلة، الشعار والختم إلى Google Drive عبر بث آمن.",
              "مزامنة Firebase Firestore للأدوار السحابية، إعدادات واتساب، والإشعارات.",
            ]
          : [
              "Express server provides /api/gsheet, /api/drive-file, /api/biometric & email proxies.",
              "Operational tables and AppConfig keys persist reliably into Google Sheets.",
              "Manuals, photos, logos & stamps upload to Google Drive via same-origin streaming.",
              "Firebase Firestore secures cloud ACL roles, WhatsApp configs & notifications.",
            ],
      })}
    </div>

    <div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:10px;padding:11px 13px;margin-bottom:13px;">
      <div style="font-size:11px;font-weight:800;color:#0f172a;margin-bottom:7px;">
        ${isAr ? "مسار دورة العمل التشغيلية" : "End-to-End Flight Dispatch Lifecycle"}
      </div>
      <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:7px;text-align:center;">
        ${(isAr
          ? [
              { s: "1. الجاهزية", d: "الأسطول، CAMO/MEL، وصلاحية الطاقم" },
              { s: "2. التصاريح", d: "عبور وهبوط + استخراج OCR ذكي" },
              { s: "3. الجدولة", d: "إنشاء الرحلة، FTL، ومخطط واتساب" },
              { s: "4. التنفيذ", d: "بوابة الطاقم، GenDec، وخدمات الطيران" },
              { s: "5. التدقيق", d: "الجودة، التقارير، النسخ الاحتياطي" },
            ]
          : [
              { s: "1. Readiness", d: "Fleet, CAMO/MEL & Crew Currency" },
              { s: "2. Permits", d: "Overflight/Landing + AI OCR" },
              { s: "3. Dispatch", d: "Build Sector, FTL & WhatsApp Brief" },
              { s: "4. Execute", d: "Crew Portal, GenDec & Flight Svcs" },
              { s: "5. Audit", d: "Quality, Reports & System Backup" },
            ]
        )
          .map(
            (st) => `
          <div style="background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;padding:7px 5px;">
            <div style="font-size:10px;font-weight:800;color:#0284c7;margin-bottom:3px;">${st.s}</div>
            <div style="font-size:8.6px;color:#475569;line-height:1.3;">${st.d}</div>
          </div>`
          )
          .join("")}
      </div>
    </div>

    ${renderCard({
      title: isAr
        ? `أحدث التحديثات المضافة (${SYSTEM_GUIDE_VERSION} · ${getAllPermissionKeys().length} صلاحية نشطة)`
        : `Latest System Updates (${SYSTEM_GUIDE_VERSION} · ${getAllPermissionKeys().length} Active Permissions)`,
      badge: SYSTEM_GUIDE_UPDATED_AT,
      color: "#7c3aed",
      bg: "#faf5ff",
      points: SYSTEM_GUIDE_CHANGELOG.map((item) => (isAr ? item.ar : item.en)),
    })}

    ${buildPageFooter({ generatedAt, companyName })}
  `);

  // PAGE 2 — Flight Operations, Quick Hub, GenDec, Loadsheet, FTL, Airports
  const page2 = pageShell(`
    ${buildPageHeader({
      companyName,
      operatorCode,
      pageNum: pageOffset + 2,
      totalPages: totalPagesAll,
      sectionTitle: isAr ? "إدارة العمليات الجوية والرحلات" : "Flight Operations & Dispatch",
      sectionTag: isAr ? "القسم التشغيلي الأول" : "CORE FLIGHT OPERATIONS",
    })}

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:11px;margin-bottom:12px;">
      ${renderCard({
        title: isAr ? "لوحات التحكم المسماة (Dashboards)" : "Executive & Named Dashboards",
        badge: "KPI Boards",
        color: "#0284c7",
        points: isAr
          ? [
              "لوحة قيادة تفاعلية قابلة لإعادة الترتيب بالسحب والإفلات حسب احتياج كل قسم.",
              "إنشاء وتسمية عدة لوحات (الجودة، العمليات، الإدارة العليا، المبيعات) من الإعدادات.",
              "عرض لحظي لحالة الرحلات اليومية، جاهزية الأسطول، والتراخيص القريبة الانتهاء.",
            ]
          : [
              "Drag-and-drop executive dashboards customized per department.",
              "Create & name multiple scoped boards (Ops, Quality, Sales, Executive) in Settings.",
              "Live KPI cards for daily legs, fleet serviceability & expiring documents.",
            ],
      })}
      ${renderCard({
        title: isAr ? "جدول الرحلات والعمليات السريعة" : "Schedule Board & Mobile Quick Ops",
        badge: "Operations",
        color: "#0369a1",
        points: isAr
          ? [
              "واجهة عمليات مبسّطة للهاتف: مطار الإقلاع والهبوط متوازيان، والتوقيت بجانب عدد الركاب واختيار PAX/FERRY.",
              "حالات الرحلة الموحّدة والمبسطة: Scheduled و Confirmed و Cancelled فقط.",
              "زر حفظ أسفل النموذج وبجانبه عرض نموذج الرحلة المنظم ومشاركة الجدول عبر WhatsApp.",
              "إرسال تنبيهات تلقائية للطاقم عند التعيين أو التحديث مع تتبع كامل لتغييرات الرحلة.",
            ]
          : [
              "Streamlined mobile Quick Ops: parallel DEP/ARR, time alongside PAX count & PAX/FERRY toggle.",
              "Simplified flight statuses strictly set to Scheduled, Confirmed & Cancelled.",
              "Bottom Save button paired with formatted Schedule preview & WhatsApp sharing.",
              "Automated crew notifications on assignment, schedule change, or cancellation.",
            ],
      })}
      ${renderCard({
        title: isAr ? "متابعة الرحلات والمنعطفات (Flight Following)" : "Flight Following & Movement Watch",
        badge: "Ops Watch",
        color: "#0d9488",
        points: isAr
          ? [
              "مراقبة حية لحالة الرحلات الجوية والأرضية وتحديثات التأخير وأوقات Block.",
              "دعم كامل لتوقيت زولو (UTC) والتوقيت المحلي بنظام 12H/24H.",
              "تسجيل أوقات Off-Block / Airborne / Touchdown / On-Block واستهلاك الوقود.",
            ]
          : [
              "Live watch board for airborne and turnaround sectors, delays & slots.",
              "Unified Zulu (UTC) & local clock supporting 12H/24H display modes.",
              "Digital telemetry logging of OOOI times and fuel uplift/burn.",
            ],
      })}
      ${renderCard({
        title: isAr ? "الإقرار العام الإلكتروني (GenDec)" : "General Declaration (GenDec)",
        badge: "ICAO Annex 9",
        color: "#4f46e5",
        points: isAr
          ? [
              "تظهر أداة GenDec في مقدمة قائمة النماذج التشغيلية بالأسفل لسرعة الوصول.",
              "ضبط تلقائي لجميع البيانات داخل المربعات المخصصة دون قص أو تجاوز للحدود.",
              "تضمين تلقائي للشعار والختم الرسمي للشركة مع طباعة وتنزيل PDF فوري.",
            ]
          : [
              "Positioned at the top of the operational forms launcher for instant access.",
              "All generated text fits strictly inside its designated boxes without clipping.",
              "Auto-embeds company logo & official stamp ready for customs PDF/print.",
            ],
      })}
      ${renderCard({
        title: isAr ? "فلايت بلان واللودشيت (Loadsheet)" : "Flight Plan, Performance & Loadsheet",
        badge: "W&B / Perf",
        color: "#d97706",
        points: isAr
          ? [
              "حسابات الوزن والتوازن (Weight & Balance) مع سجل إعدادات مخصص لكل طائرة.",
              "جلب نشرات الطقس الحية (METAR) وحساب بيانات الإقلاع والهبوط من الرحلة أو يدوياً.",
              "دعم النماذج المؤجرة (ACMI / Wet / Dry / Charter) وربطها بالجدول والتقارير.",
            ]
          : [
              "Per-aircraft Weight & Balance configurations with saved loadsheet records.",
              "Live METAR weather integration for runway performance from flights or manual entry.",
              "Integrated Leased Flight models (ACMI / Wet / Dry / Charter) linked to reports.",
            ],
      })}
      ${renderCard({
        title: isAr ? "حدود الطيران (FTL) ودليل المطارات" : "FTL Rules Engine & Airports DB",
        badge: "250+ ICAO",
        color: "#0284c7",
        points: isAr
          ? [
              "دعم معايير EASA و FAA و ICAO أو إعداد قواعد CUSTOM مخصصة من الإعدادات.",
              "حساب تلقائي لساعات الواجب FDP والساعات التراكمية (7/28/365) وفترات الراحة.",
              "قاعدة بيانات مطارات قابلة للتحديث مع المدارج، الارتفاع، NOTAMs، ودليل الاتصال السريع.",
            ]
          : [
              "Supports EASA, FAA, ICAO or fully CUSTOM FTL thresholds configurable in Settings.",
              "Automated FDP, cumulative flight hours (7/28/365) & minimum rest verification.",
              "Expandable aerodrome database with runways, elevation, NOTAMs & contact directory.",
            ],
      })}
    </div>

    ${buildPageFooter({ generatedAt, companyName })}
  `);

  // PAGE 3 — Fleet, CAMO/MEL, Crew & Mobile Crew Portal
  const page3 = pageShell(`
    ${buildPageHeader({
      companyName,
      operatorCode,
      pageNum: pageOffset + 3,
      totalPages: totalPagesAll,
      sectionTitle: isAr ? "الأسطول والصيانة وبوابة الطاقم (Crew Portal)" : "Fleet, CAMO/MEL & Crew Portal",
      sectionTag: isAr ? "القسم التشغيلي الثاني" : "FLEET & MOBILE CREW PORTAL",
    })}

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:11px;margin-bottom:12px;">
      ${renderCard({
        title: isAr ? "الأسطول والصيانة المستمرة (CAMO/MEL)" : "Fleet Registry, CAMO & MEL",
        badge: "Airworthiness",
        color: "#e11d48",
        points: isAr
          ? [
              "ملف متكامل لكل طائرة يشمل التسجيل، الطراز، MSN، الساعات TAH، والدورات TAC.",
              "تنبيهات انتهاء الشهادات (COA، ARC، التأمين، الضوضاء، اللاسلكي) قبل موعدها.",
              "متابعة الفحوصات الدورية وإدارة بنود MEL بالفئات (Cat A/B/C/D) وربطها بحالة الطائرة.",
            ]
          : [
              "Full tail records: type, MSN, airframe hours (TAH), cycles (TAC) & home base.",
              "Color-coded expiry alerts for COA, ARC, insurance, noise & radio certificates.",
              "Scheduled CAMO checks & Cat A/B/C/D MEL deferrals tied to Dispatch readiness.",
            ],
      })}
      ${renderCard({
        title: isAr ? "إدارة الطواقم والتراخيص (Crew)" : "Crew Records & Licenses",
        badge: "Personnel",
        color: "#059669",
        points: isAr
          ? [
              "ملفات الطيارين والضيافة والكادر الفني مع الوظائف الثانوية والطائرات المؤهلة.",
              "متابعة تواريخ انتهاء الرخص، الشهادات الطبية، الجوازات، والتأشيرات والمرفقات.",
              "فصل كامل بين بيانات الطاقم التشغيلية وإدارة الصلاحيات (تُدار الصلاحيات في الأدوار فقط).",
            ]
          : [
              "Cockpit, cabin & technical crew profiles with secondary roles & qualified aircraft.",
              "Track licenses, medicals, passports, visas & Drive-linked certificates.",
              "Clean separation: zero permission clutter inside Crew add/edit screens (Roles only).",
            ],
      })}
      ${renderCard({
        title: isAr ? "واجهة كرو بورتال المنظمة للهاتف" : "Redesigned Mobile Crew Portal",
        badge: "Mobile UX",
        color: "#7c3aed",
        points: isAr
          ? [
              "شريط رئيسي نظيف يحتوي فقط على الرئيسية (Home) وأيقونة الإشعارات، ونقل باقي القوائم للشريط الجانبي.",
              "القائمة الجانبية تعرض: دايل الاتصال، الاتصال بالباركود (QR أسفل القائمة)، دليل المطارات، والإعدادات.",
              "قسم الإعدادات داخل البورتال يضم: الثيمات، اللغة (AR/EN/معاً)، تغيير الرقم السري، وتعريف البصمة.",
              "تبسيط واجهة FTL في البورتال لتعرض فقط معلومات وحدود الطاقم المعين بشكل واضح ومباشر.",
            ]
          : [
              "Clean primary bar retaining Home & Notifications; all modules neatly organized in sidebar menu.",
              "Sidebar includes Quick Dial, QR Login/Call (bottom), Airport Directory & unified Settings.",
              "Portal Settings houses Themes, Language (AR/EN/Both), Change Password & Biometric setup.",
              "Simplified FTL view displaying only assigned crew member's key hours & legal limits.",
            ],
      })}
      ${renderCard({
        title: isAr ? "جدولي (My Schedule) الجديد" : "Enhanced My Schedule View",
        badge: "Swipe + Photos",
        color: "#0284c7",
        points: isAr
          ? [
              "التنقل بين الأشهر بالسحب يميناً أو يساراً بالإصبع مباشرة بدون الضغط على الأسهم.",
              "عند فتح تفاصيل الرحلة تظهر أيقونتان صغيرتان: جورني لوق (JL) و تي إف إل (TFL/FTL) مع عداد الصور.",
              "بالضغط على أي أيقونة تُفتح نافذة التصوير ورفع الصور والملاحظات والمعاينة والتحميل.",
              "صلاحية جديدة (عرض كل الرحلات في جدولي): الافتراضي دائماً عرض الرحلات المعيّنة فقط.",
            ]
          : [
              "Swipe left/right by finger to switch months smoothly without pressing arrow buttons.",
              "Flight details feature compact JL & TFL/FTL icon buttons showing photo counts.",
              "Tap either icon to expand/collapse camera capture, upload, notes & gallery preview.",
              "New portal.schedule_view_all permission — defaults strictly to Assigned Flights Only.",
            ],
      })}
    </div>

    <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:11px 13px;">
      <div style="font-size:11px;font-weight:800;color:#0f172a;margin-bottom:5px;">
        ${isAr ? "الدخول بالبصمة من الهاتف فقط (Biometric WebAuthn)" : "Mobile-Only Biometric Authentication (WebAuthn)"}
      </div>
      <div style="font-size:9.9px;color:#334155;line-height:1.5;">
        ${
          isAr
            ? "يدعم النظام تسجيل الدخول السريع ببصمة الوجه أو الإصبع على الهواتف الذكية فقط (يُخفى على أجهزة سطح المكتب). يقوم المستخدم بتعريف بصمته أولاً من: كرو بورتال ← القائمة ← الإعدادات ← الدخول بالبصمة، مع إمكانية إلغاء الربط في أي وقت وحفظ مفاتيح التحقق بأمان على الخادم."
            : "Smartphone users can sign in rapidly using Face ID or Fingerprint (hidden automatically on desktop browsers). Enroll securely via Crew Portal → Menu → Settings → Biometric Login, with instant revoke support backed by server-side WebAuthn verification."
        }
      </div>
    </div>

    ${buildPageFooter({ generatedAt, companyName })}
  `);

  // PAGE 4 — Flight/Ground Services, Permits, AI OCR, Manuals, Forms & Documents
  const page4 = pageShell(`
    ${buildPageHeader({
      companyName,
      operatorCode,
      pageNum: pageOffset + 4,
      totalPages: totalPagesAll,
      sectionTitle: isAr ? "خدمات الطيران، التصاريح، الماسح الذكي والأدلة" : "Flight Services, Permits, OCR & Manuals",
      sectionTag: isAr ? "القسم التشغيلي الثالث" : "GROUND SERVICES & DOCUMENTS",
    })}

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:11px;margin-bottom:12px;">
      ${renderCard({
        title: isAr ? "خدمات الطيران والمتابعة الأرضية (Flight Services)" : "Flight & Ground Services Tracker",
        badge: "Live Auto-Sync",
        color: "#0d9488",
        points: isAr
          ? [
              "واجهة هاتف مبسّطة: اختيار الرحلة فقط لعرض ومتابعة تحديثات الخدمات الأرضية تلقائياً وبشكل مباشر.",
              "توليد موفمنت الوصول (Arrival Movement) يظهر مباشرة تحت عدد الركاب لسهولة الاستخدام.",
              "فلاتر منظمة ومبسطة وإزالة مبدل اللغة المحلي ليتبع تلقائياً لغة المنظومة الموحدة.",
              "سجل تسليم واستلام محفوظ سحابياً لكل رحلة مع إشعارات مخصصة حسب القسم.",
            ]
          : [
              "Mobile-first selector: pick a flight to monitor live ground service updates automatically.",
              "Arrival Movement generator placed right under the passenger count field.",
              "Streamlined filters following the global system language mode automatically.",
              "Durable cloud handover logs with department-scoped notifications.",
            ],
      })}
      ${renderCard({
        title: isAr ? "التصاريح الدولية (Permits)" : "Overflight & Landing Permits",
        badge: "Civil Aviation",
        color: "#0284c7",
        points: isAr
          ? [
              "إدارة طلبات وحالات تصاريح العبور والهبوط والتوقف الفني حسب الدولة والرحلة.",
              "حفظ أرقام الموافقات، فترات الصلاحية، وقوالب الطلبات الرسمية مع الطائرات البديلة.",
              "توليد وتصدير ملفات الطلبات وربطها المباشر بجدول الرحلات.",
            ]
          : [
              "Manage Overflight, Landing & Technical Stop permits per country and flight.",
              "Store approval numbers, validity windows, CAA templates & spare aircraft catalogs.",
              "One-click application rendering linked directly to Dispatch sectors.",
            ],
      })}
      ${renderCard({
        title: isAr ? "الماسح الذكي بالذكاء الاصطناعي (AI OCR)" : "AI Document & Form Extractor",
        badge: "Server-Side AI",
        color: "#7c3aed",
        points: isAr
          ? [
              "قراءة ملفات PDF وصور التصاريح والوثائق واستخراج البيانات آلياً لتقليل الإدخال اليدوي.",
              "المساعد الذكي للنظام (AI Assistant) متاح من الإعدادات للبحث وشرح النظام والمساعدة بالتنسيق.",
              "جميع طلبات الذكاء الاصطناعي تتم بأمان عبر الخادم دون كشف أي مفاتيح بالمتصفح.",
            ]
          : [
              "Extract structured fields from permit approvals and aviation PDFs/images.",
              "Built-in AI Assistant inside Settings for system guidance and layout help.",
              "All AI requests execute securely via server-side routes with zero exposed keys.",
            ],
      })}
      ${renderCard({
        title: isAr ? "الأدلة، النماذج وخزينة الوثائق" : "Manuals, Operational Forms & Vault",
        badge: "Document Control",
        color: "#059669",
        points: isAr
          ? [
              "مكتبة أدلة OM-A / OM-B / MEL / SOP مع رقم الإصدار وسجل تدقيق خاص وعرض PDF مباشر.",
              "قسم المستندات الخاصة (Special Documents) لتخصيص الحقول وربط النماذج بالجدول.",
              "خزينة الوثائق المركزية مصنفة حسب الإدارة بصلاحيات دقيقة وتخزين سحابي في Drive.",
            ]
          : [
              "Manuals vault (OM-A, OM-B, MEL, SOP) with revision logs and inline PDF preview.",
              "Special Documents builder for mapping operational forms to flight schedules.",
              "Centralized department-scoped Documents Hub backed by Google Drive storage.",
            ],
      })}
    </div>

    ${buildPageFooter({ generatedAt, companyName })}
  `);

  // PAGE 5 — Catering, Quality, Roster/Standby/Leave, Training, Sales & Top Management
  const page5 = pageShell(`
    ${buildPageHeader({
      companyName,
      operatorCode,
      pageNum: pageOffset + 5,
      totalPages: totalPagesAll,
      sectionTitle: isAr ? "التموين، الجودة، الموارد البشرية، المبيعات والإدارة العليا" : "Catering, Quality, Workforce & Management",
      sectionTag: isAr ? "القسم التشغيلي الرابع" : "LOGISTICS, COMPLIANCE & EXECUTIVE",
    })}

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:11px;margin-bottom:12px;">
      ${renderCard({
        title: isAr ? "التموين والمخزن الجاف (Catering & Dry Store)" : "Catering & Dry Store Ledger",
        badge: "Inflight",
        color: "#d97706",
        points: isAr
          ? [
              "إدارة قوائم الوجبات وقوالب التموين وأصناف المخزن الجاف على الطائرات.",
              "دفتر حركة آلي (Ledger) لحساب الوارد والمنصرف والرصيد الحالي لكل رحلة.",
              "إصدار طلبات التموين جاهزة للطباعة حسب عدد الركاب والطاقم.",
            ]
          : [
              "Manage catering menus, templates and aircraft Dry Store inventories.",
              "Automated stock ledger computing in/out movements and live balances.",
              "Printable catering dispatch orders matched to PAX & crew counts.",
            ],
      })}
      ${renderCard({
        title: isAr ? "الجودة والسلامة (Quality & Compliance)" : "Quality Audits & Safety (QMS)",
        badge: "QMS / SMS",
        color: "#7c3aed",
        points: isAr
          ? [
              "تسجيل عمليات التدقيق الداخلي والخارجي والملاحظات وخطط الإغلاق التصحيحية CAPA.",
              "لوحة جودة مخصصة لمتابعة نسب الإغلاق ومؤشرات الامتثال التشغيلي.",
              "ربط النتائج بسجل التدقيق المركزي لمتابعة الالتزام قبل الموعد النهائي.",
            ]
          : [
              "Track internal/external audits, non-conformities & corrective CAPA plans.",
              "Dedicated customizable Quality Dashboard for compliance oversight.",
              "Connected with central audit history and closure deadline alerts.",
            ],
      })}
      ${renderCard({
        title: isAr ? "المناوبات والاحتياط والإجازات والتدريب" : "Roster, Standby, Leave & Training",
        badge: "Workforce",
        color: "#0284c7",
        points: isAr
          ? [
              "مجموعات مناوبة مخصصة (Roster Groups) وساعات احتياط Standby مرتبطة بـ FTL.",
              "دورة طلب واعتماد الإجازات السنوية والمرضية مع تحديث التوفر تلقائياً.",
              "متابعة الدورات الإلزامية (OPC/LPC, SEP, DGR, CRM, AvSec) بتنبيهات استباقية.",
            ]
          : [
              "Named Roster Groups and Standby callouts synced with crew FTL status.",
              "Structured Leave request/approval workflow reflecting on scheduling.",
              "Recurrent training tracker (OPC/LPC, SEP, DGR, CRM, AvSec) with alerts.",
            ],
      })}
      ${renderCard({
        title: isAr ? "المبيعات والرحلات العارضة والإدارة العليا" : "Sales, Charter & Top Management",
        badge: "Executive",
        color: "#059669",
        points: isAr
          ? [
              "إدارة عروض الأسعار، الرحلات العارضة، عقود العملاء، ومؤشرات الإيرادات.",
              "مركز الإدارة العليا للتوجيهات الإدارية، الموافقات المالية والتشغيلية، والأهداف الاستراتيجية.",
              "محرك تقارير شامل يدعم التصدير الفوري إلى CSV/Excel و PDF.",
            ]
          : [
              "Charter sales pipeline, client contracts, quotes & revenue analytics.",
              "Top Management Hub for directives, approvals, strategic targets & memos.",
              "Unified Reports engine exporting cleanly to Excel/CSV and A4 PDF.",
            ],
      })}
    </div>

    ${buildPageFooter({ generatedAt, companyName })}
  `);

  // PAGE 6 — Security, Simplified Roles-Only Permissions, Notifications & Comms
  const page6 = pageShell(`
    ${buildPageHeader({
      companyName,
      operatorCode,
      pageNum: pageOffset + 6,
      totalPages: totalPagesAll,
      sectionTitle: isAr ? "الصلاحيات المبسطة، الإشعارات والاتصالات" : "Roles-Only Permissions, Alerts & Comms",
      sectionTag: isAr ? "الحوكمة والأمان" : "GOVERNANCE & COMMUNICATIONS",
    })}

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:11px;margin-bottom:12px;">
      ${renderCard({
        title: isAr ? "الصلاحيات المبسطة (في الأدوار فقط)" : "Simplified Roles-Only Permissions",
        badge: "Unified RBAC",
        color: "#0f172a",
        points: isAr
          ? [
              "تم تبسيط مصفوفة الصلاحيات وتنظيمها بوضوح (الكل / واجهة الكمبيوتر / كرو بورتال) مع شارات (عرض / تحكم).",
              "تظهر الصلاحيات وتُعدّل حصرياً عند إضافة أو تعديل دور (Role) في قسم الأدوار فقط.",
              "تم إخفاء جميع قوائم الصلاحيات من شاشات إضافة المستخدم أو عضو الطاقم لمنع التضارب والتكرار.",
              "يرث كل مستخدم صلاحيات دوره تلقائياً، مع دعم صلاحية portal.schedule_view_all و security.data_export.",
            ]
          : [
              "Clean single Permissions Matrix grouped by scope (All / Desktop / Crew Portal) with Read/Write tags.",
              "Permissions appear & are edited EXCLUSIVELY inside Roles — single source of truth.",
              "Removed all permission checkboxes/overrides from User & Crew add/edit screens.",
              "Users inherit role permissions cleanly (incl. portal.schedule_view_all & security.data_export).",
            ],
      })}
      ${renderCard({
        title: isAr ? "نظام الإشعارات المخصص حسب القسم" : "Department-Scoped Notifications",
        badge: "Per-Dept",
        color: "#7c3aed",
        points: isAr
          ? [
              "لكل قسم نظام إشعارات مستقل يُحدد من صلاحيات الدور (الرحلات، الطاقم، الصيانة، التصاريح، التموين...).",
              "تنبيهات صوتية مدمجة وإشعارات شاشة القفل (Push Notifications) قابلة للتجربة والتحكم.",
              "سجل إشعارات مركزي مع إمكانية التصفية والمسح من إعدادات الأصوات والإشعارات.",
            ]
          : [
              "Dedicated notification streams per department controlled via Role permissions.",
              "Built-in Web Audio alert chimes and browser/mobile Push notifications with live test.",
              "Central notification history with quick review and clear options.",
            ],
      })}
      ${renderCard({
        title: isAr ? "الاتصالات: البريد وواتساب" : "SMTP Email & WhatsApp Gateway",
        badge: "Omni-Channel",
        color: "#059669",
        points: isAr
          ? [
              "تعدد حسابات البريد المرسل (SMTP / Gmail / Office 365) مع زر اختبار فوري للاتصال.",
              "بوابة واتساب تدعم Meta Cloud API و Apps Script Webhook والروابط المباشرة.",
              "مشاركة سريعة لجداول الرحلات والتنبيهات المباشرة للطاقم.",
            ]
          : [
              "Multi-sender SMTP configuration (Gmail, O365, Custom) with live test.",
              "WhatsApp integration via Meta Cloud API, Apps Script Relay or direct wa.me links.",
              "One-tap dispatch schedule formatting & crew broadcast messages.",
            ],
      })}
      ${renderCard({
        title: isAr ? "سجل الدخول والتدقيق الأمني" : "Login History & Compliance Audit",
        badge: "Traceability",
        color: "#e11d48",
        points: isAr
          ? [
              "سجل تسجيلات الدخول (Login History) يرصد الحساب، الجهاز، المتصفح، الوقت، وحالة الدخول.",
              "سجل النشاطات (Audit Log) يوثّق التعديلات الحساسة وعمليات التصدير ومسح النظام.",
              "إمكانية التصدير السريع للسجلات بصيغة CSV/Excel للمراجعة الأمنية والتفتيش.",
            ]
          : [
              "Login History captures account, device, browser, timestamps & sign-in outcomes.",
              "Audit Log records critical mutations, data exports & system reset events.",
              "Export compliance logs directly to Excel-ready CSV for CAA inspections.",
            ],
      })}
    </div>

    ${buildPageFooter({ generatedAt, companyName })}
  `);

  // PAGE 7 — Complete Settings Operating Guide, Data Export & Primary Admin Wipe
  const page7 = pageShell(`
    ${buildPageHeader({
      companyName,
      operatorCode,
      pageNum: pageOffset + 7,
      totalPages: totalPagesAll,
      sectionTitle: isAr ? "آلية عمل الإعدادات، تصدير البيانات ومسح النظام" : "Settings Manual, Data Export & Safe Reset",
      sectionTag: isAr ? "دليل الإدارة الكامل" : "ADMIN SETTINGS & DATA GOVERNANCE",
    })}

    <div style="font-size:11.5px;font-weight:800;color:#0f172a;margin-bottom:7px;border-bottom:1px solid #e2e8f0;padding-bottom:4px;">
      ${isAr ? "تصنيفات لوحة الإعدادات الرئيسية (6 مجموعات منظمة)" : "The 6 Main Settings Control Categories"}
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;">
      ${renderCard({
        title: isAr ? "1. النظام والمظهر واللغة" : "1. System, Language & Themes",
        badge: "General / UI",
        color: "#4f46e5",
        points: isAr
          ? [
              "عام والهوية: اسم الشركة، رمز المشغل، الشعار والختم الرسمي، وتنزيل دليل النظام (AR / EN / AR+EN).",
              "اللغة الموحدة: التبديل من الشريط العلوي (AR / EN / AR+EN) يطبّق اللغة على كافة الأقسام فوراً.",
              "المظهر والثيمات، تخصيص وتسمية اللوحات، والأصوات والإشعارات.",
            ]
          : [
              "General: company name, operator code, logo/stamp & bilingual Guide PDF downloads.",
              "Global Language switch (AR / EN / AR+EN) enforces language across every module.",
              "Themes & layout, Named Dashboards customization, Sounds & Push alerts.",
            ],
      })}
      ${renderCard({
        title: isAr ? "2. الأسطول والعمليات & 3. الأطقم" : "2. Fleet & Ops / 3. Crew Master",
        badge: "Master Data",
        color: "#0284c7",
        points: isAr
          ? [
              "سجل الأسطول الرئيسي، أوضاع الرحلات والطائرات، نماذج التأجير، قواعد FTL، قاعدة المطارات والمستندات الخاصة.",
              "سجل الأطقم الرئيسي والوظائف والمسميات الجوية (CPT, FO, FA...).",
            ]
          : [
              "Fleet master registry, flight/aircraft statuses, lease templates, FTL rules, airports & Special Docs.",
              "Crew master registry and customizable cockpit/cabin/ground position codes.",
            ],
      })}
      ${renderCard({
        title: isAr ? "4. الحسابات والصلاحيات & 5. الاتصالات" : "4. Accounts & Roles / 5. Comms",
        badge: "RBAC + Comms",
        color: "#059669",
        points: isAr
          ? [
              "المستخدمون (تحديد واجهة الدخول فقط)، الأقسام، الوحدات التشغيلية، الأدوار (الوحيدة لتعديل الصلاحيات).",
              "البريد الإلكتروني SMTP، بوابة واتساب، وإعدادات ربط API.",
            ]
          : [
              "Users (login mode only), Departments, Operational Units & Roles (exclusive permission editing).",
              "SMTP Email sender accounts, WhatsApp portal & API webhook settings.",
            ],
      })}
      ${renderCard({
        title: isAr ? "6. الأمان، التدقيق، التصدير ومسح البيانات" : "6. Security, Export & Data Wipe",
        badge: "NEW · Safety",
        color: "#e11d48",
        points: isAr
          ? [
              "سجل تسجيلات الدخول وسجل النشاطات والتدقيق الأمني.",
              "تبويب (تصدير ومسح البيانات): لتصدير جميع البيانات أو اختيار أقسام محددة ونسخ النظام احتياطياً.",
            ]
          : [
              "Login History & Compliance Audit Log monitoring.",
              "Export & Data Wipe tab: export full system or selected sections, plus safe reset.",
            ],
      })}
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:11px;margin-bottom:12px;">
      ${renderCard({
        title: isAr ? "آلية تصدير بيانات النظام (Export)" : "How System Data Export Works",
        badge: "JSON / CSV",
        color: "#0f766e",
        bg: "#f0fdfa",
        points: isAr
          ? [
              "اختر نطاق التصدير: (كل الأقسام) للنسخة الكاملة أو (اختيار حسب القسم) لتحديد جداول معينة.",
              "صيغة JSON تحفظ نسخة كاملة بدون فقدان أي حقول أو إعدادات داخل ملف واحد.",
              "صيغة CSV / Excel تصدّر كل قسم بترميز UTF-8 متوافق تماماً مع العربية في Excel.",
              "اضغط (تحديث الأعداد) لقراءة العدد الحي من السحابة، أو استخدم زر CSV السريع بجانب كل قسم.",
            ]
          : [
              "Pick scope: All Sections for a full backup or By Section for targeted tables.",
              "JSON saves one lossless snapshot preserving all fields, nested data & configs.",
              "CSV / Excel outputs UTF-8 BOM files opening cleanly with Arabic in Microsoft Excel.",
              "Use Refresh Counts for live cloud totals or the quick CSV icon beside any section.",
            ],
      })}
      ${renderCard({
        title: isAr ? "آلية مسح جميع البيانات (للمدير الرئيسي فقط)" : "Double-Confirmed Wipe (Primary Admin Only)",
        badge: "2-Step Lock",
        color: "#dc2626",
        bg: "#fef2f2",
        points: isAr
          ? [
              "مقفل برمجياً ولا يظهر التنفيذ إلا لحساب المدير الرئيسي للمنظومة فقط (لا يمكن لمشرف فرعي استخدامه).",
              "يتيح خيارين للحماية: الاحتفاظ بحساب المدير الرئيسي ودور superAdmin، والاحتفاظ بإعدادات الشركة والشعار.",
              "التأكيد الأول (1/2): مراجعة نطاق المسح والموافقة على أن الإجراء دائم ولا يمكن التراجع عنه.",
              "التأكيد الثاني (2/2): كتابة عبارة (مسح الكل) أو (DELETE ALL) يدوياً لتفعيل زر المسح النهائي.",
            ]
          : [
              "Strictly locked to the Primary Main Admin account (blocked for secondary superAdmins).",
              "Safety toggles let you keep Primary Admin/superAdmin role & Company Settings intact.",
              "Confirmation 1/2: review exact section count & acknowledge permanent deletion.",
              "Confirmation 2/2: manually type DELETE ALL (or مسح الكل) to unlock final execution.",
            ],
      })}
    </div>

    <div style="background:#f0f9ff;border:1px solid #7dd3fc;border-radius:10px;padding:11px 13px;">
      <div style="font-size:11px;font-weight:800;color:#0369a1;margin-bottom:4px;">
        ${isAr ? "توصية تشغيلية دورية (Backup & Guide Checklist)" : "Recommended Admin Operating Checklist"}
      </div>
      <div style="font-size:9.6px;color:#0f172a;line-height:1.5;">
        ${
          isAr
            ? "1. خذ نسخة احتياطية JSON أسبوعياً من (الإعدادات ← الأمان والتدقيق ← تصدير ومسح البيانات).  •  2. اضبط جميع الصلاحيات من قسم (الأدوار) فقط.  •  3. حمّل دليل النظام المحدّث باللغتين بعد كل تحديث لتوزيعه على الطاقم والعمليات.  •  4. قبل أي مسح للنظام استخدم زر (تحميل نسخة احتياطية أولاً)."
            : "1. Export a weekly JSON backup from Settings → Security → Export & Data Wipe.  •  2. Manage all permissions exclusively inside Roles.  •  3. Download the latest bilingual System Guide PDF after each update for crew/ops teams.  •  4. Always click Backup First (JSON) before any system wipe."
        }
      </div>
    </div>

    ${buildPageFooter({ generatedAt, companyName })}
  `);

  // PAGE 8 — Complete FTL Engine, Standby, Split Duty, Custom / EASA / FAA & References
  const page8 = pageShell(`
    ${buildPageHeader({
      companyName,
      operatorCode,
      pageNum: pageOffset + 8,
      totalPages: totalPagesAll,
      sectionTitle: isAr ? "دليل محرك FTL المتقدم والمراجع التنظيمية" : "FTL Engine, Rules & Regulatory References",
      sectionTag: isAr ? "كتيب تعليمات حدود الطيران والخدمة" : "FTL HANDBOOK & REFERENCES",
    })}

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:11px;">
      ${renderCard({
        title: isAr ? "1. معايير الحساب المدعومة (EASA / FAA / ICAO / CUSTOM)" : "1. Supported Regulatory Profiles",
        badge: "Multi-Standard",
        color: "#0284c7",
        points: isAr
          ? [
              "EASA (ORO.FTL): جدول أوقات الحضور (06–13: 13:00 | 14–16: 12:30 | 17–21: 11:30 | ليلاً: 11:00) وخصم 30 د لكل قطاع بعد الثاني.",
              "FAA (14 CFR Part 117): حدود نافذة RAP/Table B (ذروة 14:00 صباحاً وحتى 09:00 ليلاً، وسقف مطلق 14 ساعة غير معزز).",
              "ICAO (Annex 6): معايير دولية قياسية نهارية/ليلية للأساطيل الدولية.",
              "CUSTOM (OM-A): تعديل حر وكامل لجميع الحدود والعتبات والنسب في الإعدادات دون المساس بالمعايير الرسمية.",
            ]
          : [
              "EASA (ORO.FTL): Report window table (06–13: 13:00 | 14–16: 12:30 | 17–21: 11:30 | night: 11:00), -30m per sector above 2.",
              "FAA (14 CFR Part 117): Unaugmented Table B windows (14:00 peak down to 09:00 WOCL, 14h cap, no standard Split/Planned Ext).",
              "ICAO (Annex 6): Baseline day/night duty framework for international operators.",
              "CUSTOM (OM-A): Edit every limit, threshold, credit % and absolute cap inside Settings → FTL Rules.",
            ],
      })}
      ${renderCard({
        title: isAr ? "2. الاحتياط (Standby) والتأقلم (Acclimatisation)" : "2. Standby & Acclimatisation Logic",
        badge: "NONE / APT / HOME",
        color: "#d97706",
        points: isAr
          ? [
              "AIRPORT Standby: يبدأ احتساب مرجع FDP من بداية الانتظار، ويُخصم أي تجاوز فوق العتبة (الافتراضي 4 ساعات / 240 د).",
              "HOME Standby: عند تجاوز العتبة (الافتراضي 6 ساعات / 360 د) يُخصم 50% من التجاوز (أو النسبة المخصصة في OM-A).",
              "تحت FAA: يُحتسب Airport Standby بالكامل ضد FDP بينما يُعامل Home Standby كـ Short-Call Reserve.",
              "عدم التأقلم (Not Acclimatised): يُصدر النظام تحذيراً واضحاً لمراجعة جداول التأقلم في OM-A قبل الاعتماد.",
            ]
          : [
              "AIRPORT Standby: FDP start offsets to standby start; excess beyond threshold (default 4h / 240m) deducts from max FDP.",
              "HOME Standby: Excess beyond threshold (default 6h / 360m) applies conservative 50% deduction (editable in OM-A).",
              "Under FAA: full Airport Standby counts against FDP; Home Standby flags Short-Call Reserve RAP check.",
              "Not Acclimatised: triggers an explicit warning to verify operator OM-A acclimatisation tables.",
            ],
      })}
      ${renderCard({
        title: isAr ? "3. العمل المتقطع (Split Duty) والتمديدات" : "3. Split Duty & Planned Extension",
        badge: "OM-A Ch. 7",
        color: "#059669",
        points: isAr
          ? [
              "التوقف المؤهل = مدة التوقف الفعلي − الدقائق غير المحتسبة (مثل التنقل الإجباري أو WOCL).",
              "إذا كان التوقف المؤهل أقل من 3 ساعات (180 د): لا يُمنح تمديد ويظهر تنبيه.",
              "إذا كان التوقف 6 ساعات (360 د) فأكثر: يشترط توفر سكن مناسب (Accommodation) ويصدر تحذير إذا لم يُفعل الخيار.",
              "التمديد = 50% من التوقف المؤهل بحد أقصى ساعتين (120 د). التمديد المخطط حتى 60 د مع سقف مطلق افتراضي 16 ساعة (960 د).",
            ]
          : [
              "Creditable break = actual ground break − non-creditable minutes (transit / WOCL).",
              "If creditable break < 3h (180m): no Split Duty extension granted and a warning is issued.",
              "Breaks ≥ 6h (360m) require suitable Accommodation; missing flag emits a compliance warning.",
              "Credit = 50% of creditable break capped at 2h (120m). Planned extension 0–60m; absolute max FDP default 16h (960m).",
            ],
      })}
      ${renderCard({
        title: isAr ? "4. خطوات تعديل FTL والمقارنة الفورية" : "4. How to Configure & Compare FTL",
        badge: "How-To",
        color: "#7c3aed",
        points: isAr
          ? [
              "لضبط النظام العام: الإعدادات ← إعدادات FTL ← اختر (EASA / FAA / ICAO) أو اضغط (تخصيص إلى CUSTOM) وعدّل المجموعات 1–4 ثم احفظ.",
              "للمقارنة الفورية: داخل قسم FTL اضغط زر (حاسبة FDP / مقارنة) لمعاينة النتائج جنباً إلى جنب بين EASA و FAA و CUSTOM.",
              "لإدخال بيانات خاصة بطيار: اضغط (إضافة / تحديث بيانات طيار) لتسجيل ساعات سابقة، Standby، Split Duty، والتأقلم.",
              "تظهر التعديلات والتحذيرات تلقائياً في جدول FTL Summary ونسخة الطباعة View FTL Sheet.",
            ]
          : [
              "Global rules: Settings → FTL Rules → pick EASA / FAA / ICAO or clone to CUSTOM, edit groups 1–4, and Save & Apply.",
              "Instant comparison: click FDP Calc in the FTL module to compare EASA, FAA & CUSTOM side-by-side.",
              "Per-pilot overrides: open Add / Update Pilot FTL to set prior hours, Standby, Split Duty, Planned Ext & Acclimatisation.",
              "Adjustments & warnings automatically render in FTL Calculation Summary and printable FTL Sheet.",
            ],
      })}
    </div>

    <div style="background:#f8fafc;border:1px solid #cbd5e1;border-top:3px solid #0f172a;border-radius:10px;padding:11px 13px;">
      <div style="font-size:11px;font-weight:800;color:#0f172a;margin-bottom:6px;">
        ${isAr ? "5. المراجع الرسمية والتنظيمية المعتمدة (Official References)" : "5. Official Regulatory & Technical References"}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:9.3px;color:#334155;line-height:1.48;">
        <div><b>• EASA Reg. (EU) 965/2012 — ORO.FTL:</b> ${isAr ? "حدود FDP والراحة والتأقلم والاحتياط (CS FTL.1)." : "FDP, Rest, Acclimatisation, Standby & Split Duty (CS FTL.1)."}</div>
        <div><b>• FAA 14 CFR Part 117:</b> ${isAr ? "جداول Table B للطقوم غير المعززة وفترات RAP." : "Unaugmented Table B limits, RAP & unforeseen extensions."}</div>
        <div><b>• ICAO Annex 6 (Part I, Att. A):</b> ${isAr ? "إرشادات إدارة الإرهاق وحدود ساعات الطيران." : "Fatigue management & flight time limitation guidelines."}</div>
        <div><b>• ICAO Annex 19 (SMS):</b> ${isAr ? "منهجية تقييم المخاطر 5×5 ومراقبة الضوابط." : "5×5 safety risk assessment matrix & mitigation tracking."}</div>
        <div><b>• Operator OM-A Chapter 7:</b> ${isAr ? "سياسة الشركة المعتمدة لقواعد CUSTOM و Split Duty." : "Company-specific custom FTL, Split Duty & Extension policy."}</div>
        <div><b>• ${escapeHtml(operatorCode)}-SMS-RA-${SYSTEM_GUIDE_VERSION}:</b> ${isAr ? "وثيقة تقييم مخاطر النظام المحدثة في الإعدادات." : "Auto-synced System Risk Assessment downloadable in Settings."}</div>
      </div>
    </div>

    ${buildPageFooter({ generatedAt, companyName })}
  `);

  // PAGE 9 — Latest Operational Workflows: Journey Log Alerts, 3D/2D Simulation, History & Risk Assessment
  const page9 = pageShell(`
    ${buildPageHeader({
      companyName,
      operatorCode,
      pageNum: pageOffset + 9,
      totalPages: totalPagesAll,
      sectionTitle: isAr ? "العمليات المتقدمة، المحاكاة، سجل التحديثات وتقييم المخاطر" : "Advanced Ops, Simulation, History & SMS",
      sectionTag: isAr ? "دليل التشغيل الشامل المحدّث" : "COMPLETE OPERATIONS HANDBOOK",
    })}

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:11px;">
      ${renderCard({
        title: isAr ? "تحقق توقيت الجورني لوق والتنبيهات الصوتية" : "Journey Log Validation & Audio Alerts",
        badge: "Safety Check",
        color: "#dc2626",
        points: isAr
          ? [
              "تلوين الحقول المخالفة (BLOFF/T/O/LDG/BLON) بالأحمر فور إدخال توقيت معكوس أو مدة صفرية أو دحرجة غير منطقية.",
              "مقارنة الزمن الفعلي بالزمن المجدول (STD → STA) مع رسالة تشرح سبب الخطأ بالعربية والإنجليزية.",
              "إصدار تنبيه صوتي تلقائي عبر Web Audio API دون تكرار مزعج أثناء الكتابة، ويعمل عبر كامل النظام.",
              "نقطة دخول الجورني لوق في الجدول: أحمر (ملغاة) · أخضر (مكتمل) · أبيض (لم يُدخل بعد).",
            ]
          : [
              "Highlights offending OOOI inputs red on reversed order, zero duration, or unrealistic taxi times.",
              "Validates actual duration against scheduled STD→STA with bilingual root-cause alert banners.",
              "Triggers deduplicated Web Audio error chime automatically across the entire application.",
              "Schedule JL status dot: Red (Cancelled) · Green (Completed) · White (Pending entry).",
            ],
      })}
      ${renderCard({
        title: isAr ? "المحاكاة 3D / 2D ولوحة الخدمات الأرضية" : "3D/2D Handling Simulation & Dashboard",
        badge: "Live GSE",
        color: "#0ea5e9",
        points: isAr
          ? [
              "محاكاة ثلاثية الأبعاد للطائرة داخل هاندلنج داشبورد تعرض شعار الشركة على الذيل وتسجيل الطائرة على الهيكل.",
              "تعرض الحالة الحية المجمعة (مثال: الباب مفتوح + السلالم + وحدة GPU متصلة في آن واحد).",
              "محاكاة خط أزرق ثنائية الأبعاد (2D) متاحة من قائمة الرحلة في الجدول لمراحل العمليات والخدمات.",
              "المستخدم العادي يرى الرحلات الحية فقط، بينما يرى المسؤول الأرشيف مع التعديل والطباعة وسجل التحديثات.",
            ]
          : [
              "3D aircraft simulation inside Handling Dashboard with company tail logo & bold fuselage tail reg.",
              "Shows combined active live state (e.g., open L1 door + docked Stairs + GPU simultaneously).",
              "2D blue-timeline simulation accessible from Schedule dropdown (Ops actions first, then Ground Services).",
              "Standard users see live flights only; managers access Past Flights archive, Edit, Print & History.",
            ],
      })}
      ${renderCard({
        title: isAr ? "سجل التحديثات (Update History) وخصوصية الرسائل" : "Audit History & Targeted Messaging",
        badge: "Traceability",
        color: "#4f46e5",
        points: isAr
          ? [
              "زر History يعرض التحديثات الدقيقة (الحقل، القيمة القديمة/الجديدة، اسم المستخدم، الوقت) في الرحلات والطاقم والطائرات والمستخدمين والأدلة والمناولة.",
              "مقيد بصلاحيات واضحة يحددها المسؤول من قسم الأدوار فقط.",
              "رسائل النظام تصل إلى المستخدم المعني فقط ولا تُبث للجميع.",
              "في كرو بورتال (الشهادات والملفات) تُخفى المربعات الفارغة وتظهر الملفات والمعلومات المعبأة فقط.",
            ]
          : [
              "History drawer logs exact field diffs, actor name & timestamps across Flights, Crew, Fleet, Users, Manuals & Handling.",
              "Strictly visibility-controlled via Roles permissions matrix.",
              "System messages route exclusively to the intended recipient instead of broadcasting to everyone.",
              "Crew Portal Certificates & Files hides empty slots and displays uploaded/populated records only.",
            ],
      })}
      ${renderCard({
        title: isAr ? "تقييم مخاطر المنظومة (SMS Risk Assessment)" : "Downloadable System Risk Assessment",
        badge: "ICAO Annex 19",
        color: "#b91c1c",
        points: isAr
          ? [
              "متاح للتحميل مباشرة من: الإعدادات ← عام (والأمان وإدارة البيانات) بصيغة PDF (AR / EN / AR+EN) وCSV/Excel.",
              "يتضمن مصفوفة مخاطر 5×5 رسمية و12 فئة خطر تغطي FTL، سجل الرحلة، الصلاحيات، الأمن السيبراني، والنسخ الاحتياطي.",
              "مربوط برمجياً برقم الإصدار الحالي ومعيار FTL النشط وعدد الصلاحيات ليكون محدّثاً مع كل إصدار تلقائياً.",
              "يشمل جدول اعتماد إدارة السلامة والعمليات والمدير المساءل لأرشيف SMS.",
            ]
          : [
              "Downloadable directly from Settings → General & Security/Data Management as AR / EN / Bilingual PDF and CSV.",
              "Features official 5×5 matrix and 12 hazard categories covering FTL, Journey Log, RBAC, Security & Backups.",
              "Dynamically embeds live release version, active FTL rule & permissions count on every update.",
              "Includes formal SMS approval sign-off block for Safety Mgr, Ops Director & Accountable Manager.",
            ],
      })}
    </div>

    <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:10px;padding:11px 13px;font-size:9.6px;color:#14532d;line-height:1.5;">
      <strong>${isAr ? "قاعدة الصيانة الدورية بعد كل تحديث:" : "Post-Release Operational Checklist:"}</strong>
      ${isAr
        ? " 1) تحميل كتيب دليل النظام المحدّث وتعميمه. • 2) تحميل وتوقيع وثيقة تقييم المخاطر (Risk Assessment) وإرفاقها بملف SMS. • 3) التحقق من توافق إعدادات FTL (EASA/FAA/CUSTOM) مع OM-A. • 4) أخذ نسخة احتياطية JSON كاملة من الإعدادات."
        : " 1) Download & distribute the latest System Guide PDF. • 2) Download, review & sign the updated Risk Assessment for the SMS binder. • 3) Verify active FTL rules (EASA/FAA/CUSTOM) against OM-A. • 4) Save a full JSON system backup from Settings."}
    </div>

    ${buildPageFooter({ generatedAt, companyName })}
  `);

  return [page1, page2, page3, page4, page5, page6, page7, page8, page9].join("");
}

function buildPagesHtml({ settings = {}, lang = "ar" }) {
  if (lang === "bi") {
    return (
      buildSingleLangPagesHtml({ settings, lang: "ar", pageOffset: 0, totalPagesAll: 18 }) +
      buildSingleLangPagesHtml({ settings, lang: "en", pageOffset: 9, totalPagesAll: 18 })
    );
  }
  return buildSingleLangPagesHtml({
    settings,
    lang: lang === "en" ? "en" : "ar",
    pageOffset: 0,
    totalPagesAll: 9,
  });
}

/**
 * Generate System Guide & Features PDF
 * @param {object} opts
 * @param {object} opts.settings
 * @param {string} opts.lang - "ar" | "en" | "bi"
 * @param {"download" | "preview"} opts.mode
 */
export async function generateSystemGuidePdf({
  settings = {},
  lang = "ar",
  mode = "download",
} = {}) {
  const normalizedLang = lang === "en" ? "en" : lang === "bi" ? "bi" : "ar";
  const operatorCode = (settings?.operatorCode || "AeroOps").toUpperCase();
  const suffix = normalizedLang === "bi" ? "AR_EN" : normalizedLang.toUpperCase();
  const fileName = `${operatorCode}_System_Guide_${SYSTEM_GUIDE_VERSION}_${suffix}_${new Date()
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
  container.innerHTML = buildPagesHtml({ settings, lang: normalizedLang });
  document.body.appendChild(container);

  try {
    await new Promise((resolve) => setTimeout(resolve, 180));

    const pages = Array.from(container.querySelectorAll("[data-pdf-page]"));
    const pdf = new jsPDF({ orientation: "p", unit: "mm", format: "a4" });
    const pageWidthMm = pdf.internal.pageSize.getWidth();
    const pageHeightMm = pdf.internal.pageSize.getHeight();

    for (let i = 0; i < pages.length; i++) {
      const pageEl = pages[i];
      const canvas = await html2canvas(pageEl, {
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
      pdf.addImage(imgData, "JPEG", 0, 0, pageWidthMm, pageHeightMm);
    }

    if (mode === "preview") {
      const blob = pdf.output("blob");
      const blobUrl = URL.createObjectURL(blob);
      openPreviewModal({
        title:
          normalizedLang === "en"
            ? `AeroOps System Guide ${SYSTEM_GUIDE_VERSION} (PDF)`
            : normalizedLang === "bi"
            ? `دليل منظومة AeroOps باللغتين ${SYSTEM_GUIDE_VERSION} (PDF)`
            : `دليل عمل ومزايا منظومة AeroOps ${SYSTEM_GUIDE_VERSION} (PDF)`,
        blobUrl,
        fileName,
      });
      return { ok: true, fileName, blobUrl };
    }

    pdf.save(fileName);
    return { ok: true, fileName };
  } finally {
    if (container.parentNode) {
      container.parentNode.removeChild(container);
    }
  }
}
