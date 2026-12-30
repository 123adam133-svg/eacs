/* ═══════════════════════════════════════════════════════════
 * PERMISSIONS SYSTEM
 * v6.0 — FINAL: Added CAMO + Permits + Catering + Portal
 * ═══════════════════════════════════════════════════════════ */

export const ALL_PERMISSIONS = {
  /* ═══ Dashboard ═══ */
  dashboard: {
    label_en: "Dashboard",
    label_ar: "لوحة التحكم",
    icon: "🎛️",
    perms: [
      {
        key: "dashboard.view",
        en: "Access & View Main Dashboard",
        ar: "الوصول وعرض لوحة التحكم الرئيسية",
      },
      {
        key: "dashboard.customize",
        en: "Customize Dashboard Widgets & Layout",
        ar: "تخصيص وترتيب بطاقات لوحة التحكم",
      },
      {
        key: "dashboard.quality_view",
        en: "View Quality & Compliance Widgets",
        ar: "عرض بطاقات لوحة الجودة والامتثال",
      },
      {
        key: "dashboard.manage_named",
        en: "Create, Name & Assign Permissions to Dashboards",
        ar: "إنشاء وتسمية لوحات التحكم وتخصيص صلاحياتها",
      },
    ],
  },

  /* ═══ Quality Management (More) ═══ */
  quality: {
    label_en: "Quality Management",
    label_ar: "إدارة الجودة (Quality Management)",
    icon: "🏅",
    perms: [
      {
        key: "quality.view",
        en: "Access Quality Management Module",
        ar: "الوصول لقسم إدارة الجودة (Quality Management)",
      },
      {
        key: "quality.dashboard_view",
        en: "View Quality Management Dashboard",
        ar: "عرض الداشبورد الخاصة بإدارة الجودة",
      },
      {
        key: "quality.manage_dashboards",
        en: "Create, Name & Assign Permissions to Quality Dashboards",
        ar: "إنشاء وتسمية لوحات إدارة الجودة وتخصيص صلاحياتها",
      },
      {
        key: "quality.audits_view",
        en: "View Quality Audits & CAPA Findings",
        ar: "عرض سجلات التدقيق والملاحظات التصحيحية (CAPA)",
      },
      {
        key: "quality.audits_manage",
        en: "Create, Edit & Close Quality Audits / CAPA",
        ar: "إضافة وتعديل وإغلاق ملاحظات التدقيق والجودة",
      },
      {
        key: "quality.role_manager",
        en: "QMS Role: Quality Manager (Full Access & Close Findings)",
        ar: "دور الجودة: مدير الجودة (صلاحية كاملة وإغلاق الملاحظات)",
      },
      {
        key: "quality.role_auditor",
        en: "QMS Role: Auditor (Execute Audits & Raise Findings)",
        ar: "دور الجودة: مدقق (تنفيذ التدقيق ورفع الملاحظات)",
      },
      {
        key: "quality.role_dept_manager",
        en: "QMS Role: Dept Manager (Submit RCA & CAPA)",
        ar: "دور الجودة: مدير قسم (تقديم RCA و CAPA)",
      },
      {
        key: "quality.role_accountable",
        en: "QMS Role: Accountable Manager (Read-Only KPIs & Export)",
        ar: "دور الجودة: المدير المسؤول (قراءة فقط وتصدير التقارير)",
      },
    ],
  },

  /* ═══ Schedule ═══ */
  schedule: {
    label_en: "Schedule",
    label_ar: "الجدول",
    icon: "📋",
    perms: [
      { key: "schedule.view", en: "View", ar: "عرض" },
      { key: "schedule.create", en: "Create", ar: "إنشاء" },
      { key: "schedule.edit", en: "Edit", ar: "تعديل" },
      { key: "schedule.delete", en: "Delete", ar: "حذف" },
      { key: "schedule.assign_crew", en: "Assign crew", ar: "تعيين طاقم" },
      { key: "schedule.gendec_view", en: "View GenDec", ar: "عرض الإقرار العام GenDec" },
      {
        key: "schedule.gendec_stamp",
        en: "Print GenDec with Official Stamp",
        ar: "طباعة الإقرار العام (GenDec) بالختم الرسمي",
      },
      {
        key: "schedule.gendec_no_stamp",
        en: "Print GenDec without Stamp",
        ar: "طباعة الإقرار العام (GenDec) بدون ختم",
      },
      {
        key: "schedule.phone_directory",
        en: "View Operational Phone Directory",
        ar: "عرض دليل اتصالات الكادر والأقسام",
      },
      {
        key: "schedule.trip_history",
        en: "View Trip History & Modification Log",
        ar: "عرض سجل تاريخ وتعديلات الرحلة (Trip History)",
      },
      {
        key: "schedule.jl_edit",
        en: "Complete / Edit Journey Log & Night Time",
        ar: "إكمال وتعديل سجل الرحلة والوقت الليلي (JL)",
      },
      {
        key: "schedule.whatsapp_schedule",
        en: "Send / Share Flight Schedule via WhatsApp",
        ar: "إرسال ومشاركة نموذج جدول الرحلة عبر واتساب",
      },
      {
        key: "schedule.simulate_2d",
        en: "2D Flight Operations & Services Simulation",
        ar: "محاكاة الرحلة وإجراءات العمليات والخدمات (2D)",
      },
    ],
  },

  /* ═══ FTL ═══ */
  ftl: {
    label_en: "FTL",
    label_ar: "FTL",
    icon: "⏱️",
    perms: [
      { key: "ftl.view", en: "View", ar: "عرض" },
      { key: "ftl.edit", en: "Edit", ar: "تعديل" },
    ],
  },

  /* ═══ Fleet ═══ */
  fleet: {
    label_en: "Fleet (Main Bar & Settings)",
    label_ar: "الأسطول (الشريط الرئيسي والإعدادات)",
    icon: "✈️",
    perms: [
      { key: "fleet.view", en: "View Fleet (Main Bar)", ar: "عرض الأسطول (الشريط الرئيسي)" },
      { key: "fleet.edit", en: "Edit & Update Aircraft Details / Status", ar: "تعديل وتحديث بيانات وحالة الطائرة" },
      { key: "fleet.docs", en: "View Documents", ar: "عرض المستندات" },
      { key: "fleet.docs_edit", en: "Edit & Sync Documents / Certificates", ar: "تعديل ومزامنة المستندات والشهادات" },
      {
        key: "fleet.docs_download",
        en: "Download Documents",
        ar: "تحميل المستندات",
      },
      {
        key: "fleet.history",
        en: "View Update History (Aircraft & Documents)",
        ar: "عرض هيستوري التحديثات (الطائرات والملفات)",
      },
      { key: "fleet.create", en: "Add New Aircraft (via Settings)", ar: "إضافة طائرة جديدة (من الإعدادات)" },
      { key: "fleet.delete", en: "Delete Aircraft (via Settings)", ar: "حذف طائرة (من الإعدادات)" },
    ],
  },

  /* ⭐ v6.0 — CAMO + MEL + CAMO Dashboard */
  camo: {
    label_en: "CAMO & Airworthiness",
    label_ar: "إدارة الصلاحية (CAMO)",
    icon: "🛡️",
    perms: [
      { key: "camo.view", en: "View CAMO", ar: "عرض CAMO" },
      {
        key: "camo.dashboard_view",
        en: "View CAMO Dashboard",
        ar: "عرض داشبورد إدارة الصلاحية (CAMO)",
      },
      {
        key: "camo.manage_dashboards",
        en: "Create, Name & Assign CAMO Dashboards",
        ar: "إنشاء وتسمية لوحات CAMO وتخصيص صلاحياتها",
      },
      { key: "camo.edit", en: "Edit CAMO", ar: "تعديل CAMO" },
      { key: "mel.view", en: "View MEL", ar: "عرض MEL" },
      { key: "mel.edit", en: "Edit MEL", ar: "تعديل MEL" },
    ],
  },

  /* ⭐ v6.0 — Permits */
  permits: {
    label_en: "Permits",
    label_ar: "التصاريح",
    icon: "📜",
    perms: [
      { key: "permits.view", en: "View Permits", ar: "عرض التصاريح" },
      { key: "permits.create", en: "Add Permits", ar: "إضافة تصاريح" },
      { key: "permits.edit", en: "Edit Permits", ar: "تعديل تصاريح" },
      { key: "permits.delete", en: "Delete Permits", ar: "حذف تصاريح" },
      {
        key: "permits.print_with_stamp",
        en: "Print Permits with Official Stamp",
        ar: "طباعة وثائق وتصاريح الطيران بالختم الرسمي",
      },
      {
        key: "permits.print_without_stamp",
        en: "Print Permits without Stamp",
        ar: "طباعة وثائق وتصاريح الطيران بدون ختم",
      },
    ],
  },

  /* ⭐ Operational Forms — النماذج التشغيلية */
  forms: {
    label_en: "Forms",
    label_ar: "النماذج",
    icon: "📄",
    perms: [
      { key: "forms.view", en: "View Forms", ar: "عرض النماذج" },
      { key: "forms.create", en: "Add Forms", ar: "إدراج نماذج" },
      { key: "forms.edit", en: "Edit & Link Forms", ar: "تعديل وربط النماذج" },
      { key: "forms.delete", en: "Delete Forms", ar: "حذف النماذج" },
      {
        key: "forms.print_with_stamp",
        en: "Print Operational Forms with Official Stamp",
        ar: "طباعة النماذج التشغيلية بالختم الرسمي",
      },
      {
        key: "forms.print_without_stamp",
        en: "Print Operational Forms without Stamp",
        ar: "طباعة النماذج التشغيلية بدون ختم",
      },
      {
        key: "forms.ai_scanner",
        en: "AI Smart Form & Document Recognition + Chat",
        ar: "التعرف الذكي والدردشة بالذكاء الاصطناعي للنماذج",
      },
    ],
  },

  /* ⭐ v6.0 — Catering */
  catering: {
    label_en: "Catering",
    label_ar: "التموين",
    icon: "🍽️",
    perms: [
      { key: "catering.view", en: "View Catering", ar: "عرض التموين" },
      { key: "catering.create", en: "Create Orders", ar: "إنشاء طلبات" },
      { key: "catering.edit", en: "Edit Orders", ar: "تعديل طلبات" },
      { key: "catering.delete", en: "Delete Orders", ar: "حذف طلبات" },
      {
        key: "catering.dry_store",
        en: "Manage Dry Stores (Stock In/Out)",
        ar: "إدارة مخزن التموين الجاف (صرف / استلام)",
      },
      {
        key: "catering.print_with_stamp",
        en: "Print Catering with Official Stamp",
        ar: "طباعة أوامر ومخزن التموين بالختم الرسمي",
      },
      {
        key: "catering.print_without_stamp",
        en: "Print Catering without Stamp",
        ar: "طباعة أوامر ومخزن التموين بدون ختم",
      },
    ],
  },

  /* ═══ Commercial & Sales — المبيعات والرحلات العارضة ═══ */
  sales: {
    label_en: "Sales & Charter",
    label_ar: "المبيعات والرحلات العارضة",
    icon: "💼",
    perms: [
      {
        key: "sales.view",
        en: "Access Sales & Commercial Module",
        ar: "الوصول لقسم المبيعات والتجاري",
      },
      {
        key: "sales.dashboard_view",
        en: "View Sales & Charter Dashboard",
        ar: "عرض لوحة تحكم وداشبورد المبيعات",
      },
      {
        key: "sales.manage_dashboards",
        en: "Manage & Customize Sales Dashboards",
        ar: "تخصيص وإدارة لوحات المبيعات",
      },
      {
        key: "sales.charter_manage",
        en: "Manage Charter Flight Requests & Orders",
        ar: "إدارة طلبات وأوامر الرحلات العارضة",
      },
      {
        key: "sales.quote_create",
        en: "Create & Calculate Charter Quotations",
        ar: "إنشاء واحتساب عروض أسعار الرحلات",
      },
      {
        key: "sales.dispatch_schedule",
        en: "Convert & Dispatch Charter to Flight Schedule",
        ar: "ترحيل الرحلة العارضة إلى جدول الرحلات",
      },
      {
        key: "sales.clients_manage",
        en: "Manage Charter Clients & Brokers CRM",
        ar: "إدارة سجل العملاء والوسطاء",
      },
      {
        key: "sales.empty_legs",
        en: "View & Sell Empty Legs",
        ar: "عرض وتسويق الرحلات الفارغة (Empty Legs)",
      },
      {
        key: "sales.contracts_invoicing",
        en: "Manage Contracts & Invoices",
        ar: "إدارة العقود والفواتير والتحصيل",
      },
    ],
  },

  /* ═══ Top Management & General Manager ═══ */
  top_management: {
    label_en: "Top Management & General Manager",
    label_ar: "الإدارة العليا والمدير العام (Top Management)",
    icon: "👑",
    perms: [
      {
        key: "top_management.view",
        en: "Access Top Management Executive Suite",
        ar: "الوصول لقسم الإدارة العليا (Top Management)",
      },
      {
        key: "top_management.dashboard_view",
        en: "View Top Management Executive Dashboard",
        ar: "عرض لوحة الإدارة العليا (Dashboard)",
      },
      {
        key: "top_management.manage_dashboards",
        en: "Create, Name & Assign Top Management Dashboards",
        ar: "إنشاء وتسمية لوحات الإدارة العليا وتخصيص صلاحياتها",
      },
      {
        key: "top_management.approvals_manage",
        en: "Approve / Reject Executive Decisions & Requests",
        ar: "اعتماد ورفض قرارات المدير العام وطلبات الموافقة",
      },
      {
        key: "top_management.directives_manage",
        en: "Issue & Manage General Manager Directives",
        ar: "إصدار وإدارة توجيهات وتعليمات المدير العام",
      },
      {
        key: "top_management.targets_manage",
        en: "Manage Strategic Targets & Board Memos",
        ar: "إدارة الأهداف الاستراتيجية ومذكرات مجلس الإدارة",
      },
    ],
  },

  /* ═══ Crew ═══ */
  crew: {
    label_en: "Crew (Main Bar & Settings)",
    label_ar: "الأطقم (الشريط الرئيسي والإعدادات)",
    icon: "👥",
    perms: [
      { key: "crew.view", en: "View Crew (Main Bar)", ar: "عرض الطاقم (الشريط الرئيسي)" },
      { key: "crew.edit", en: "Edit & Update Crew Profile / Aircraft", ar: "تعديل وتحديث بيانات عضو الطاقم والطائرات" },
      { key: "crew.docs", en: "View Documents", ar: "عرض المستندات" },
      { key: "crew.docs_edit", en: "Edit Documents", ar: "تعديل المستندات" },
      {
        key: "crew.docs_download",
        en: "Download Documents",
        ar: "تحميل المستندات",
      },
      { key: "crew.card", en: "ID Card", ar: "طباعة بطاقة الهوية" },
      {
        key: "crew.portal",
        en: "Access Crew Portal",
        ar: "الوصول لواجهة الطاقم",
      },
      {
        key: "crew.directory",
        en: "View Operational Phone Directory",
        ar: "عرض دليل اتصالات الكادر والأقسام",
      },
      {
        key: "crew.history",
        en: "View Update History (Crew & Documents)",
        ar: "عرض هيستوري التحديثات (الطاقم والملفات)",
      },
      { key: "crew.create", en: "Add New Crew Member (via Settings)", ar: "إضافة عضو طاقم (من الإعدادات)" },
      { key: "crew.delete", en: "Delete Crew Member (via Settings)", ar: "حذف عضو طاقم (من الإعدادات)" },
    ],
  },

  /* ⭐ v7.0 — Crew Portal Icons (صلاحية مستقلة لكل أيقونة في كرو بورتال) */
  portal: {
    label_en: "Crew Portal",
    label_ar: "بوابة الطاقم (Crew Portal)",
    icon: "🚪",
    perms: [
      { key: "portal.schedule", en: "My Schedule Icon", ar: "أيقونة جدولي" },
      {
        key: "portal.schedule_view_all",
        en: "My Schedule: View All Flights Only (Instead of Assigned Only)",
        ar: "ماي سكجول: عرض كامل الرحلات فقط (بدل المعيّنة له فقط)",
      },
      {
        key: "portal.my_roster",
        en: "My Roster Icon & Personal Schedule",
        ar: "أيقونة ماي روستر (الروستر الشخصي)",
      },
      {
        key: "portal.my_roster_view_all",
        en: "My Roster (Managers): View All Departments Roster (Default: Own Only)",
        ar: "ماي روستر (للمدراء): عرض روستر جميع الأقسام (الافتراضي: روستر العضو فقط)",
      },
      {
        key: "portal.completed_flights",
        en: "Completed Flights Icon",
        ar: "أيقونة الرحلات المكتملة",
      },
      {
        key: "portal.completed_flights_edit",
        en: "Complete / Edit Flights (24H) in Portal",
        ar: "إكمال وتعديل أوقات الرحلات (24H) في البورتال",
      },
      {
        key: "portal.catering",
        en: "Catering Icon",
        ar: "أيقونة التموين",
      },
      {
        key: "portal.aircraft_status",
        en: "My Aircraft Status Icon",
        ar: "أيقونة حالة طائرتي",
      },
      {
        key: "portal.loadsheet",
        en: "Loadsheet & E-Signature Icon",
        ar: "أيقونة اللودشيت والتوقيع الإلكتروني",
      },
      {
        key: "portal.performance",
        en: "Aircraft Performance / RTOW Icon",
        ar: "أيقونة أداء الطائرة والمدرج (RTOW)",
      },
      {
        key: "portal.certificates",
        en: "Certificates Icon",
        ar: "أيقونة الشهادات والمرفقات",
      },
      { key: "portal.ftl", en: "FTL Icon", ar: "أيقونة FTL" },
      { key: "portal.manuals", en: "Manuals Icon", ar: "أيقونة الأدلة والمراجع" },
      { key: "portal.hours", en: "My Hours Icon", ar: "أيقونة ساعاتي" },
      {
        key: "portal.operations",
        en: "Operations Icon (Quick Dispatch)",
        ar: "أيقونة العمليات السريعة (Operations)",
      },
      {
        key: "portal.operations_manage",
        en: "Create & Edit Multi-Sector Flights / Crew in Portal",
        ar: "إضافة وتعديل الرحلات والسكترات والطاقم في البورتال",
      },
      {
        key: "portal.flight_forms",
        en: "Forms & GenDec Icon",
        ar: "أيقونة النماذج والجي دي (Forms & GD)",
      },
      {
        key: "portal.flight_forms_download",
        en: "Download Flight-Linked Forms PDF in Portal",
        ar: "تحميل النماذج والجي دي المربوطة بالرحلة (PDF) في البورتال",
      },
      {
        key: "portal.journey_log",
        en: "Journey Log Quick Icon (24H)",
        ar: "أيقونة سجل الرحلة السريع (Journey Log)",
      },
      {
        key: "portal.ground_services",
        en: "Flight Services Icon (View Handling Card)",
        ar: "أيقونة خدمات الطيران (عرض بطاقة المناولة)",
      },
      {
        key: "portal.ground_services_manage",
        en: "Claim Flight, Activate 8 Services, ATA, Notes & Handover",
        ar: "استلام الرحلة، تفعيل الخدمات الثماني، ATA، الملاحظات وتسليم الوردية",
      },
      {
        key: "portal.ground_services_manager",
        en: "Ground Services Manager Dashboard & User Reports",
        ar: "لوحة مدير خدمات الطيران وتقارير المستخدمين والمشرفين",
      },
      {
        key: "portal.ground_services_notify",
        en: "Receive Flight Services & Passenger Handling Alerts",
        ar: "استلام إشعارات خدمات الطيران وخدمات الركاب",
      },
      {
        key: "portal.ground_services_history",
        en: "View Ground Handling Update History",
        ar: "عرض هيستوري وتعديلات خدمات الطيران",
      },
      {
        key: "portal.top_management",
        en: "Top Management & General Manager Icon",
        ar: "أيقونة الإدارة العليا والمدير العام",
      },
      {
        key: "portal.crew",
        en: "Crew Icon (All Crew Info & Docs)",
        ar: "أيقونة الطاقم (معلومات ومستندات الطاقم)",
      },
      {
        key: "portal.crew_download",
        en: "Download Crew Documents in Portal",
        ar: "تحميل مستندات الطاقم في البورتال",
      },
      {
        key: "portal.fleet",
        en: "Fleet Icon (Aircraft Info & Docs)",
        ar: "أيقونة الأسطول (معلومات ومستندات الطائرات)",
      },
      {
        key: "portal.fleet_download",
        en: "Download Fleet Documents in Portal",
        ar: "تحميل مستندات الأسطول في البورتال",
      },
      {
        key: "portal.print_with_stamp",
        en: "Print/Export Portal Reports with Official Stamp",
        ar: "طباعة وتصدير تقارير البورتال بالختم الرسمي",
      },
      {
        key: "portal.print_without_stamp",
        en: "Print/Export Portal Reports without Stamp",
        ar: "طباعة وتصدير تقارير البورتال بدون ختم",
      },
      {
        key: "portal.notifications",
        en: "Top Bar: Notifications & Alerts",
        ar: "الشريط العلوي: الإشعارات والتنبيهات",
      },
      {
        key: "portal.quality",
        en: "Icon: Quality Dashboard & Info",
        ar: "أيقونة الجودة (داشبورد ومعلومات الجودة)",
      },
      {
        key: "portal.training",
        en: "Icon: Training Dashboard & Tasks",
        ar: "أيقونة التدريب (داشبورد التدريب والمهام)",
      },
      {
        key: "portal.messages",
        en: "Messages: Receive Officer Messages & Reply",
        ar: "الرسائل: استقبال رسائل المسؤول والرد عليها",
      },
      {
        key: "portal.messages_admin",
        en: "Messages Officer: Send, Broadcast & Receive All User Messages",
        ar: "مسؤول الرسائل: إرسال وتعميم واستقبال جميع رسائل المستخدمين",
      },
      {
        key: "portal.reports",
        en: "Reports: Submit New Report (with Image/Document)",
        ar: "التبليغات: تقديم بلاغ جديد (مع صورة أو مستند)",
      },
      {
        key: "portal.reports_admin",
        en: "Reports Officer: View, Review & Manage All Submitted Reports",
        ar: "مسؤول التبليغات: عرض ومراجعة وإدارة جميع البلاغات الواردة",
      },
      {
        key: "portal.dark_mode",
        en: "Top Bar: Night / Light Mode Toggle",
        ar: "الشريط العلوي: التغيير الليلي / النهاري",
      },
      {
        key: "portal.contacts",
        en: "Side Menu: Operational Contacts Directory",
        ar: "القائمة الجانبية: دليل جهات الاتصال",
      },
      {
        key: "portal.airport_directory",
        en: "Side Menu: Airport Directory",
        ar: "القائمة الجانبية: دليل المطارات",
      },
      {
        key: "portal.qr_login",
        en: "Side Menu: Scan QR Code for Desktop Login",
        ar: "القائمة الجانبية: الاتصال عبر الباركود",
      },
      {
        key: "portal.whatsapp_schedule",
        en: "Operations Hub: Dispatch Flight Schedule via WhatsApp",
        ar: "العمليات السريعة: إرسال نموذج الرحلة عبر واتساب",
      },
      {
        key: "portal.settings",
        en: "Side Menu: Portal Settings (Language, Theme & Password)",
        ar: "القائمة الجانبية: الإعدادات (اللغة، الثيم، الرقم السري)",
      },
      {
        key: "portal.biometric_login",
        en: "Settings: Biometric / Fingerprint Login (Mobile)",
        ar: "الإعدادات: تعريف والدخول بالبصمة (الهاتف)",
      },
      {
        key: "portal.voice_ai",
        en: "Voice AI Assistant: Show Icon in Crew Portal",
        ar: "المساعد الصوتي الذكي: عرض الأيقونة في بوابة الطاقم",
      },
      {
        key: "portal.voice_ai_crew",
        en: "Voice AI — Crew Dept: Query Flights, Routes & Airports",
        ar: "المساعد الصوتي — قسم الطاقم: الاستعلام عن الرحلات والمطارات",
      },
      {
        key: "portal.voice_ai_weather",
        en: "Voice AI — Weather / Ops Info: Query Live METAR & Conditions",
        ar: "المساعد الصوتي — الطقس والمعلومات: استعلام METAR وحالة المطار الحية",
      },
      {
        key: "portal.voice_ai_dispatch",
        en: "Voice AI — Dispatch / Admin: Create New Flights by Voice",
        ar: "المساعد الصوتي — الترحيل الجوي والمسؤول: إضافة رحلة جديدة بالأوامر الصوتية",
      },
      {
        key: "portal.voice_ai_handling",
        en: "Voice AI — Ground Handling Dept: Query Handling & Turnaround Info",
        ar: "المساعد الصوتي — الخدمات الأرضية: الاستعلام عن حالة الخدمات الأرضية",
      },
      {
        key: "portal.voice_ai_ftl",
        en: "Voice AI — FTL Dept: Query Duty Limits & Remaining Hours",
        ar: "المساعد الصوتي — قسم FTL: الاستعلام عن حدود الطيران والساعات المتبقية",
      },
      {
        key: "portal.voice_ai_forms",
        en: "Voice AI — Flight Forms: View, Download & Send via WhatsApp",
        ar: "المساعد الصوتي — نماذج الرحلة: إخراج، عرض، تحميل وإرسال واتساب حسب الصلاحية",
      },
    ],
  },

  /* ═══ Manuals ═══ */
  manuals: {
    label_en: "Manuals",
    label_ar: "الأدلة والمراجع",
    icon: "📖",
    perms: [
      { key: "manuals.view", en: "View Manuals", ar: "عرض الأدلة" },
      { key: "manuals.upload", en: "Upload PDF", ar: "رفع PDF" },
      { key: "manuals.manage", en: "Manage Manuals", ar: "إدارة الأدلة" },
      { key: "manuals.audit", en: "View Update History & Audit Log (Manuals)", ar: "عرض هيستوري وسجل تحديثات المراجع والمانولز" },
    ],
  },

  /* ═══ Unified Roster & Crew Groups ═══ */
  roster: {
    label_en: "Roster & Crew Groups",
    label_ar: "الروستر والمجموعات (الروستر الموحد)",
    icon: "📅",
    perms: [
      { key: "roster.view", en: "View Roster Hub", ar: "عرض قسم الروستر الموحد" },
      {
        key: "roster.view_all_groups",
        en: "Unified Roster Tab: View All Groups",
        ar: "قسم الروستر الرئيسي: عرض كافة المجموعات والأقسام",
      },
      {
        key: "roster.manage_groups",
        en: "Add / Edit Roster Groups & Group Permissions",
        ar: "إضافة وتعديل مجموعات الروستر وتخصيص صلاحياتها",
      },
      { key: "roster.create", en: "Add Roster Shift", ar: "إضافة مناوبة روستر" },
      { key: "roster.edit", en: "Edit Roster Shift", ar: "تعديل مناوبة روستر" },
      { key: "roster.delete", en: "Delete Roster Shift", ar: "حذف مناوبة روستر" },
      { key: "roster.publish", en: "Publish Roster", ar: "نشر الروستر" },
    ],
  },

  /* ═══ Standby (inside Unified Roster Hub) ═══ */
  standby: {
    label_en: "Standby (Roster Hub)",
    label_ar: "الاحتياطي (ضمن قسم الروستر الموحد)",
    icon: "⏰",
    perms: [
      { key: "standby.view", en: "View Standby", ar: "عرض الاحتياطي" },
      { key: "standby.create", en: "Create Standby", ar: "إضافة احتياطي" },
      { key: "standby.edit", en: "Edit / Activate Standby", ar: "تعديل وتفعيل الاحتياطي" },
      { key: "standby.delete", en: "Delete Standby", ar: "حذف الاحتياطي" },
    ],
  },

  /* ═══ Leave (inside Unified Roster Hub) ═══ */
  leave: {
    label_en: "Leave (Roster Hub)",
    label_ar: "الإجازات (ضمن قسم الروستر الموحد)",
    icon: "🌴",
    perms: [
      { key: "leave.view", en: "View Leave", ar: "عرض الإجازات" },
      { key: "leave.create", en: "Request / Create Leave", ar: "إضافة طلب إجازة" },
      { key: "leave.edit", en: "Edit Leave", ar: "تعديل الإجازات" },
      { key: "leave.approve", en: "Approve / Reject Leave", ar: "اعتماد أو رفض الإجازات" },
      { key: "leave.delete", en: "Delete Leave", ar: "حذف الإجازات" },
    ],
  },

  /* ═══ Training + Training Dashboard ═══ */
  training: {
    label_en: "Training & Qualifications",
    label_ar: "التدريب والتأهيل",
    icon: "🎓",
    perms: [
      { key: "training.view", en: "View Training", ar: "عرض التدريب" },
      {
        key: "training.dashboard_view",
        en: "View Training Dashboard",
        ar: "عرض داشبورد التدريب",
      },
      {
        key: "training.manage_dashboards",
        en: "Create, Name & Assign Training Dashboards",
        ar: "إنشاء وتسمية لوحات التدريب وتخصيص صلاحياتها",
      },
      { key: "training.create", en: "Create Training Record", ar: "إضافة سجل تدريب" },
      { key: "training.edit", en: "Edit Training Record", ar: "تعديل سجل تدريب" },
      { key: "training.delete", en: "Delete Training Record", ar: "حذف سجل تدريب" },
      {
        key: "training.view_all",
        en: "View All Training Tracks (Bypass Group Filter)",
        ar: "عرض كافة أقسام التدريب (الكل بدون تقييد)",
      },
      {
        key: "training.scope_flight_crew",
        en: "Access Flight Crew Training Track",
        ar: "تخصص التدريب: طاقم الطائرة (الطيارون)",
      },
      {
        key: "training.scope_cabin_crew",
        en: "Access Cabin Crew Training Track",
        ar: "تخصص التدريب: الضيافة الجوية",
      },
      {
        key: "training.scope_engineers",
        en: "Access Engineers Training Track",
        ar: "تخصص التدريب: المهندسين والصيانة",
      },
      {
        key: "training.scope_custom",
        en: "Access Custom Permission-Scoped Training",
        ar: "الوصول للتدريبات المخصصة حسب الصلاحيات",
      },
      {
        key: "training.manage_positions",
        en: "Update Member Training by Position",
        ar: "تحديث وإدارة بيانات تدريب الأعضاء حسب البوزشن",
      },
    ],
  },

  /* ═══ Reports ═══ */
  reports: {
    label_en: "Reports",
    label_ar: "التقارير",
    icon: "📊",
    perms: [
      { key: "reports.view", en: "View", ar: "عرض" },
      { key: "reports.view_all", en: "View All Crew", ar: "عرض كل الطاقم" },
      { key: "reports.export", en: "Export Data", ar: "تصدير البيانات" },
      {
        key: "reports.print_with_stamp",
        en: "Print/Export Reports with Official Stamp",
        ar: "طباعة وتصدير التقارير بالختم الرسمي",
      },
      {
        key: "reports.print_without_stamp",
        en: "Print/Export Reports without Stamp",
        ar: "طباعة وتصدير التقارير بدون ختم",
      },
    ],
  },

  /* ═══ Tracking & Charts ═══ */
  tracking: {
    label_en: "Flight Following",
    label_ar: "تتبع الرحلات",
    icon: "🛰️",
    perms: [{ key: "tracking.view", en: "View", ar: "عرض" }],
  },
  charts: {
    label_en: "Charts",
    label_ar: "الرسوم البيانية",
    icon: "📈",
    perms: [{ key: "charts.view", en: "View", ar: "عرض" }],
  },

  /* ═══ WhatsApp ═══ */
  whatsapp: {
    label_en: "WhatsApp",
    label_ar: "واتساب",
    icon: "💬",
    perms: [
      { key: "whatsapp.view", en: "View", ar: "عرض" },
      { key: "whatsapp.send", en: "Send", ar: "إرسال" },
      { key: "whatsapp.bulk", en: "Bulk Send", ar: "إرسال جماعي" },
    ],
  },

  /* ═══ Email ═══ */
  email: {
    label_en: "Email",
    label_ar: "البريد الإلكتروني",
    icon: "📧",
    perms: [
      { key: "email.view", en: "View", ar: "عرض" },
      { key: "email.send", en: "Send", ar: "إرسال" },
      { key: "email.bulk", en: "Bulk Send", ar: "إرسال جماعي" },
    ],
  },

  /* ═══ Users ═══ */
  users: {
    label_en: "Users",
    label_ar: "المستخدمون",
    icon: "👤",
    perms: [
      { key: "users.view", en: "View", ar: "عرض" },
      { key: "users.create", en: "Add", ar: "إضافة" },
      { key: "users.edit", en: "Edit", ar: "تعديل" },
      { key: "users.delete", en: "Delete", ar: "حذف" },
      { key: "users.password", en: "Password", ar: "كلمة السر" },
      { key: "users.perms", en: "Permissions", ar: "صلاحيات" },
      { key: "users.manage_crew", en: "Add / Edit Crew from Users", ar: "إضافة وتعديل الطاقم من المستخدمين" },
      { key: "users.assign_unit", en: "Assign Department & Unit", ar: "تعيين القسم والوحدة" },
      { key: "users.history", en: "View Update History (Users & Files)", ar: "عرض هيستوري التحديثات (المستخدمون والملفات)" },
    ],
  },

  /* ═══ Security ═══ */
  security: {
    label_en: "Security",
    label_ar: "الأمان",
    icon: "🔐",
    perms: [
      { key: "security.login_history", en: "Login History", ar: "سجل الدخول" },
      { key: "security.audit_log", en: "Audit Log", ar: "سجل النشاطات" },
      {
        key: "security.biometric_manage",
        en: "Enroll & Manage Mobile Biometric Login",
        ar: "تعريف وإدارة الدخول بالبصمة من الهاتف",
      },
      {
        key: "security.data_export",
        en: "Export System Data & Backups",
        ar: "تصدير بيانات النظام والنسخ الاحتياطي",
      },
    ],
  },

  /* ═══ Settings ═══ */
  settings: {
    label_en: "Settings",
    label_ar: "الإعدادات",
    icon: "⚙️",
    perms: [
      { key: "settings.view", en: "Access Settings", ar: "الوصول للإعدادات" },
      { key: "settings.general_view", en: "View General", ar: "عرض عام" },
      { key: "settings.general_edit", en: "Edit General", ar: "تعديل عام" },
      { key: "settings.logo_upload", en: "Upload Logo", ar: "رفع الشعار" },
      { key: "settings.logo_remove", en: "Remove Logo", ar: "إزالة الشعار" },
      { key: "settings.view_stamp", en: "View Stamp", ar: "رؤية الختم" },
      {
        key: "settings.edit_stamp",
        en: "Upload/Edit Stamp",
        ar: "رفع/تعديل الختم",
      },
      {
        key: "settings.appearance_view",
        en: "View Appearance",
        ar: "عرض المظهر",
      },
      {
        key: "settings.appearance_edit",
        en: "Edit Appearance",
        ar: "تعديل المظهر",
      },
      {
        key: "settings.global_theme",
        en: "Change Unified System Theme",
        ar: "تغيير ثيم النظام الموحد",
      },
      {
        key: "settings.portal_theme",
        en: "Change Crew Portal Theme",
        ar: "تغيير ثيم بوابة الطاقم",
      },
      {
        key: "settings.dashboards_manage",
        en: "Create, Name & Customize Dashboards in Settings",
        ar: "إنشاء وتسمية وتخصيص لوحات التحكم من الإعدادات",
      },
      {
        key: "settings.nav_layout",
        en: "Change Navigation Layout",
        ar: "تغيير تخطيط التنقل",
      },
      {
        key: "settings.tab_prefs",
        en: "Customize Tab Preferences",
        ar: "تخصيص التبويبات",
      },
      { key: "settings.sounds_view", en: "View Sounds", ar: "عرض الأصوات" },
      { key: "settings.sounds_edit", en: "Edit Sounds", ar: "تعديل الأصوات" },
      {
        key: "settings.sounds_global",
        en: "Enable / Test System-Wide Audio Alerts",
        ar: "تفعيل واختبار التنبيهات الصوتية على كامل النظام والأقسام",
      },
      {
        key: "settings.positions_view",
        en: "View Positions",
        ar: "عرض الوظائف",
      },
      {
        key: "settings.positions_edit",
        en: "Edit Positions",
        ar: "تعديل الوظائف",
      },
      {
        key: "settings.airports_manage",
        en: "Manage Aerodrome Database & Custom Airports",
        ar: "إدارة وتحديث قاعدة بيانات المطارات والملاحة الجوية",
      },
      {
        key: "settings.flight_statuses_manage",
        en: "Manage Custom Aircraft & Flight Statuses",
        ar: "إدارة وتخصيص أوضاع وحالات الطائرات والرحلات",
      },
      {
        key: "settings.header_tools",
        en: "Configure Top Header Icons & Grouped Menu Order",
        ar: "تخصيص أيقونات وترتيب أدوات الشريط الرئيسي والقائمة المنسدلة",
      },
      {
        key: "settings.fleet_manage",
        en: "Manage Fleet Master Setup in Settings (Add / Delete / Extended Specs)",
        ar: "إدارة الأسطول من الإعدادات (إضافة / حذف / البيانات التفصيلية)",
      },
      {
        key: "settings.crew_manage",
        en: "Manage Crew Master Setup in Settings (Add / Delete / Extended Profiles)",
        ar: "إدارة الأطقم من الإعدادات (إضافة / حذف / الملفات التفصيلية)",
      },
      {
        key: "settings.departments_manage",
        en: "Manage Departments",
        ar: "إدارة الأقسام والإدارات",
      },
      {
        key: "settings.units_manage",
        en: "Manage Operational Units",
        ar: "إدارة الوحدات التشغيلية",
      },
      {
        key: "settings.edit",
        en: "Full Edit Settings",
        ar: "تعديل كامل للإعدادات",
      },
    ],
  },

  /* ═══ AI Assistant & System Architect ═══ */
  ai: {
    label_en: "AI Assistant & System Architect",
    label_ar: "روبوت الذكاء الاصطناعي وتطوير النظام",
    icon: "🤖",
    perms: [
      {
        key: "ai.view",
        en: "Access AI Assistant (Main Bar & Settings)",
        ar: "الدخول إلى روبوت الذكاء الاصطناعي (الشريط الأساسي والإعدادات)",
      },
      {
        key: "ai.system_help",
        en: "Ask AI for System Guide, Usage Instructions & Advice",
        ar: "سؤال الذكاء الاصطناعي عن شرح النظام وطريقة الاستعمال والنصائح",
      },
      {
        key: "ai.upload_files",
        en: "Upload Images, Forms & PDFs as Examples to AI Chat",
        ar: "رفع صور ونماذج وملفات PDF كأمثلة في شات الذكاء الاصطناعي",
      },
      {
        key: "ai.edit_design",
        en: "Allow AI Bot to Modify UI Design, Themes, Spacing & CSS",
        ar: "السماح للبوت بتعديل التصميم والألوان والمسافات وأكواد CSS",
      },
      {
        key: "ai.edit_system",
        en: "Allow AI Bot to Modify System Programming, Menus & Settings",
        ar: "السماح للبوت بتعديل برمجة المنظومة والقوائم والأقسام والإعدادات",
      },
    ],
  },

  /* ═══ Alerts ═══ */
  alerts: {
    label_en: "Alerts",
    label_ar: "التنبيهات",
    icon: "🔔",
    perms: [
      { key: "alerts.view", en: "View Alerts", ar: "عرض التنبيهات" },
      { key: "alerts.dismiss", en: "Dismiss Alerts", ar: "تجاهل التنبيهات" },
      {
        key: "alerts.manage",
        en: "Manage Alert Settings",
        ar: "إدارة إعدادات التنبيهات",
      },
    ],
  },

  /* ═══ Per-Department Notifications ═══ */
  notifications: {
    label_en: "Department Notifications",
    label_ar: "إشعارات وتنبيهات الأقسام (كرو بورتال)",
    icon: "📣",
    perms: [
      {
        key: "notifications.all",
        en: "Crew Portal: Enable Alerts for ALL Departments",
        ar: "كرو بورتال: تفعيل التنبيهات والإشعارات لجميع الأقسام",
      },
      {
        key: "notifications.schedule",
        en: "Flight Schedule & Dispatch Alerts",
        ar: "إشعارات جدول الرحلات والعمليات",
      },
      {
        key: "notifications.ground_services",
        en: "Flight & Ground Services Alerts",
        ar: "إشعارات خدمات الطيران والمناولة",
      },
      {
        key: "notifications.crew_roster",
        en: "Crew, Roster, Standby & Leave Alerts",
        ar: "إشعارات الطاقم والروستر والاحتياطي والإجازات",
      },
      {
        key: "notifications.ftl",
        en: "Duty & Flight Time Limitations (FTL) Alerts",
        ar: "إشعارات ساعات الخدمة وحدود الطيران (FTL)",
      },
      {
        key: "notifications.catering",
        en: "Catering & Dry Store Alerts",
        ar: "إشعارات التموين والمخزن الجاف",
      },
      {
        key: "notifications.camo_fleet",
        en: "Fleet, CAMO & MEL Airworthiness Alerts",
        ar: "إشعارات الأسطول والصلاحية (CAMO / MEL)",
      },
      {
        key: "notifications.training",
        en: "Training & Qualifications Alerts",
        ar: "إشعارات التدريب والتأهيل",
      },
      {
        key: "notifications.documents",
        en: "Documents, Permits & Operational Forms Alerts",
        ar: "إشعارات المستندات والتصاريح والنماذج",
      },
      {
        key: "notifications.sales",
        en: "Sales & Charter Operations Alerts",
        ar: "إشعارات المبيعات والرحلات العارضة",
      },
      {
        key: "notifications.top_management",
        en: "Top Management, GM & Approvals Alerts",
        ar: "إشعارات الإدارة العليا والاعتمادات",
      },
    ],
  },

  /* ⭐ Central Documents & Compliance Dashboard */
  documents: {
    label_en: "Documents Dashboard",
    label_ar: "مركز المستندات والامتثال",
    icon: "📁",
    perms: [
      {
        key: "documents.view",
        en: "Access Documents Dashboard",
        ar: "الوصول لمركز المستندات والامتثال",
      },
      {
        key: "documents.upload",
        en: "Upload Documents to Google Drive",
        ar: "رفع وتخزين المستندات في Google Drive",
      },
      {
        key: "documents.edit",
        en: "Edit & Renew Document Expiry",
        ar: "تعديل وتجديد صلاحيات المستندات",
      },
      {
        key: "documents.delete",
        en: "Delete Documents",
        ar: "حذف المستندات",
      },
      {
        key: "documents.manage_departments",
        en: "Manage Departments & Job Roles",
        ar: "إدارة الأقسام والتصنيفات الوظيفية",
      },
      {
        key: "documents.email_alerts",
        en: "Send Expiry Email Notifications",
        ar: "إرسال إشعارات البريد للتنبيه بالانتهاء",
      },
      {
        key: "documents.view_all_depts",
        en: "View Documents Across All Departments",
        ar: "عرض مستندات كافة الأقسام (تجاوز حصر القسم)",
      },
    ],
  },

  /* ═══ Flight Plan & Loadsheet ═══ */
  loadsheet: {
    label_en: "Flight Plan & Loadsheet",
    label_ar: "خطة الطيران واللودشيت (فلايت بلان)",
    icon: "✈️",
    perms: [
      { key: "loadsheet.view", en: "View Flight Plan & Loadsheet", ar: "عرض خطة الطيران واللودشيت" },
      { key: "loadsheet.create", en: "Calculate & Save Flight Plans / Loadsheets", ar: "حساب وحفظ خطط الطيران واللودشيت" },
      { key: "loadsheet.settings", en: "Manage Per-Aircraft W&B Settings", ar: "إدارة إعدادات الوزن والتوازن للطائرات" },
      { key: "loadsheet.delete", en: "Delete Saved Loadsheets", ar: "حذف سجلات اللودشيت" },
      { key: "loadsheet.print", en: "Print / Export Flight Plan (OFP) & Loadsheet PDF", ar: "طباعة وتصدير خطة الطيران واللودشيت PDF" },
    ],
  },
};

export const ALL_PERMS_FLAT = Object.values(ALL_PERMISSIONS).flatMap((g) =>
  g.perms.map((p) => p.key)
);

export const TOTAL_PERMS_COUNT = ALL_PERMS_FLAT.length;

/* ═══════════════════════════════════════════════════════════
 * ROLE TEMPLATES — محدثة مع CAMO/Permits/Catering/Portal
 * ═══════════════════════════════════════════════════════════ */
export const ROLE_TEMPLATES = {
  superAdmin: {
    label_en: "Super Admin",
    label_ar: "مدير عام",
    description_en: "Full system access",
    description_ar: "وصول كامل للنظام",
    color: "rose",
    icon: "👑",
    perms: ["*"],
  },
  dispatcher: {
    label_en: "Dispatcher",
    label_ar: "منظم رحلات",
    description_en: "Flight dispatcher with full ops access",
    description_ar: "منظم رحلات مع صلاحيات تشغيلية كاملة",
    color: "sky",
    icon: "📋",
    perms: [
      "dashboard.view",
      "dashboard.customize",
      "dashboard.quality_view",
      "dashboard.manage_named",
      "quality.view",
      "quality.dashboard_view",
      "quality.manage_dashboards",
      "quality.audits_view",
      "quality.audits_manage",
      "schedule.view",
      "schedule.create",
      "schedule.edit",
      "schedule.delete",
      "schedule.assign_crew",
      "schedule.gendec_view",
      "schedule.gendec_stamp",
      "schedule.gendec_no_stamp",
      "schedule.phone_directory",
      "schedule.trip_history",
      "schedule.jl_edit",
      "schedule.whatsapp_schedule",
      "ftl.view",
      "ftl.edit",
      "reports.view",
      "reports.view_all",
      "reports.export",
      "reports.print_with_stamp",
      "reports.print_without_stamp",
      "fleet.view",
      "fleet.create",
      "fleet.edit",
      "fleet.delete",
      "fleet.docs",
      "fleet.docs_edit",
      "fleet.docs_download",
      "fleet.history",
      "camo.view",
      "camo.dashboard_view",
      "mel.view",
      "permits.view",
      "permits.create",
      "permits.edit",
      "permits.print_with_stamp",
      "permits.print_without_stamp",
      "forms.view",
      "forms.create",
      "forms.edit",
      "forms.delete",
      "forms.print_with_stamp",
      "forms.print_without_stamp",
      "forms.ai_scanner",
      "catering.view",
      "catering.create",
      "catering.edit",
      "catering.dry_store",
      "catering.print_with_stamp",
      "catering.print_without_stamp",
      "crew.view",
      "crew.create",
      "crew.edit",
      "crew.delete",
      "crew.docs",
      "crew.docs_edit",
      "crew.docs_download",
      "crew.card",
      "crew.history",
      "crew.portal",
      "crew.directory",
      "portal.schedule",
      "portal.my_roster",
      "portal.my_roster_view_all",
      "portal.completed_flights",
      "portal.completed_flights_edit",
      "portal.catering",
      "portal.certificates",
      "portal.ftl",
      "portal.manuals",
      "portal.hours",
      "portal.aircraft_status",
      "portal.loadsheet",
      "portal.performance",
      "portal.operations",
      "portal.operations_manage",
      "portal.flight_forms",
      "portal.flight_forms_download",
      "portal.journey_log",
      "portal.ground_services",
      "portal.ground_services_manage",
      "portal.ground_services_manager",
      "portal.ground_services_notify",
      "portal.top_management",
      "portal.crew",
      "portal.crew_download",
      "portal.fleet",
      "portal.fleet_download",
      "portal.print_with_stamp",
      "portal.print_without_stamp",
      "portal.notifications",
      "portal.quality",
      "portal.training",
      "portal.messages",
      "portal.messages_admin",
      "portal.dark_mode",
      "portal.contacts",
      "portal.airport_directory",
      "portal.qr_login",
      "portal.whatsapp_schedule",
      "portal.settings",
      "portal.biometric_login",
      "portal.voice_ai",
      "portal.voice_ai_crew",
      "portal.voice_ai_weather",
      "portal.voice_ai_dispatch",
      "portal.voice_ai_handling",
      "portal.voice_ai_ftl",
      "portal.voice_ai_forms",
      "manuals.view",
      "manuals.upload",
      "manuals.manage",
      "manuals.audit",
      "roster.view",
      "roster.view_all_groups",
      "roster.manage_groups",
      "roster.create",
      "roster.edit",
      "roster.delete",
      "roster.publish",
      "standby.view",
      "standby.create",
      "standby.edit",
      "standby.delete",
      "leave.view",
      "leave.create",
      "leave.edit",
      "leave.approve",
      "leave.delete",
      "training.view",
      "training.dashboard_view",
      "training.manage_dashboards",
      "training.create",
      "training.edit",
      "training.delete",
      "training.view_all",
      "training.scope_flight_crew",
      "training.scope_cabin_crew",
      "training.scope_engineers",
      "training.scope_custom",
      "training.manage_positions",
      "sales.view",
      "sales.dashboard_view",
      "sales.manage_dashboards",
      "sales.charter_manage",
      "sales.quote_create",
      "sales.dispatch_schedule",
      "sales.clients_manage",
      "sales.empty_legs",
      "sales.contracts_invoicing",
      "top_management.view",
      "top_management.dashboard_view",
      "top_management.manage_dashboards",
      "top_management.approvals_manage",
      "top_management.directives_manage",
      "top_management.targets_manage",
      "tracking.view",
      "charts.view",
      "whatsapp.view",
      "whatsapp.send",
      "whatsapp.bulk",
      "email.view",
      "email.send",
      "email.bulk",
      "users.view",
      "users.history",
      "security.login_history",
      "security.audit_log",
      "security.biometric_manage",
      "settings.view",
      "settings.general_view",
      "settings.general_edit",
      "settings.logo_upload",
      "settings.logo_remove",
      "settings.view_stamp",
      "settings.edit_stamp",
      "settings.appearance_view",
      "settings.appearance_edit",
      "settings.global_theme",
      "settings.portal_theme",
      "settings.dashboards_manage",
      "settings.nav_layout",
      "settings.tab_prefs",
      "settings.sounds_view",
      "settings.sounds_edit",
      "settings.sounds_global",
      "settings.positions_view",
      "settings.positions_edit",
      "settings.airports_manage",
      "settings.flight_statuses_manage",
      "settings.header_tools",
      "settings.fleet_manage",
      "settings.crew_manage",
      "settings.edit",
      "alerts.view",
      "alerts.dismiss",
      "alerts.manage",
      "notifications.all",
      "notifications.schedule",
      "notifications.ground_services",
      "notifications.crew_roster",
      "notifications.ftl",
      "notifications.catering",
      "notifications.camo_fleet",
      "notifications.training",
      "notifications.documents",
      "notifications.sales",
      "notifications.top_management",
      "documents.view",
      "documents.upload",
      "documents.edit",
      "documents.delete",
      "documents.manage_departments",
      "documents.email_alerts",
      "documents.view_all_depts",
      "ai.view",
      "ai.system_help",
      "ai.upload_files",
      "ai.edit_design",
      "ai.edit_system",
      "loadsheet.view",
      "loadsheet.create",
      "loadsheet.settings",
      "loadsheet.delete",
      "loadsheet.print",
    ],
  },
  captain: {
    label_en: "Captain",
    label_ar: "كابتن",
    description_en: "Captain with read access to ops",
    description_ar: "كابتن بصلاحيات عرض",
    color: "amber",
    icon: "✈️",
    perms: [
      "dashboard.view",
      "dashboard.customize",
      "dashboard.quality_view",
      "quality.view",
      "quality.dashboard_view",
      "quality.audits_view",
      "schedule.view",
      "schedule.gendec_view",
      "schedule.gendec_no_stamp",
      "schedule.phone_directory",
      "schedule.trip_history",
      "schedule.jl_edit",
      "schedule.whatsapp_schedule",
      "ftl.view",
      "reports.view",
      "reports.export",
      "reports.print_without_stamp",
      "fleet.view",
      "fleet.docs",
      "fleet.docs_download",
      "camo.view",
      "camo.dashboard_view",
      "mel.view",
      "permits.view",
      "permits.print_without_stamp",
      "forms.view",
      "forms.print_without_stamp",
      "catering.view",
      "catering.print_without_stamp",
      "crew.view",
      "crew.card",
      "crew.docs",
      "crew.docs_download",
      "crew.portal",
      "crew.directory",
      "portal.schedule",
      "portal.my_roster",
      "portal.completed_flights",
      "portal.completed_flights_edit",
      "portal.catering",
      "portal.certificates",
      "portal.ftl",
      "portal.manuals",
      "portal.hours",
      "portal.aircraft_status",
      "portal.loadsheet",
      "portal.performance",
      "portal.flight_forms",
      "portal.flight_forms_download",
      "portal.journey_log",
      "portal.ground_services",
      "portal.crew",
      "portal.crew_download",
      "portal.fleet",
      "portal.fleet_download",
      "portal.print_without_stamp",
      "portal.notifications",
      "portal.dark_mode",
      "portal.contacts",
      "portal.airport_directory",
      "portal.qr_login",
      "portal.whatsapp_schedule",
      "portal.settings",
      "portal.biometric_login",
      "portal.voice_ai",
      "portal.voice_ai_crew",
      "portal.voice_ai_weather",
      "portal.voice_ai_ftl",
      "portal.voice_ai_forms",
      "security.biometric_manage",
      "manuals.view",
      "roster.view",
      "roster.view_all_groups",
      "standby.view",
      "leave.view",
      "leave.create",
      "training.view",
      "training.dashboard_view",
      "training.scope_flight_crew",
      "training.scope_custom",
      "tracking.view",
      "charts.view",
      "email.view",
      "email.send",
      "settings.view",
      "settings.general_view",
      "settings.view_stamp",
      "settings.appearance_view",
      "settings.sounds_view",
      "alerts.view",
      "notifications.schedule",
      "notifications.ground_services",
      "notifications.crew_roster",
      "notifications.ftl",
      "notifications.camo_fleet",
      "notifications.training",
      "notifications.documents",
      "documents.view",
      "documents.upload",
      "ai.view",
      "ai.system_help",
      "loadsheet.view",
      "loadsheet.create",
      "loadsheet.print",
    ],
  },
  camo: {
    label_en: "CAMO",
    label_ar: "CAMO",
    description_en: "Continuing airworthiness management",
    description_ar: "إدارة صلاحية الطيران",
    color: "purple",
    icon: "🔧",
    perms: [
      "dashboard.view",
      "dashboard.customize",
      "dashboard.quality_view",
      "quality.view",
      "quality.dashboard_view",
      "quality.manage_dashboards",
      "quality.audits_view",
      "quality.audits_manage",
      "fleet.view",
      "fleet.create",
      "fleet.edit",
      "fleet.delete",
      "fleet.docs",
      "fleet.docs_edit",
      "fleet.docs_download",
      "camo.view",
      "camo.dashboard_view",
      "camo.manage_dashboards",
      "camo.edit",
      "mel.view",
      "mel.edit",
      "permits.view",
      "permits.create",
      "permits.edit",
      "permits.delete",
      "permits.print_with_stamp",
      "permits.print_without_stamp",
      "catering.view",
      "catering.print_without_stamp",
      "crew.view",
      "crew.docs",
      "crew.docs_download",
      "portal.schedule",
      "portal.my_roster",
      "portal.completed_flights",
      "portal.catering",
      "portal.certificates",
      "portal.ftl",
      "portal.manuals",
      "portal.hours",
      "portal.aircraft_status",
      "portal.crew",
      "portal.crew_download",
      "portal.fleet",
      "portal.fleet_download",
      "portal.print_without_stamp",
      "portal.notifications",
      "portal.dark_mode",
      "portal.contacts",
      "portal.airport_directory",
      "portal.qr_login",
      "portal.settings",
      "portal.biometric_login",
      "portal.voice_ai",
      "portal.voice_ai_weather",
      "portal.voice_ai_handling",
      "security.biometric_manage",
      "manuals.view",
      "manuals.upload",
      "roster.view",
      "standby.view",
      "leave.view",
      "training.view",
      "training.dashboard_view",
      "training.scope_engineers",
      "training.scope_custom",
      "reports.view",
      "reports.view_all",
      "reports.export",
      "reports.print_with_stamp",
      "reports.print_without_stamp",
      "charts.view",
      "email.view",
      "email.send",
      "email.bulk",
      "settings.view",
      "settings.general_view",
      "settings.general_edit",
      "settings.view_stamp",
      "settings.edit_stamp",
      "settings.appearance_view",
      "settings.dashboards_manage",
      "settings.fleet_manage",
      "settings.sounds_view",
      "alerts.view",
      "alerts.dismiss",
      "notifications.schedule",
      "notifications.camo_fleet",
      "notifications.training",
      "notifications.documents",
      "ai.view",
      "ai.system_help",
      "loadsheet.view",
      "loadsheet.settings",
      "loadsheet.print",
    ],
  },
  crewMember: {
    label_en: "Crew Member",
    label_ar: "عضو طاقم",
    description_en: "Crew member with minimal access",
    description_ar: "عضو طاقم بصلاحيات محدودة",
    color: "emerald",
    icon: "👤",
    perms: [
      "dashboard.view",
      "dashboard.customize",
      "schedule.view",
      "ftl.view",
      "reports.view",
      "reports.export",
      "reports.print_without_stamp",
      "camo.view",
      "camo.dashboard_view",
      "mel.view",
      "permits.view",
      "catering.view",
      "crew.view",
      "crew.card",
      "crew.docs",
      "crew.docs_download",
      "crew.portal",
      "portal.schedule",
      "portal.my_roster",
      "portal.completed_flights",
      "portal.catering",
      "portal.certificates",
      "portal.ftl",
      "portal.manuals",
      "portal.hours",
      "portal.aircraft_status",
      "portal.loadsheet",
      "portal.performance",
      "portal.crew",
      "portal.crew_download",
      "portal.fleet",
      "portal.fleet_download",
      "portal.print_without_stamp",
      "portal.notifications",
      "portal.dark_mode",
      "portal.contacts",
      "portal.airport_directory",
      "portal.qr_login",
      "portal.settings",
      "portal.biometric_login",
      "portal.voice_ai",
      "portal.voice_ai_crew",
      "portal.voice_ai_weather",
      "portal.voice_ai_ftl",
      "security.biometric_manage",
      "manuals.view",
      "roster.view",
      "standby.view",
      "leave.view",
      "leave.create",
      "training.view",
      "training.dashboard_view",
      "training.scope_flight_crew",
      "training.scope_cabin_crew",
      "training.scope_custom",
      "settings.view",
      "settings.general_view",
      "settings.appearance_view",
      "settings.sounds_view",
      "alerts.view",
      "notifications.schedule",
      "notifications.crew_roster",
      "notifications.ftl",
      "notifications.training",
      "notifications.documents",
      "ai.view",
      "ai.system_help",
      "loadsheet.view",
    ],
  },
};

/* ═══════════════════════════════════════════════════════════
 * Global Roles storage & Automatic Release Sync
 * ═══════════════════════════════════════════════════════════ */
export const getAllPermissionKeys = () => {
  const keys = new Set();
  Object.values(ALL_PERMISSIONS || {}).forEach((group) => {
    (group?.perms || []).forEach((p) => {
      if (p?.key) keys.add(String(p.key).trim());
    });
  });
  return Array.from(keys);
};

// Safe non-privileged legacy alias map (never auto-grants restricted permissions)
const LEGACY_PERMISSION_ALIASES = {
  "portal.ground_services_notify": ["notifications.ground_services"],
};

const _FULL_ADMIN_ROLE_NAMES = new Set([
  "admin",
  "superadmin",
  "super_admin",
  "super admin",
  "system_admin",
  "system admin",
  "administrator",
]);

export const syncRolePermissions = (role) => {
  if (!role || typeof role !== "object") return role;
  const rawName = String(role.name || role.id || "").trim().toLowerCase();
  const isFullAdmin = _FULL_ADMIN_ROLE_NAMES.has(rawName);
  const rawPerms = Array.isArray(role.perms)
    ? role.perms
    : typeof role.perms === "string"
    ? role.perms.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  if (isFullAdmin || rawPerms.includes("*")) {
    const nextPerms = ["*"];
    const changed =
      !Array.isArray(role.perms) ||
      role.perms.length !== 1 ||
      role.perms[0] !== "*";
    return changed ? { ...role, perms: nextPerms } : role;
  }

  const seen = new Set();
  const nextPerms = [];
  rawPerms.forEach((p) => {
    const clean = String(p || "").trim();
    if (!clean) return;
    if (!seen.has(clean)) {
      seen.add(clean);
      nextPerms.push(clean);
    }
    const aliases = LEGACY_PERMISSION_ALIASES[clean];
    if (aliases) {
      aliases.forEach((a) => {
        if (!seen.has(a)) {
          seen.add(a);
          nextPerms.push(a);
        }
      });
    }
  });

  const changed =
    !Array.isArray(role.perms) ||
    role.perms.length !== nextPerms.length ||
    role.perms.some((val, i) => val !== nextPerms[i]);

  return changed ? { ...role, perms: nextPerms } : role;
};

export const syncRolesList = (roles) => {
  if (!Array.isArray(roles)) return { roles: [], changed: false };
  let changed = false;
  const synced = roles.map((r) => {
    const next = syncRolePermissions(r);
    if (next !== r) changed = true;
    return next;
  });
  return { roles: synced, changed };
};

let _globalRoles = [];
export const setGlobalRoles = (r) => {
  const { roles: synced } = syncRolesList(Array.isArray(r) ? r : []);
  _globalRoles = synced;
};
export const getGlobalRoles = () => _globalRoles;

let _globalNamedDashboards = [];
export const setGlobalNamedDashboards = (list) => {
  _globalNamedDashboards = Array.isArray(list) ? list : [];
};
export const getGlobalNamedDashboards = () => _globalNamedDashboards;

let _globalRosterGroups = [];
export const setGlobalRosterGroups = (list) => {
  _globalRosterGroups = Array.isArray(list) ? list : [];
};
export const getGlobalRosterGroups = () => _globalRosterGroups;

export const getNamedDashboardPermKeys = (dashId) => {
  const cleanId = String(dashId || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 42);
  return {
    view: `named_dash.${cleanId}.view`,
    edit: `named_dash.${cleanId}.edit`,
  };
};

export const getRosterGroupPermKeys = (groupId) => {
  const cleanId = String(groupId || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 42);
  return {
    view: `roster_grp.${cleanId}.view`,
    edit: `roster_grp.${cleanId}.edit`,
  };
};

export const getPermissionsWithNamedDashboards = (
  customDashboards,
  customRosterGroups
) => {
  const dashList = Array.isArray(customDashboards)
    ? customDashboards
    : _globalNamedDashboards;
  const groupList = Array.isArray(customRosterGroups)
    ? customRosterGroups
    : _globalRosterGroups;

  const dynamicDashPerms = [];
  (Array.isArray(dashList) ? dashList : []).forEach((d) => {
    if (!d || !d.id) return;
    const keys = getNamedDashboardPermKeys(d.id);
    const titleEn = d.name || d.nameAr || d.id;
    const titleAr = d.nameAr || d.name || d.id;
    const scopeTagEn =
      d.scope === "main"
        ? "Main"
        : d.scope === "sales"
        ? "Sales & Charter"
        : d.scope === "top_management"
        ? "Top Management"
        : d.scope === "camo"
        ? "CAMO"
        : d.scope === "training"
        ? "Training"
        : d.scope === "both"
        ? "Main & Quality"
        : "Quality Mgmt";
    const scopeTagAr =
      d.scope === "main"
        ? "الرئيسية"
        : d.scope === "sales"
        ? "المبيعات والرحلات العارضة"
        : d.scope === "top_management"
        ? "الإدارة العليا"
        : d.scope === "camo"
        ? "CAMO"
        : d.scope === "training"
        ? "التدريب"
        : d.scope === "both"
        ? "الرئيسية والجودة"
        : "إدارة الجودة";
    dynamicDashPerms.push(
      {
        key: keys.view,
        en: `[${scopeTagEn}] "${titleEn}" — View`,
        ar: `[${scopeTagAr}] "${titleAr}" — عرض`,
      },
      {
        key: keys.edit,
        en: `[${scopeTagEn}] "${titleEn}" — Edit & Customize`,
        ar: `[${scopeTagAr}] "${titleAr}" — تعديل وتخصيص`,
      }
    );
  });

  const dynamicGroupPerms = [];
  (Array.isArray(groupList) ? groupList : []).forEach((g) => {
    if (!g || !g.id) return;
    const keys = getRosterGroupPermKeys(g.id);
    const titleEn = g.name || g.nameAr || g.id;
    const titleAr = g.nameAr || g.name || g.id;
    dynamicGroupPerms.push(
      {
        key: keys.view,
        en: `"${titleEn}" — View Group Roster/Leave/Standby`,
        ar: `"${titleAr}" — عرض روستر وإجازات واحتياطي المجموعة`,
      },
      {
        key: keys.edit,
        en: `"${titleEn}" — Edit Group Shifts & Requests`,
        ar: `"${titleAr}" — تعديل مناوبات وطلبات المجموعة`,
      }
    );
  });

  const extra = {};
  if (dynamicGroupPerms.length > 0) {
    extra.roster_groups = {
      label_en: "Roster Groups Access",
      label_ar: "صلاحيات مجموعات الروستر",
      icon: "👥",
      perms: dynamicGroupPerms,
    };
  }
  if (dynamicDashPerms.length > 0) {
    extra.named_dashboards = {
      label_en: "Named Dashboards Access",
      label_ar: "صلاحيات اللوحات المسماة",
      icon: "🗂️",
      perms: dynamicDashPerms,
    };
  }

  if (Object.keys(extra).length === 0) return ALL_PERMISSIONS;
  return {
    ...ALL_PERMISSIONS,
    ...extra,
  };
};

/* ═══════════════════════════════════════════════════════════
 * Helpers & Legacy Crew Portal Schema Migration (v2)
 * ═══════════════════════════════════════════════════════════ */
export const PORTAL_SCHEMA_MARKER = "portal._v2";
export const PRINT_SCHEMA_MARKER = "portal._print_v1";
export const QUALITY_SCHEMA_MARKER = "quality._v1";
export const OPS_V2_SCHEMA_MARKER = "quality._v2";
export const OPS_V3_SCHEMA_MARKER = "ops._v3";
export const OPS_V4_SCHEMA_MARKER = "portal._ops_v4";
export const OPS_V5_SCHEMA_MARKER = "ops._v5";
export const OPS_V6_SCHEMA_MARKER = "ops._v6";
export const OPS_V7_SCHEMA_MARKER = "ops._v7";
export const OPS_V8_SCHEMA_MARKER = "ops._v8";
export const OPS_V9_SCHEMA_MARKER = "ops._v9";
export const OPS_V10_SCHEMA_MARKER = "ops._v10";
export const OPS_V11_SCHEMA_MARKER = "ops._v11";
export const OPS_V12_SCHEMA_MARKER = "ops._v12";
export const OPS_V13_SCHEMA_MARKER = "ops._v13";
export const OPS_V14_SCHEMA_MARKER = "ops._v14";
export const OPS_V15_SCHEMA_MARKER = "ops._v15";
export const OPS_V16_SCHEMA_MARKER = "ops._v16";
export const OPS_V17_SCHEMA_MARKER = "ops._v17";
export const OPS_V18_SCHEMA_MARKER = "ops._v18";
export const OPS_V19_SCHEMA_MARKER = "ops._v19";
export const OPS_V20_SCHEMA_MARKER = "ops._v20";
export const OPS_V21_SCHEMA_MARKER = "ops._v21";

export const NOTIFICATION_DEPARTMENTS = [
  {
    id: "schedule",
    perm: "notifications.schedule",
    label_ar: "جدول الرحلات والعمليات",
    label_en: "Schedule & Flight Ops",
  },
  {
    id: "ground_services",
    perm: "notifications.ground_services",
    label_ar: "خدمات الطيران والمناولة",
    label_en: "Flight & Ground Services",
  },
  {
    id: "crew_roster",
    perm: "notifications.crew_roster",
    label_ar: "الأطقم والروستر والاحتياطي",
    label_en: "Crew, Roster & Standby",
  },
  {
    id: "ftl",
    perm: "notifications.ftl",
    label_ar: "ساعات وحدود الطيران (FTL)",
    label_en: "Duty & FTL Limits",
  },
  {
    id: "catering",
    perm: "notifications.catering",
    label_ar: "التموين والمخزن الجاف",
    label_en: "Catering & Dry Store",
  },
  {
    id: "camo_fleet",
    perm: "notifications.camo_fleet",
    label_ar: "الأسطول والصلاحية (CAMO / MEL)",
    label_en: "Fleet, CAMO & MEL",
  },
  {
    id: "training",
    perm: "notifications.training",
    label_ar: "التدريب والتأهيل",
    label_en: "Training & Qualifications",
  },
  {
    id: "documents",
    perm: "notifications.documents",
    label_ar: "المستندات والتصاريح والنماذج",
    label_en: "Documents, Permits & Forms",
  },
  {
    id: "sales",
    perm: "notifications.sales",
    label_ar: "المبيعات والرحلات العارضة",
    label_en: "Sales & Charter",
  },
  {
    id: "top_management",
    perm: "notifications.top_management",
    label_ar: "الإدارة العليا والاعتمادات",
    label_en: "Top Management & Approvals",
  },
];

export const PORTAL_DEFAULT_VIEW_PERMS = [
  "portal.schedule",
  "portal.my_roster",
  "portal.completed_flights",
  "portal.catering",
  "portal.aircraft_status",
  "portal.loadsheet",
  "portal.performance",
  "portal.ground_services",
  "portal.certificates",
  "portal.ftl",
  "portal.manuals",
  "portal.hours",
  "portal.crew",
  "portal.crew_download",
  "portal.fleet",
  "portal.fleet_download",
  "portal.print_without_stamp",
  "portal.notifications",
  "portal.messages",
  "portal.dark_mode",
  "portal.contacts",
  "portal.airport_directory",
  "portal.qr_login",
  "portal.settings",
  "portal.biometric_login",
  "portal.voice_ai",
  "portal.voice_ai_crew",
  "portal.voice_ai_weather",
  "portal.voice_ai_dispatch",
  "portal.voice_ai_handling",
  "portal.voice_ai_ftl",
  "portal.voice_ai_forms",
];

const _parsePerms = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

const _normalizeRole = (s) =>
  String(s || "")
    .trim()
    .toLowerCase();

const _DEPRECATED_PERM_KEYS = new Set([
  "reports.export_stamp",
  "operations.view",
  "operations.manage",
  "flight_forms.view",
  "flight_forms.download",
  "schedule.journey_log",
]);

export const ACCESS_MARKER_PREFIX = "__access:";
export const PROFILE_MARKER_PREFIX = "__profile:";

export const USER_ACCESS_MODES = {
  ROLE_DEFAULT: "role_default",
  STANDARD_ONLY: "standard_only",
  PORTAL_ONLY: "portal_only",
  MOBILE_PORTAL: "mobile_portal",
  BOTH: "both",
};

const _VALID_ACCESS_MODES = new Set([
  USER_ACCESS_MODES.STANDARD_ONLY,
  USER_ACCESS_MODES.PORTAL_ONLY,
  USER_ACCESS_MODES.MOBILE_PORTAL,
  USER_ACCESS_MODES.BOTH,
]);

export const stripAccessMarkers = (perms) =>
  _parsePerms(perms).filter(
    (p) =>
      typeof p === "string" &&
      !p.startsWith(ACCESS_MARKER_PREFIX) &&
      !p.startsWith(PROFILE_MARKER_PREFIX)
  );

export const getUserAccessMode = (userOrPerms) => {
  const list = Array.isArray(userOrPerms)
    ? userOrPerms
    : _parsePerms(userOrPerms?.perms);
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const p = list[i];
    if (typeof p === "string" && p.startsWith(ACCESS_MARKER_PREFIX)) {
      const mode = p.slice(ACCESS_MARKER_PREFIX.length);
      if (_VALID_ACCESS_MODES.has(mode)) return mode;
    }
  }
  return USER_ACCESS_MODES.ROLE_DEFAULT;
};

export const setUserAccessModeInPerms = (perms, mode) => {
  const cleaned = stripAccessMarkers(perms);
  if (!mode || !_VALID_ACCESS_MODES.has(mode)) return cleaned;
  return [...cleaned, `${ACCESS_MARKER_PREFIX}${mode}`];
};

export const stripInternalPermMarkers = (perms) =>
  _parsePerms(perms).filter(
    (p) =>
      typeof p === "string" &&
      !p.startsWith("portal._") &&
      !p.startsWith("quality._") &&
      !p.startsWith("ops._") &&
      !p.startsWith(ACCESS_MARKER_PREFIX) &&
      !p.startsWith(PROFILE_MARKER_PREFIX) &&
      !_DEPRECATED_PERM_KEYS.has(p)
  );

export const markPortalSchemaSaved = (perms) => {
  const list = stripAccessMarkers(_parsePerms(perms));
  if (list.includes("*")) return ["*"];
  return Array.from(
    new Set([
      ...stripInternalPermMarkers(list),
      PORTAL_SCHEMA_MARKER,
      PRINT_SCHEMA_MARKER,
      QUALITY_SCHEMA_MARKER,
      OPS_V2_SCHEMA_MARKER,
      OPS_V3_SCHEMA_MARKER,
      OPS_V4_SCHEMA_MARKER,
      OPS_V5_SCHEMA_MARKER,
      OPS_V6_SCHEMA_MARKER,
      OPS_V7_SCHEMA_MARKER,
      OPS_V8_SCHEMA_MARKER,
      OPS_V9_SCHEMA_MARKER,
      OPS_V10_SCHEMA_MARKER,
      OPS_V11_SCHEMA_MARKER,
      OPS_V12_SCHEMA_MARKER,
      OPS_V13_SCHEMA_MARKER,
      OPS_V14_SCHEMA_MARKER,
      OPS_V15_SCHEMA_MARKER,
      OPS_V16_SCHEMA_MARKER,
      OPS_V17_SCHEMA_MARKER,
      OPS_V18_SCHEMA_MARKER,
      OPS_V19_SCHEMA_MARKER,
      OPS_V20_SCHEMA_MARKER,
      OPS_V21_SCHEMA_MARKER,
    ])
  );
};

/**
 * Ensures roles/users persisted before `portal._v2` & `portal._print_v1`
 * automatically receive sensible defaults, while strictly honoring exact
 * checked/unchecked state (both WITH stamp and WITHOUT stamp) once saved.
 */
export const upgradeLegacyPortalPerms = (rawPerms, roleName = "") => {
  const perms = _parsePerms(rawPerms);
  if (perms.length === 0) return [];
  if (perms.includes("*")) return perms;

  const roleNorm = _normalizeRole(roleName);
  const additions = [];

  if (!perms.includes(PORTAL_SCHEMA_MARKER)) {
    const hasAnyPortalIcon = perms.some(
      (p) =>
        typeof p === "string" &&
        p.startsWith("portal.") &&
        !p.startsWith("portal._")
    );
    const hasPortalContext =
      perms.includes("crew.portal") ||
      hasAnyPortalIcon ||
      ["crewmember", "crew_member", "captain", "dispatcher", "camo"].includes(
        roleNorm
      );

    if (hasPortalContext) {
      if (!hasAnyPortalIcon) {
        additions.push(...PORTAL_DEFAULT_VIEW_PERMS, "catering.view");
      } else {
        additions.push(
          "portal.completed_flights",
          "portal.catering",
          "catering.view"
        );
      }

      if (
        perms.includes("schedule.edit") ||
        ["captain", "dispatcher"].includes(roleNorm)
      ) {
        additions.push("portal.completed_flights_edit");
      }
    }
  }

  if (!perms.includes(PRINT_SCHEMA_MARKER)) {
    const combined = new Set([...perms, ...additions]);

    if (combined.has("reports.export_stamp")) {
      additions.push("reports.print_with_stamp");
      if (combined.has("crew.portal")) {
        additions.push("portal.print_with_stamp");
      }
    }

    if (combined.has("reports.export") || combined.has("reports.view")) {
      additions.push("reports.print_without_stamp");
      if (combined.has("crew.portal")) {
        additions.push("portal.print_without_stamp");
      }
    }

    if (combined.has("schedule.edit") || roleNorm === "dispatcher") {
      additions.push("schedule.gendec_stamp", "schedule.gendec_no_stamp");
    } else if (
      combined.has("schedule.view") ||
      combined.has("schedule.gendec_view")
    ) {
      additions.push("schedule.gendec_no_stamp");
    }

    if (combined.has("permits.edit") && roleNorm === "dispatcher") {
      additions.push("permits.print_with_stamp", "permits.print_without_stamp");
    } else if (combined.has("permits.view") || combined.has("permits.edit")) {
      additions.push("permits.print_without_stamp");
    }

    if (combined.has("forms.edit") && roleNorm === "dispatcher") {
      additions.push("forms.print_with_stamp", "forms.print_without_stamp");
    } else if (combined.has("forms.view") || combined.has("forms.edit")) {
      additions.push("forms.print_without_stamp");
    }

    if (combined.has("catering.edit") && roleNorm === "dispatcher") {
      additions.push(
        "catering.print_with_stamp",
        "catering.print_without_stamp"
      );
    } else if (combined.has("catering.view") || combined.has("catering.edit")) {
      additions.push("catering.print_without_stamp");
    }
  }

  // Ensure existing custom-perm users can customize their dashboard and see quality widgets if they hold quality-related view perms
  additions.push("dashboard.customize");
  if (
    perms.includes("camo.view") ||
    perms.includes("training.view") ||
    perms.includes("manuals.view") ||
    perms.includes("alerts.view")
  ) {
    additions.push("dashboard.quality_view");
  }

  if (!perms.includes(QUALITY_SCHEMA_MARKER)) {
    const combinedQ = new Set([...perms, ...additions]);
    if (
      combinedQ.has("dashboard.quality_view") ||
      combinedQ.has("camo.view") ||
      ["dispatcher", "camo", "captain"].includes(roleNorm) ||
      roleNorm.includes("quality")
    ) {
      additions.push("quality.view", "quality.audits_view");
    }
    if (
      combinedQ.has("camo.edit") ||
      combinedQ.has("users.perms") ||
      combinedQ.has("settings.edit") ||
      ["dispatcher", "camo"].includes(roleNorm) ||
      roleNorm.includes("quality")
    ) {
      additions.push("quality.audits_manage", "quality.manage_dashboards");
    }
    if (
      combinedQ.has("users.perms") ||
      combinedQ.has("settings.edit") ||
      roleNorm === "dispatcher"
    ) {
      additions.push("dashboard.manage_named");
    }
  }

  if (!perms.includes(OPS_V2_SCHEMA_MARKER)) {
    const combinedV2 = new Set([...perms, ...additions]);
    if (combinedV2.has("quality.view")) {
      additions.push("quality.dashboard_view");
    }
    if (combinedV2.has("camo.view")) {
      additions.push("camo.dashboard_view");
    }
    if (
      combinedV2.has("camo.edit") ||
      combinedV2.has("users.perms") ||
      ["camo", "dispatcher"].includes(roleNorm)
    ) {
      additions.push("camo.manage_dashboards");
    }
    if (combinedV2.has("training.view")) {
      additions.push("training.dashboard_view");
    }
    if (
      combinedV2.has("training.edit") ||
      combinedV2.has("users.perms") ||
      roleNorm === "dispatcher"
    ) {
      additions.push("training.manage_dashboards");
    }
    if (
      combinedV2.has("roster.edit") ||
      combinedV2.has("schedule.assign_crew") ||
      ["dispatcher", "captain"].includes(roleNorm)
    ) {
      additions.push("roster.view_all_groups");
    }
    if (
      combinedV2.has("roster.publish") ||
      combinedV2.has("users.perms") ||
      roleNorm === "dispatcher"
    ) {
      additions.push("roster.manage_groups");
    }
    if (combinedV2.has("leave.approve")) {
      additions.push("leave.edit");
    }
  }

  if (!perms.includes(OPS_V4_SCHEMA_MARKER)) {
    const combinedV4 = new Set([...perms, ...additions]);
    if (combinedV4.has("operations.view")) {
      additions.push("portal.operations");
    }
    if (combinedV4.has("operations.manage")) {
      additions.push("portal.operations", "portal.operations_manage");
    }
    if (combinedV4.has("flight_forms.view")) {
      additions.push("portal.flight_forms");
    }
    if (combinedV4.has("flight_forms.download")) {
      additions.push("portal.flight_forms", "portal.flight_forms_download");
    }
    if (combinedV4.has("schedule.journey_log")) {
      additions.push("portal.journey_log");
    }
    if (
      combinedV4.has("schedule.create") ||
      combinedV4.has("schedule.edit") ||
      roleNorm === "dispatcher"
    ) {
      additions.push(
        "portal.operations",
        "portal.operations_manage",
        "portal.flight_forms",
        "portal.flight_forms_download",
        "portal.journey_log"
      );
    }
    if (
      combinedV4.has("portal.completed_flights_edit") ||
      roleNorm === "captain"
    ) {
      additions.push(
        "portal.journey_log",
        "portal.flight_forms",
        "portal.flight_forms_download"
      );
    }
  }

  if (!perms.includes(OPS_V5_SCHEMA_MARKER)) {
    const combinedV5 = new Set([...perms, ...additions]);

    if (
      combinedV5.has("schedule.view") ||
      combinedV5.has("dashboard.customize") ||
      combinedV5.has("dashboard.quality_view")
    ) {
      additions.push("dashboard.view");
    }

    if (combinedV5.has("schedule.view")) {
      additions.push("schedule.trip_history");
    }

    if (
      combinedV5.has("schedule.edit") ||
      combinedV5.has("portal.completed_flights_edit") ||
      ["dispatcher", "captain"].includes(roleNorm)
    ) {
      additions.push("schedule.jl_edit");
    }

    if (
      combinedV5.has("dashboard.manage_named") ||
      combinedV5.has("quality.manage_dashboards") ||
      combinedV5.has("camo.manage_dashboards") ||
      combinedV5.has("training.manage_dashboards") ||
      combinedV5.has("settings.edit") ||
      combinedV5.has("users.perms") ||
      roleNorm === "dispatcher"
    ) {
      additions.push("settings.dashboards_manage");
    }

    if (
      combinedV5.has("forms.create") ||
      combinedV5.has("forms.edit") ||
      combinedV5.has("permits.create") ||
      combinedV5.has("permits.edit") ||
      roleNorm === "dispatcher"
    ) {
      additions.push("forms.ai_scanner");
    }

    if (combinedV5.has("settings.appearance_edit")) {
      additions.push("settings.portal_theme");
    }

    if (
      combinedV5.has("settings.general_edit") ||
      combinedV5.has("settings.edit") ||
      roleNorm === "dispatcher"
    ) {
      additions.push(
        "settings.airports_manage",
        "settings.flight_statuses_manage",
        "settings.header_tools"
      );
    }

    if (["dispatcher", "captain"].includes(roleNorm)) {
      additions.push("schedule.phone_directory", "crew.directory");
    }
  }

  if (!perms.includes(OPS_V6_SCHEMA_MARKER)) {
    const combinedV6 = new Set([...perms, ...additions]);

    if (
      combinedV6.has("schedule.view") ||
      combinedV6.has("dashboard.view") ||
      roleNorm === "dispatcher"
    ) {
      additions.push("sales.view", "sales.dashboard_view");
    }

    if (roleNorm === "dispatcher") {
      additions.push(
        "sales.manage_dashboards",
        "sales.charter_manage",
        "sales.quote_create",
        "sales.dispatch_schedule",
        "sales.clients_manage",
        "sales.empty_legs",
        "sales.contracts_invoicing"
      );
    }
  }

  if (!perms.includes(OPS_V7_SCHEMA_MARKER)) {
    const combinedV7 = new Set([...perms, ...additions]);

    if (
      roleNorm === "dispatcher" ||
      roleNorm.includes("manager") ||
      roleNorm.includes("executive") ||
      roleNorm === "gm" ||
      combinedV7.has("users.perms") ||
      combinedV7.has("settings.edit")
    ) {
      additions.push(
        "top_management.view",
        "top_management.dashboard_view",
        "top_management.manage_dashboards",
        "top_management.approvals_manage",
        "top_management.directives_manage",
        "top_management.targets_manage",
        "portal.top_management"
      );
    }
  }

  if (!perms.includes(OPS_V8_SCHEMA_MARKER)) {
    const combinedV8 = new Set([...perms, ...additions]);
    if (
      combinedV8.has("crew.portal") ||
      combinedV8.has("portal.schedule") ||
      combinedV8.has("roster.view") ||
      ["dispatcher", "captain", "camo", "crewmember", "crew_member"].includes(roleNorm)
    ) {
      additions.push("portal.my_roster");
    }
  }

  if (!perms.includes(OPS_V9_SCHEMA_MARKER)) {
    const combinedV9 = new Set([...perms, ...additions]);
    if (
      combinedV9.has("fleet.create") ||
      combinedV9.has("fleet.delete") ||
      combinedV9.has("camo.edit") ||
      combinedV9.has("settings.edit") ||
      roleNorm === "dispatcher" ||
      roleNorm === "camo"
    ) {
      additions.push("settings.fleet_manage", "fleet.edit", "fleet.docs_edit");
    }
    if (
      combinedV9.has("crew.create") ||
      combinedV9.has("crew.delete") ||
      combinedV9.has("users.create") ||
      combinedV9.has("settings.edit") ||
      roleNorm === "dispatcher"
    ) {
      additions.push("settings.crew_manage", "crew.edit");
    }
  }

  if (!perms.includes(OPS_V10_SCHEMA_MARKER)) {
    const combinedV10 = new Set([...perms, ...additions]);
    if (
      combinedV10.has("settings.view") ||
      ["dispatcher", "captain", "camo", "crewmember", "crew_member"].includes(roleNorm)
    ) {
      additions.push("ai.view", "ai.system_help");
    }
    if (
      combinedV10.has("settings.edit") ||
      combinedV10.has("users.perms") ||
      roleNorm === "dispatcher"
    ) {
      additions.push("ai.view", "ai.system_help", "ai.upload_files", "ai.edit_design", "ai.edit_system");
    }
  }

  if (!perms.includes(OPS_V11_SCHEMA_MARKER)) {
    const combinedV11 = new Set([...perms, ...additions]);
    const hasPortalEnabled =
      combinedV11.has("crew.portal") ||
      Array.from(combinedV11).some((k) => k.startsWith("portal.") && !k.startsWith("portal._")) ||
      ["dispatcher", "captain", "camo", "crewmember", "crew_member"].includes(roleNorm);

    if (hasPortalEnabled) {
      if (combinedV11.has("crew.view") || combinedV11.has("crew.docs") || combinedV11.has("portal.certificates") || roleNorm === "dispatcher" || roleNorm === "captain") {
        additions.push("portal.crew", "portal.crew_download");
      } else {
        additions.push("portal.crew");
      }
      if (combinedV11.has("fleet.view") || combinedV11.has("fleet.docs") || combinedV11.has("portal.aircraft_status") || roleNorm === "dispatcher" || roleNorm === "camo" || roleNorm === "captain") {
        additions.push("portal.fleet", "portal.fleet_download");
      } else {
        additions.push("portal.fleet");
      }
    }
  }

  if (!perms.includes(OPS_V12_SCHEMA_MARKER)) {
    const combinedV12 = new Set([...perms, ...additions]);
    const hasExplicitTrainingScope =
      combinedV12.has("training.view_all") ||
      combinedV12.has("training.scope_flight_crew") ||
      combinedV12.has("training.scope_cabin_crew") ||
      combinedV12.has("training.scope_engineers") ||
      combinedV12.has("training.scope_custom");
    if (!hasExplicitTrainingScope && combinedV12.has("training.view")) {
      if (
        combinedV12.has("training.edit") ||
        combinedV12.has("training.manage_dashboards") ||
        combinedV12.has("users.perms") ||
        roleNorm === "dispatcher"
      ) {
        additions.push(
          "training.view_all",
          "training.scope_flight_crew",
          "training.scope_cabin_crew",
          "training.scope_engineers",
          "training.scope_custom",
          "training.manage_positions"
        );
      } else if (roleNorm === "camo" || roleNorm.includes("eng")) {
        additions.push("training.scope_engineers", "training.scope_custom");
      } else if (roleNorm === "captain") {
        additions.push("training.scope_flight_crew", "training.scope_custom");
      } else {
        additions.push(
          "training.scope_flight_crew",
          "training.scope_cabin_crew",
          "training.scope_custom"
        );
      }
    }
  }

  if (!perms.includes(OPS_V13_SCHEMA_MARKER)) {
    const combinedV13 = new Set([...perms, ...additions]);
    const hasPortalEnabled =
      combinedV13.has("crew.portal") ||
      Array.from(combinedV13).some((k) => k.startsWith("portal.") && !k.startsWith("portal._")) ||
      ["dispatcher", "captain", "camo", "crewmember", "crew_member"].includes(roleNorm);

    if (hasPortalEnabled) {
      additions.push("portal.notifications", "portal.dark_mode");
      if (
        combinedV13.has("crew.directory") ||
        combinedV13.has("schedule.phone_directory") ||
        ["dispatcher", "captain", "camo", "crewmember", "crew_member"].includes(roleNorm)
      ) {
        additions.push("portal.contacts");
      }
    }
  }

  if (!perms.includes(OPS_V14_SCHEMA_MARKER)) {
    const combinedV14 = new Set([...perms, ...additions]);
    if (
      combinedV14.has("portal.loadsheet") ||
      combinedV14.has("loadsheet.view") ||
      combinedV14.has("crew.portal") ||
      ["dispatcher", "captain", "crewmember", "crew_member"].includes(roleNorm)
    ) {
      additions.push("portal.performance");
    }
  }

  if (!perms.includes(OPS_V15_SCHEMA_MARKER)) {
    const combinedV15 = new Set([...perms, ...additions]);
    if (
      combinedV15.has("portal.operations_manage") ||
      combinedV15.has("schedule.edit") ||
      roleNorm === "dispatcher"
    ) {
      additions.push("portal.ground_services", "portal.ground_services_manage");
    } else if (
      combinedV15.has("portal.operations") ||
      combinedV15.has("schedule.view") ||
      roleNorm === "captain"
    ) {
      additions.push("portal.ground_services");
    }
  }

  if (!perms.includes(OPS_V16_SCHEMA_MARKER)) {
    const combinedV16 = new Set([...perms, ...additions]);
    if (
      combinedV16.has("portal.ground_services_manage") ||
      combinedV16.has("reports.view_all") ||
      combinedV16.has("schedule.edit") ||
      roleNorm === "dispatcher"
    ) {
      additions.push("portal.ground_services_manager");
    }
  }

  if (!perms.includes(OPS_V17_SCHEMA_MARKER)) {
    const combinedV17 = new Set([...perms, ...additions]);
    if (
      combinedV17.has("portal.ground_services_manager") ||
      combinedV17.has("portal.ground_services_manage") ||
      roleNorm === "dispatcher"
    ) {
      additions.push("portal.ground_services_notify");
    }
  }

  if (!perms.includes(OPS_V18_SCHEMA_MARKER)) {
    const combinedV18 = new Set([...perms, ...additions]);
    if (
      combinedV18.has("schedule.view") ||
      combinedV18.has("portal.schedule") ||
      combinedV18.has("portal.schedule_view_all") ||
      roleNorm === "dispatcher" ||
      roleNorm === "captain"
    ) {
      additions.push("notifications.schedule");
    }
    if (
      combinedV18.has("portal.ground_services_notify") ||
      combinedV18.has("portal.ground_services_manager") ||
      combinedV18.has("portal.ground_services_manage") ||
      roleNorm === "dispatcher"
    ) {
      additions.push("notifications.ground_services");
    }
    if (
      combinedV18.has("crew.view") ||
      combinedV18.has("roster.view") ||
      combinedV18.has("portal.my_roster") ||
      roleNorm === "dispatcher" ||
      roleNorm === "captain"
    ) {
      additions.push("notifications.crew_roster");
    }
    if (combinedV18.has("ftl.view") || combinedV18.has("portal.ftl")) {
      additions.push("notifications.ftl");
    }
    if (combinedV18.has("catering.view") || combinedV18.has("portal.catering")) {
      additions.push("notifications.catering");
    }
    if (
      combinedV18.has("camo.view") ||
      combinedV18.has("fleet.view") ||
      combinedV18.has("portal.aircraft_status") ||
      roleNorm === "camo"
    ) {
      additions.push("notifications.camo_fleet");
    }
    if (combinedV18.has("training.view")) {
      additions.push("notifications.training");
    }
    if (
      combinedV18.has("documents.view") ||
      combinedV18.has("permits.view") ||
      combinedV18.has("forms.view") ||
      combinedV18.has("crew.docs")
    ) {
      additions.push("notifications.documents");
    }
    if (combinedV18.has("sales.view") || roleNorm === "dispatcher") {
      additions.push("notifications.sales");
    }
    if (
      combinedV18.has("top_management.view") ||
      combinedV18.has("portal.top_management") ||
      roleNorm === "dispatcher"
    ) {
      additions.push("notifications.top_management");
    }
  }

  if (!perms.includes(OPS_V19_SCHEMA_MARKER)) {
    const combinedV19 = new Set([...perms, ...additions]);
    if (
      combinedV19.has("schedule.view") ||
      combinedV19.has("schedule.edit") ||
      roleNorm === "dispatcher" ||
      roleNorm === "captain"
    ) {
      additions.push("schedule.whatsapp_schedule");
    }
    if (
      combinedV19.has("portal.operations") ||
      combinedV19.has("portal.operations_manage") ||
      combinedV19.has("schedule.edit") ||
      roleNorm === "dispatcher" ||
      roleNorm === "captain"
    ) {
      additions.push("portal.whatsapp_schedule");
    }
    const hasPortalEnabled =
      combinedV19.has("crew.portal") ||
      Array.from(combinedV19).some((k) => k.startsWith("portal.") && !k.startsWith("portal._")) ||
      ["dispatcher", "captain", "camo", "crewmember", "crew_member"].includes(roleNorm);
    if (hasPortalEnabled) {
      additions.push(
        "portal.airport_directory",
        "portal.qr_login",
        "portal.settings",
        "portal.biometric_login",
        "security.biometric_manage"
      );
    }
  }

  if (!perms.includes(OPS_V20_SCHEMA_MARKER)) {
    const combinedV20 = new Set([...perms, ...additions]);
    // Global audio alerts enabled for all active roles
    additions.push("settings.sounds_view", "settings.sounds_global", "alerts.view");
    if (
      combinedV20.has("schedule.view") ||
      combinedV20.has("schedule.edit") ||
      roleNorm === "dispatcher" ||
      roleNorm === "captain"
    ) {
      additions.push("schedule.simulate_2d");
    }
    if (
      combinedV20.has("portal.ground_services_manager") ||
      combinedV20.has("portal.ground_services_manage") ||
      roleNorm === "dispatcher"
    ) {
      additions.push("portal.ground_services_history");
    }
    if (roleNorm === "dispatcher") {
      additions.push("notifications.all");
    }
  }

  if (!perms.includes(OPS_V21_SCHEMA_MARKER)) {
    const combinedV21 = new Set([...perms, ...additions]);
    const hasPortal = Array.from(combinedV21).some(
      (k) => k.startsWith("portal.") && !k.startsWith("portal._")
    );
    if (hasPortal) {
      additions.push("portal.voice_ai", "portal.voice_ai_weather");
      if (
        combinedV21.has("portal.schedule") ||
        combinedV21.has("portal.my_roster") ||
        ["crewmember", "crew_member", "captain", "dispatcher"].includes(roleNorm)
      ) {
        additions.push("portal.voice_ai_crew");
      }
      if (
        combinedV21.has("portal.ftl") ||
        ["crewmember", "crew_member", "captain", "dispatcher"].includes(roleNorm)
      ) {
        additions.push("portal.voice_ai_ftl");
      }
      if (
        combinedV21.has("portal.ground_services") ||
        combinedV21.has("portal.ground_services_manage") ||
        combinedV21.has("portal.ground_services_manager") ||
        roleNorm === "dispatcher"
      ) {
        additions.push("portal.voice_ai_handling");
      }
      if (
        combinedV21.has("portal.flight_forms") ||
        combinedV21.has("portal.flight_forms_download") ||
        ["captain", "dispatcher"].includes(roleNorm)
      ) {
        additions.push("portal.voice_ai_forms");
      }
      if (roleNorm === "dispatcher") {
        additions.push("portal.voice_ai_dispatch");
      }
    }
  }

  return Array.from(new Set([...perms, ...additions]));
};

const _ADMIN_ALIASES = [
  "superadmin",
  "super_admin",
  "super-admin",
  "admin",
  "administrator",
  "owner",
  "root",
];

const _BASIC_PERMS = [
  "dashboard.view",
  "dashboard.customize",
  "dashboard.quality_view",
  "quality.view",
  "quality.dashboard_view",
  "quality.audits_view",
  "sales.view",
  "sales.dashboard_view",
  "schedule.view",
  "schedule.trip_history",
  "fleet.view",
  "crew.view",
  "ftl.view",
  "reports.view",
  "roster.view",
  "leave.view",
  "training.view",
  "training.dashboard_view",
  "training.scope_flight_crew",
  "training.scope_cabin_crew",
  "training.scope_custom",
  "standby.view",
  "manuals.view",
  "charts.view",
  "tracking.view",
  "settings.view",
  "alerts.view",
  "notifications.schedule",
  "notifications.crew_roster",
  "notifications.ftl",
  "notifications.training",
  "notifications.documents",
  "users.view",
  "crew.portal",
  "schedule.phone_directory",
  "crew.directory",
  "settings.general_view",
  "settings.appearance_view",
  "settings.sounds_view",
  "settings.sounds_global",
  "schedule.simulate_2d",
  "ai.view",
  "ai.system_help",
  // ⭐ v6.0
  "camo.view",
  "camo.dashboard_view",
  "mel.view",
  "permits.view",
  "forms.view",
  "catering.view",
  "portal.schedule",
  "portal.my_roster",
  "portal.completed_flights",
  "portal.catering",
  "portal.certificates",
  "portal.ftl",
  "portal.manuals",
  "portal.hours",
  "portal.aircraft_status",
  "portal.loadsheet",
  "portal.performance",
  "portal.crew",
  "portal.crew_download",
  "portal.fleet",
  "portal.fleet_download",
  "portal.notifications",
  "portal.dark_mode",
  "portal.contacts",
  "portal.airport_directory",
  "portal.qr_login",
  "portal.settings",
  "portal.biometric_login",
  "security.biometric_manage",
  "schedule.whatsapp_schedule",
  "portal.whatsapp_schedule",
];

const _findRole = (user) => {
  if (!user) return null;
  const roleLower = _normalizeRole(user.role);
  const roleId = user.roleId;
  return _globalRoles.find(
    (r) =>
      _normalizeRole(r.name) === roleLower ||
      _normalizeRole(r.nameAr) === roleLower ||
      (roleId != null && String(r.id) === String(roleId))
  );
};

const _findTemplate = (user) => {
  if (!user) return null;
  const roleLower = _normalizeRole(user.role);
  const key = Object.keys(ROLE_TEMPLATES).find(
    (k) => _normalizeRole(k) === roleLower
  );
  return key ? ROLE_TEMPLATES[key] : null;
};

/* ═══════════════════════════════════════════════════════════
 * can()
 * ═══════════════════════════════════════════════════════════ */
export const can = (user, perm) => {
  if (!user || !perm) return false;

  const accessMode = getUserAccessMode(user);
  if (perm === "crew.portal") {
    if (accessMode === USER_ACCESS_MODES.STANDARD_ONLY) return false;
    if (
      accessMode === USER_ACCESS_MODES.PORTAL_ONLY ||
      accessMode === USER_ACCESS_MODES.MOBILE_PORTAL ||
      accessMode === USER_ACCESS_MODES.BOTH
    ) {
      return true;
    }
  }

  const roleLower = _normalizeRole(user.role);

  /* 1) صلاحيات مخصصة صريحة على المستخدم (مع تجاهل علامات نمط الواجهة) */
  const rawUserPerms = stripAccessMarkers(_parsePerms(user.perms));
  if (rawUserPerms.length > 0) {
    if (rawUserPerms.includes("*")) return true;
    const effectiveUserPerms = upgradeLegacyPortalPerms(
      rawUserPerms,
      user.role
    );
    return effectiveUserPerms.includes(perm);
  }

  /* 2) الأدوار الإدارية العليا */
  if (_ADMIN_ALIASES.includes(roleLower)) return true;

  /* 3) البحث في _globalRoles — مع ترقية تلقائية للأيقونات الجديدة إن لم يُحفظ الدور بنسخة portal._v2 بعد */
  const role = _findRole(user);
  if (role) {
    const parsedRolePerms = _parsePerms(role.perms);
    if (parsedRolePerms.length > 0) {
      if (parsedRolePerms.includes("*")) return true;
      const effectiveRolePerms = upgradeLegacyPortalPerms(
        parsedRolePerms,
        role.name || user.role
      );
      return effectiveRolePerms.includes(perm);
    }
  }

  /* 4) fallback إلى ROLE_TEMPLATES إذا لم تكن هناك صلاحيات مخصصة في قاعدة البيانات */
  const tpl = _findTemplate(user);
  if (tpl && Array.isArray(tpl.perms) && tpl.perms.length > 0) {
    if (tpl.perms.includes("*")) return true;
    return tpl.perms.includes(perm);
  }

  /* 5) crewMember fallback */
  if (roleLower === "crewmember" || roleLower === "crew_member") {
    return ROLE_TEMPLATES.crewMember.perms.includes(perm);
  }

  /* 6) fallback أخير للأدوار غير المعروفة */
  if (_BASIC_PERMS.includes(perm)) return true;

  return false;
};

/* ═══════════════════════════════════════════════════════════
 * getUserPermissions / countPermissions
 * ═══════════════════════════════════════════════════════════ */
export const getUserPermissions = (user) => {
  if (!user) return [];
  const roleLower = _normalizeRole(user.role);
  if (_ADMIN_ALIASES.includes(roleLower)) return ["*"];
  const userPerms = stripAccessMarkers(_parsePerms(user.perms));
  if (userPerms.length > 0) {
    return stripInternalPermMarkers(
      upgradeLegacyPortalPerms(userPerms, user.role)
    );
  }
  const role = _findRole(user);
  let rolePerms = role?.perms;
  if (!rolePerms || _parsePerms(rolePerms).length === 0) {
    const tpl = _findTemplate(user);
    rolePerms = tpl?.perms || [];
  } else {
    rolePerms = upgradeLegacyPortalPerms(rolePerms, role?.name || user.role);
  }
  return stripInternalPermMarkers(rolePerms);
};

export const countPermissions = (user) => {
  if (!user) return 0;
  const roleLower = _normalizeRole(user.role);
  if (_ADMIN_ALIASES.includes(roleLower)) return TOTAL_PERMS_COUNT;
  const userPerms = stripAccessMarkers(_parsePerms(user.perms));
  if (userPerms.length > 0) {
    if (userPerms.includes("*")) return TOTAL_PERMS_COUNT;
    return stripInternalPermMarkers(
      upgradeLegacyPortalPerms(userPerms, user.role)
    ).length;
  }
  const role = _findRole(user);
  let rolePerms = role?.perms;
  if (!rolePerms || _parsePerms(rolePerms).length === 0) {
    const tpl = _findTemplate(user);
    rolePerms = tpl?.perms || [];
  } else {
    rolePerms = upgradeLegacyPortalPerms(rolePerms, role?.name || user.role);
  }
  rolePerms = _parsePerms(rolePerms);
  if (rolePerms.includes("*")) return TOTAL_PERMS_COUNT;
  return stripInternalPermMarkers(rolePerms).length;
};

export const getRolePermissions = (roleName) => {
  if (!roleName) return [];
  const roleLower = _normalizeRole(roleName);
  if (_ADMIN_ALIASES.includes(roleLower)) return ["*"];
  const role = _globalRoles.find(
    (r) =>
      _normalizeRole(r.name) === roleLower ||
      _normalizeRole(r.nameAr) === roleLower
  );
  if (role && role.perms) {
    const parsed = _parsePerms(role.perms);
    if (parsed.length > 0) {
      if (parsed.includes("*")) return ["*"];
      return stripInternalPermMarkers(
        upgradeLegacyPortalPerms(parsed, role.name)
      );
    }
  }
  const tplKey = Object.keys(ROLE_TEMPLATES).find(
    (k) => _normalizeRole(k) === roleLower
  );
  const tpl = tplKey ? ROLE_TEMPLATES[tplKey] : null;
  if (tpl && Array.isArray(tpl.perms)) return tpl.perms;
  return [];
};

/* ═══════════════════════════════════════════════════════════
 * Role Color / Icon / Label
 * ═══════════════════════════════════════════════════════════ */
const ROLE_COLOR_MAP = {
  superAdmin:
    "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-200 dark:border-rose-700",
  dispatcher:
    "bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950 dark:text-sky-200 dark:border-sky-700",
  captain:
    "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-700",
  camo: "bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950 dark:text-purple-200 dark:border-purple-700",
  crewMember:
    "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-700",
};

const ROLE_ICON_MAP = {
  superAdmin: "👑",
  dispatcher: "📋",
  captain: "✈️",
  camo: "🔧",
  crewMember: "👤",
};

const FALLBACK_COLORS = [
  "bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950 dark:text-indigo-200 dark:border-indigo-700",
  "bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-950 dark:text-teal-200 dark:border-teal-700",
  "bg-pink-100 text-pink-800 border-pink-300 dark:bg-pink-950 dark:text-pink-200 dark:border-pink-700",
  "bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950 dark:text-orange-200 dark:border-orange-700",
  "bg-lime-100 text-lime-800 border-lime-300 dark:bg-lime-950 dark:text-lime-200 dark:border-lime-700",
];

const _hashColor = (str) => {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return FALLBACK_COLORS[Math.abs(h) % FALLBACK_COLORS.length];
};

export const getRoleColor = (roleName) => {
  if (!roleName) return FALLBACK_COLORS[0];
  if (ROLE_COLOR_MAP[roleName]) return ROLE_COLOR_MAP[roleName];
  const roleLower = _normalizeRole(roleName);
  const mapKey = Object.keys(ROLE_COLOR_MAP).find(
    (k) => _normalizeRole(k) === roleLower
  );
  if (mapKey) return ROLE_COLOR_MAP[mapKey];
  const role = _globalRoles.find(
    (r) =>
      _normalizeRole(r.name) === roleLower ||
      _normalizeRole(r.nameAr) === roleLower
  );
  if (role?.color) {
    const c = role.color;
    if (typeof c === "string" && c.startsWith("#"))
      return `border-slate-300 dark:border-slate-600`;
    if (typeof c === "string" && /^[a-z]+$/.test(c))
      return `bg-${c}-100 text-${c}-800 border-${c}-300 dark:bg-${c}-950 dark:text-${c}-200 dark:border-${c}-700`;
  }
  return _hashColor(roleName);
};

export const getRoleIcon = (roleName) => {
  if (!roleName) return "👤";
  if (ROLE_ICON_MAP[roleName]) return ROLE_ICON_MAP[roleName];
  const roleLower = _normalizeRole(roleName);
  const mapKey = Object.keys(ROLE_ICON_MAP).find(
    (k) => _normalizeRole(k) === roleLower
  );
  if (mapKey) return ROLE_ICON_MAP[mapKey];
  const role = _globalRoles.find(
    (r) =>
      _normalizeRole(r.name) === roleLower ||
      _normalizeRole(r.nameAr) === roleLower
  );
  if (role?.icon) return role.icon;
  return "👤";
};

export const getRoleLabel = (roleName, lang = "en") => {
  if (!roleName) return "—";
  const tpl = ROLE_TEMPLATES[roleName];
  if (tpl) return lang === "ar" ? tpl.label_ar : tpl.label_en;
  const roleLower = _normalizeRole(roleName);
  const tplKey = Object.keys(ROLE_TEMPLATES).find(
    (k) => _normalizeRole(k) === roleLower
  );
  if (tplKey) {
    const t = ROLE_TEMPLATES[tplKey];
    return lang === "ar" ? t.label_ar : t.label_en;
  }
  const role = _globalRoles.find(
    (r) =>
      _normalizeRole(r.name) === roleLower ||
      _normalizeRole(r.nameAr) === roleLower
  );
  if (role) return lang === "ar" ? role.nameAr || role.name : role.name;
  return roleName;
};

export const getRoleTemplate = (roleName) => {
  if (!roleName) return null;
  if (ROLE_TEMPLATES[roleName]) return ROLE_TEMPLATES[roleName];
  const roleLower = _normalizeRole(roleName);
  const key = Object.keys(ROLE_TEMPLATES).find(
    (k) => _normalizeRole(k) === roleLower
  );
  return key ? ROLE_TEMPLATES[key] : null;
};

export const hasPermission = can;

export const getPermissionLabel = (permKey, lang = "en") => {
  for (const group of Object.values(ALL_PERMISSIONS)) {
    const perm = group.perms.find((p) => p.key === permKey);
    if (perm) return lang === "ar" ? perm.ar : perm.en;
  }
  return permKey;
};

export const groupPermissions = () => {
  return Object.entries(ALL_PERMISSIONS).map(([key, group]) => ({
    key,
    label_en: group.label_en,
    label_ar: group.label_ar,
    icon: group.icon,
    perms: group.perms,
  }));
};

/* ═══════════════════════════════════════════════════════════
 * ORGANIZED PERMISSION DOMAINS (التصنيف الموحد للصلاحيات)
 * ═══════════════════════════════════════════════════════════ */
export const PERMISSION_DOMAINS = [
  {
    id: "command_exec",
    label_ar: "القيادة واللوحات والمبيعات",
    label_en: "Executive, Dashboards & Sales",
    desc_ar: "لوحات التحكم، الإدارة العليا والمدير العام، الجودة، المبيعات والرحلات العارضة",
    desc_en: "Dashboards, Top Management / GM, Quality Management, Sales & Charter",
    color: "indigo",
    groups: ["dashboard", "top_management", "sales", "quality", "named_dashboards"],
  },
  {
    id: "flight_ops",
    label_ar: "العمليات والجدول والتصاريح",
    label_en: "Flight Ops, Schedule & Dispatch",
    desc_ar: "جدول الرحلات، ساعات الطيران FTL، التتبع، التصاريح، النماذج، التموين، والأدلة",
    desc_en: "Flight Schedule, FTL, Tracking, Permits, Operational Forms, Catering & Manuals",
    color: "sky",
    groups: ["schedule", "ftl", "tracking", "permits", "forms", "catering", "manuals"],
  },
  {
    id: "fleet_camo",
    label_ar: "الأسطول والصلاحية والوثائق",
    label_en: "Fleet, CAMO & Documents",
    desc_ar: "سجل الطائرات والوثائق، إدارة الصلاحية CAMO/MEL، ومركز المستندات والامتثال",
    desc_en: "Fleet registry & docs, CAMO/MEL airworthiness, and Central Documents Hub",
    color: "purple",
    groups: ["fleet", "camo", "documents"],
  },
  {
    id: "crew_roster",
    label_ar: "الأطقم والروستر وبوابة الطاقم",
    label_en: "Crew, Roster, Training & Portal",
    desc_ar: "إدارة الطاقم، أيقونات وصلاحيات بوابة الطاقم، الروستر الموحد، الاحتياطي، الإجازات والتدريب",
    desc_en: "Crew profiles, Crew Portal icons, Unified Roster Groups, Standby, Leave & Training",
    color: "emerald",
    groups: ["crew", "portal", "roster", "roster_groups", "standby", "leave", "training"],
  },
  {
    id: "reports_comms",
    label_ar: "التقارير والتنبيهات والإشعارات والاتصالات",
    label_en: "Reports, Alerts, Notifications & Comms",
    desc_ar: "التقارير المطبوعة والمصدّرة، الرسوم البيانية، التنبيهات، إشعارات كل قسم، واتساب والبريد الإلكتروني",
    desc_en: "Printed/exported reports, Charts, Alerts, Per-Department Notifications, WhatsApp & Email",
    color: "amber",
    groups: ["reports", "charts", "alerts", "notifications", "whatsapp", "email"],
  },
  {
    id: "admin_security",
    label_ar: "المستخدمون والأمان والإعدادات",
    label_en: "Users, Security & Settings",
    desc_ar: "حسابات المستخدمين والأدوار، سجل الدخول والتدقيق، وإعدادات المنظومة والمظهر",
    desc_en: "Users, Roles, Login & Audit History, System Settings, and AI Assistant permissions",
    color: "rose",
    groups: ["users", "security", "settings", "ai"],
  },
];

export const getPermissionDomainForGroup = (groupKey) => {
  return (
    PERMISSION_DOMAINS.find((d) => d.groups.includes(groupKey)) ||
    PERMISSION_DOMAINS[PERMISSION_DOMAINS.length - 1]
  );
};

export function isReadPermissionKey(permKey) {
  const k = String(permKey || "");
  return (
    k.endsWith(".view") ||
    k.endsWith("_view") ||
    k.endsWith(".docs") ||
    k.endsWith("_download") ||
    k.endsWith(".download") ||
    k.endsWith(".card") ||
    k.endsWith(".audit") ||
    k.endsWith(".history") ||
    k.endsWith(".login_history") ||
    k.endsWith(".audit_log") ||
    (k.startsWith("portal.") &&
      !k.endsWith("_edit") &&
      !k.endsWith("_manage") &&
      k !== "portal.journey_log" &&
      k !== "portal.whatsapp_schedule" &&
      k !== "portal.biometric_login" &&
      k !== "portal.print_with_stamp") ||
    k === "ai.system_help" ||
    k === "crew.portal" ||
    k === "crew.directory" ||
    k === "schedule.phone_directory" ||
    k === "schedule.trip_history" ||
    k === "documents.view_all_depts" ||
    k === "roster.view_all_groups" ||
    k === "reports.view_all" ||
    k === "sales.empty_legs" ||
    k === "portal.top_management" ||
    k === "settings.view_stamp" ||
    k.startsWith("notifications.")
  );
}

export function resolveNotificationDepartment(itemOrMeta) {
  if (!itemOrMeta) return "schedule";
  const explicit = String(itemOrMeta.department || itemOrMeta.dept || "").trim().toLowerCase();
  if (NOTIFICATION_DEPARTMENTS.some((d) => d.id === explicit)) return explicit;

  const cat = String(itemOrMeta.category || "").trim().toLowerCase();
  const type = String(itemOrMeta.type || "").trim().toUpperCase();
  const action = String(itemOrMeta.action || itemOrMeta.meta?.action || "").trim().toLowerCase();
  const source = String(itemOrMeta.source || "").trim().toLowerCase();
  const text = `${itemOrMeta.title || ""} ${itemOrMeta.body || ""} ${itemOrMeta.message || ""} ${itemOrMeta.messageEn || ""} ${itemOrMeta.messageAr || ""}`.toLowerCase();

  if (cat === "ground_services" || text.includes("ground service") || text.includes("ground handling") || text.includes("خدمات الطيران") || text.includes("مناولة")) {
    return "ground_services";
  }
  if (action === "duty" || cat === "ftl" || /\bftl\b|\bfdp\b|حدود الطيران|ساعات الخدمة/.test(text)) {
    return "ftl";
  }
  if (cat === "catering" || text.includes("catering") || text.includes("dry store") || text.includes("تموين")) {
    return "catering";
  }
  if (source === "aircraft" || cat === "camo" || cat === "fleet" || /\bcamo\b|\bmel\b|airworthiness|صلاحية الطائرة|طائرة/.test(text)) {
    return "camo_fleet";
  }
  if (cat === "training" || text.includes("training") || text.includes("تدريب")) {
    return "training";
  }
  if (cat === "sales" || text.includes("charter") || text.includes("quote") || text.includes("مبيعات")) {
    return "sales";
  }
  if (cat === "top_management" || text.includes("directive") || text.includes("approval") || text.includes("الإدارة العليا") || text.includes("المدير العام")) {
    return "top_management";
  }
  if (cat === "documents" || text.includes("document") || text.includes("permit") || text.includes("وثيقة") || text.includes("تصريح") || text.includes("مستند")) {
    return "documents";
  }
  if (cat === "crew" || text.includes("roster") || text.includes("standby") || text.includes("leave") || text.includes("qualified aircraft") || text.includes("الروستر") || text.includes("الاحتياط") || text.includes("طاقم")) {
    return "crew_roster";
  }
  if (type === "FLIGHT_ASSIGNED" || type === "FLIGHT_UPDATED" || cat === "flight" || itemOrMeta.flightNo) {
    return "schedule";
  }
  return "schedule";
}

export function canReceiveDepartmentNotification(user, departmentOrItem) {
  if (!user) return true;
  const roleLower = _normalizeRole(user.role);
  if (_ADMIN_ALIASES.includes(roleLower)) return true;
  if (can(user, "notifications.all")) return true;

  const dept = typeof departmentOrItem === "string"
    ? resolveNotificationDepartment({ department: departmentOrItem })
    : resolveNotificationDepartment(departmentOrItem);

  if (dept === "ground_services") {
    return Boolean(
      can(user, "notifications.ground_services") ||
      can(user, "portal.ground_services_notify")
    );
  }
  const found = NOTIFICATION_DEPARTMENTS.find((d) => d.id === dept);
  if (!found) return true;
  return Boolean(can(user, found.perm));
}


