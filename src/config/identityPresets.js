/* ═══════════════════════════════════════════════════════════
 * ✈️ AEROOPS SYSTEM IDENTITY PRESETS — نماذج هويات متكاملة للنظام
 * Presets covering:
 * - Company Name (AR/EN)
 * - Operator Code (ICAO/IATA) & Radio Callsign
 * - Country & Hub Base Airport
 * - Unified Brand Theme (Colors & CSS Variables)
 * - Schedule Board Design Layout
 * - AOC Scope, Badge & Recommended Fleet
 * - Built-in Vector Logo SVG
 * ═══════════════════════════════════════════════════════════ */

export const SYSTEM_IDENTITY_PRESETS = [
  {
    id: "royal_executive",
    nameAr: "الجهاز التنفيذي للطيران الخاص VIP",
    nameEn: "Executive Aviation Charter Services (EACS)",
    companyNameAr: "الجهاز التنفيذي للطيران الخاص",
    companyName: "Executive Air Charter Services",
    operatorCode: "EACS",
    callsign: "EXECUTIVE",
    country: "ليبيا — طرابلس (HLLT / MJI)",
    baseAirport: "MJI / HLLT",
    themeId: "navyGold",
    scheduleDesign: "matrix_executive",
    tagAr: "طيران رجال الأعمال والـ VIP الفاخر",
    tagEn: "VIP & Business Jet Charter",
    badge: "VIP Royal Gold",
    badgeColor: "#d4af37",
    category: "vip",
    descriptionAr:
      "هوية ملكية فاخرة تجمع بين الكحلي الداكن والذهب الخالص. مخصصة لشركات الطيران الخاص ورحلات كبار الشخصيات VIP ورجال الأعمال، مع تركيز فائق على السرية والرفاهية ودقة المواعيد.",
    descriptionEn:
      "Prestigious navy and burnished gold corporate identity tailored for ultra-high-net-worth VIP charters, corporate jets, and private aviation operators.",
    recommendedFleet: "Gulfstream G650ER, Bombardier Global 6000, Dassault Falcon 7X",
    primaryColor: "#d4af37",
    secondaryColor: "#997328",
    gradient: "linear-gradient(135deg, #d4af37 0%, #f4d47c 50%, #b89028 100%)",
    iconName: "Crown",
    logoSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <defs>
        <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f4d47c"/>
          <stop offset="50%" stop-color="#d4af37"/>
          <stop offset="100%" stop-color="#997328"/>
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill="#0a1322" stroke="url(#goldGrad)" stroke-width="3"/>
      <path d="M25 65 L50 20 L75 65 L50 54 Z" fill="url(#goldGrad)"/>
      <circle cx="50" cy="22" r="3.5" fill="#fef08a"/>
      <path d="M35 57 L50 48 L65 57" stroke="#0a1322" stroke-width="2" fill="none"/>
    </svg>`,
  },
  {
    id: "flagship_commercial",
    nameAr: "الناقل الوطني والخطوط الرمزية الكبرى",
    nameEn: "National Flagship Airlines",
    companyNameAr: "الخطوط الوطنية للجمهورية",
    companyName: "National Flagship Airlines",
    operatorCode: "LNA",
    callsign: "FLAGSHIP",
    country: "ليبيا — مطار طرابلس الدولي (TIP / HLLT)",
    baseAirport: "TIP / HLLT",
    themeId: "crimsonFlagship",
    scheduleDesign: "fids_board",
    tagAr: "الناقل الوطني والخطوط الرمزية المنتظمة",
    tagEn: "National Flag Carrier & Scheduled Airline",
    badge: "Flagship Crimson",
    badgeColor: "#dc2626",
    category: "commercial",
    descriptionAr:
      "هوية وطنية قوية باللون الأحمر القرمزي النخبوي مع تصميم شاشات المطار الدولية (FIDS). تناسب شركات الطيران الوطنية والخطوط المنتظمة ذات الأساطيل المتعددة وشبكات الوجهات الكبرى.",
    descriptionEn:
      "Bold crimson and crisp white branding reflecting sovereignty, prestige, and high-frequency scheduled international flight operations.",
    recommendedFleet: "Airbus A330-900, Airbus A320neo, Boeing 737 MAX 9",
    primaryColor: "#dc2626",
    secondaryColor: "#be123c",
    gradient: "linear-gradient(135deg, #dc2626 0%, #be123c 100%)",
    iconName: "Plane",
    logoSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <defs>
        <linearGradient id="crimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ef4444"/>
          <stop offset="100%" stop-color="#b91c1c"/>
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill="#1f0707" stroke="url(#crimGrad)" stroke-width="3"/>
      <path d="M50 18 L64 45 L86 52 L66 60 L68 82 L50 70 L32 82 L34 60 L14 52 L36 45 Z" fill="url(#crimGrad)"/>
    </svg>`,
  },
  {
    id: "aero_commercial",
    nameAr: "أجنحة الطيران التجاري الموحد (Aero Sky)",
    nameEn: "AeroSky Commercial Airways",
    companyNameAr: "أجنحة الطيران التجاري الموحد",
    companyName: "AeroSky Commercial Airways",
    operatorCode: "ASK",
    callsign: "AEROSKY",
    country: "الإمارات — دبي (OMDB / DXB)",
    baseAirport: "DXB / OMDB",
    themeId: "aeroBlue",
    scheduleDesign: "fids_board",
    tagAr: "الخطوط التجارية الإقليمية والدولية",
    tagEn: "Modern Regional & International Aviation",
    badge: "Aero Sky Blue",
    badgeColor: "#0284c7",
    category: "commercial",
    descriptionAr:
      "هوية عصرية نقية بدرجات الأزرق السماوي وطبقات الغيوم. مستوحاة من أحدث شركات الطيران الاقتصادية والفاخرة، وتمنح المستخدم تجربة تشغيلية مريحة للعين وفائقة التنظيم.",
    descriptionEn:
      "Clean aviation sky-blue aesthetic built for modern regional and international commercial passenger airlines with high passenger turnarounds.",
    recommendedFleet: "Airbus A321neo, Boeing 787-9 Dreamliner, Embraer E195-E2",
    primaryColor: "#0284c7",
    secondaryColor: "#06b6d4",
    gradient: "linear-gradient(135deg, #0284c7 0%, #06b6d4 100%)",
    iconName: "Compass",
    logoSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <defs>
        <linearGradient id="skyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#38bdf8"/>
          <stop offset="100%" stop-color="#0284c7"/>
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill="#081a2e" stroke="url(#skyGrad)" stroke-width="3"/>
      <path d="M20 55 Q50 25 80 35 Q50 45 30 75 Q40 60 20 55 Z" fill="url(#skyGrad)"/>
      <circle cx="75" cy="35" r="4" fill="#bae6fd"/>
    </svg>`,
  },
  {
    id: "gulf_desert",
    nameAr: "طيران الخليج والصحراء الذهبي (Gulf Amber)",
    nameEn: "Gulf Desert Amber Aviation",
    companyNameAr: "طيران الخليج والصحراء الذهبي",
    companyName: "Gulf Desert Amber Aviation",
    operatorCode: "GDA",
    callsign: "DESERT BREEZE",
    country: "المملكة العربية السعودية — الرياض (OERK / RUH)",
    baseAirport: "RUH / OERK",
    themeId: "desertAmber",
    scheduleDesign: "matrix_executive",
    tagAr: "الطيران الخاص الخليجي ورحلات الشرق",
    tagEn: "Gulf Private Jet & Middle-East Charter",
    badge: "Gulf Warm Amber",
    badgeColor: "#d97706",
    category: "vip",
    descriptionAr:
      "هوية شرقية دافئة مستوحاة من رمال الصحراء الذهبية وعنبر الخليج. تمتاز بجمال التباين وهيبة الحضور، ومثالية لمشغلي الرحلات الخاصة والمشاريع الكبرى في الشرق الأوسط.",
    descriptionEn:
      "Rich desert sand and amber hues celebrating Arabian aviation heritage, tailor-made for Middle Eastern executive operators and royal delegations.",
    recommendedFleet: "Airbus ACJ319, Embraer Lineage 1000E, Gulfstream G550",
    primaryColor: "#d97706",
    secondaryColor: "#ea580c",
    gradient: "linear-gradient(135deg, #d97706 0%, #ea580c 100%)",
    iconName: "Sun",
    logoSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <defs>
        <linearGradient id="amberGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fbbf24"/>
          <stop offset="100%" stop-color="#d97706"/>
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill="#1a1205" stroke="url(#amberGrad)" stroke-width="3"/>
      <path d="M50 22 C65 35 75 50 75 65 C60 62 50 52 50 40 C50 52 40 62 25 65 C25 50 35 35 50 22 Z" fill="url(#amberGrad)"/>
    </svg>`,
  },
  {
    id: "tactical_cargo",
    nameAr: "النسر للشحن الجوي والعمليات التكتيكية",
    nameEn: "Tactical Aero Cargo & Heavy Logistics",
    companyNameAr: "أجنحة الشحن الجوي واللوجستيات التكتيكية",
    companyName: "Tactical Aero Cargo & Logistics",
    operatorCode: "TAC",
    callsign: "TACTICAL BIRD",
    country: "الأردن — عمان (OJAI / AMM) / إقليمي ودولي",
    baseAirport: "AMM / OJAI",
    themeId: "slateStealth",
    scheduleDesign: "radar_ops",
    tagAr: "الشحن الثقيل والإمداد التكتيكي واللوجستيات",
    tagEn: "Heavy Cargo, Freight & Logistics Operations",
    badge: "Stealth Slate",
    badgeColor: "#475569",
    category: "cargo",
    descriptionAr:
      "هوية تكتيكية جادة بدرجات الرمادي والصلب المقاوم. مصممة لشركات الشحن الجوي الثقيل، نقل المعدات الكبرى، وعمليات سلاسل الإمداد المتواصلة مع لوحة رادار متقدمة.",
    descriptionEn:
      "Hardened industrial slate aesthetic engineered for heavy cargo haulers, freight charter forwarders, and logistics coordination centers.",
    recommendedFleet: "Boeing 747-400F, Boeing 777F, Ilyushin IL-76TD-90VD",
    primaryColor: "#475569",
    secondaryColor: "#334155",
    gradient: "linear-gradient(135deg, #334155 0%, #64748b 100%)",
    iconName: "Package",
    logoSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <defs>
        <linearGradient id="slateGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#94a3b8"/>
          <stop offset="100%" stop-color="#475569"/>
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill="#0b1120" stroke="url(#slateGrad)" stroke-width="3"/>
      <polygon points="50,15 85,38 85,75 50,92 15,75 15,38" fill="none" stroke="url(#slateGrad)" stroke-width="2.5"/>
      <path d="M50 15 L50 92 M15 38 L85 75 M85 38 L15 75" stroke="url(#slateGrad)" stroke-width="1.5" opacity="0.4"/>
    </svg>`,
  },
  {
    id: "imperial_diplomatic",
    nameAr: "الأسطول الرئاسي والدبلوماسي الموحد",
    nameEn: "Imperial Diplomatic Air Wing",
    companyNameAr: "الأسطول الرئاسي والدبلوماسي الموحد",
    companyName: "Imperial Diplomatic Air Wing",
    operatorCode: "DIP",
    callsign: "DIPLOMAT 01",
    country: "تونس — قرطاج (DTTA / TUN)",
    baseAirport: "TUN / DTTA",
    themeId: "purpleRoyal",
    scheduleDesign: "avionics_cockpit",
    tagAr: "الطيران الحكومي والدبلوماسي والسيادي",
    tagEn: "Diplomatic, Governmental & Head-of-State Wing",
    badge: "Diplomatic Violet",
    badgeColor: "#9333ea",
    category: "diplomatic",
    descriptionAr:
      "هوية سيادية فائقة الهيبة باللون البنفسجي الإمبراطوري مع قمرة قيادة أفيونكس متطورة. صُممت خصيصاً للرحلات الدبلوماسية، الوفود الرسمية، وأساطيل الدولة.",
    descriptionEn:
      "Regal violet and amethyst palette serving governmental aviation divisions, diplomatic flight departments, and heads of state.",
    recommendedFleet: "Boeing 747-8 BBJ, Airbus ACJ350, Dassault Falcon 8X",
    primaryColor: "#9333ea",
    secondaryColor: "#c026d3",
    gradient: "linear-gradient(135deg, #9333ea 0%, #c026d3 100%)",
    iconName: "Shield",
    logoSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <defs>
        <linearGradient id="purpGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#c026d3"/>
          <stop offset="100%" stop-color="#7e22ce"/>
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill="#180828" stroke="url(#purpGrad)" stroke-width="3"/>
      <path d="M50 16 L78 28 C78 58 50 82 50 82 C50 82 22 58 22 28 Z" fill="url(#purpGrad)"/>
      <polygon points="50,30 55,42 67,42 58,50 61,62 50,54 39,62 42,50 33,42 45,42" fill="#faf5ff"/>
    </svg>`,
  },
  {
    id: "medevac_lifeline",
    nameAr: "خدمة الإسعاف والإخلاء الجوي السريع (Medevac)",
    nameEn: "Lifeline Medevac & Air Rescue Service",
    companyNameAr: "خدمة الإسعاف والإخلاء الجوي السريع",
    companyName: "Lifeline Medevac & Air Rescue",
    operatorCode: "MED",
    callsign: "LIFELINE",
    country: "مصر — القاهرة (HECA / CAI)",
    baseAirport: "CAI / HECA",
    themeId: "crimsonFlagship",
    scheduleDesign: "avionics_cockpit",
    tagAr: "الإسعاف الطبي الطائر والإنقاذ الجوي 24/7",
    tagEn: "Aeromedical Evacuation & Critical Care Aviation",
    badge: "Life Rescue",
    badgeColor: "#ef4444",
    category: "medevac",
    descriptionAr:
      "هوية إنقاذ جوي طبي عاجل. مخصصة لشركات الإسعاف الجوي ونقل الحالات الحرجة بين المستشفيات مع تنسيق فوري مع سلطات الطيران المدني وتصاريح الهبوط الطارئ.",
    descriptionEn:
      "High-visibility medical aviation branding engineered for critical aeromedical evacuation, organ transport, and intensive-care airborne response.",
    recommendedFleet: "Bombardier Challenger 604 Medevac, Beechcraft King Air 350C, AW139",
    primaryColor: "#dc2626",
    secondaryColor: "#0284c7",
    gradient: "linear-gradient(135deg, #dc2626 0%, #0284c7 100%)",
    iconName: "Activity",
    logoSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <circle cx="50" cy="50" r="46" fill="#1f0707" stroke="#ef4444" stroke-width="3"/>
      <rect x="42" y="24" width="16" height="52" rx="4" fill="#ef4444"/>
      <rect x="24" y="42" width="52" height="16" rx="4" fill="#ef4444"/>
      <path d="M18 50 L36 50 L42 36 L50 64 L58 40 L64 50 L82 50" stroke="#ffffff" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: "offshore_energy",
    nameAr: "طيران النفط والطاقة والاستكشاف (Offshore Wings)",
    nameEn: "Energy & Offshore Aviation Services",
    companyNameAr: "طيران النفط والطاقة والاستكشاف",
    companyName: "Energy & Offshore Aviation Services",
    operatorCode: "PET",
    callsign: "ENERGY WING",
    country: "ليبيا — الحقول النفطية وموانئ السدرة والبريقة",
    baseAirport: "LM64 / SEB",
    themeId: "emeraldHorizon",
    scheduleDesign: "radar_ops",
    tagAr: "نقل الحقول النفطية والمنصات البحرية",
    tagEn: "Offshore Petroleum, Energy & Pipeline Patrol",
    badge: "Eco Energy",
    badgeColor: "#059669",
    category: "energy",
    descriptionAr:
      "هوية بيئية استراتيجية باللون الأخضر الزمردي. مكرسة لخدمات شركات النفط والغاز، نقل مهندسي الحقول الصحراوية، والرحلات الترددية للمنصات والموانئ النفطية.",
    descriptionEn:
      "Vibrant emerald green identity designed for oil & gas air transport logistics, desert pipeline reconnaissance, and offshore helicopter shuttles.",
    recommendedFleet: "DHC-6 Twin Otter, ATR 72-600, Sikorsky S-92, Bell 412EP",
    primaryColor: "#059669",
    secondaryColor: "#10b981",
    gradient: "linear-gradient(135deg, #059669 0%, #10b981 100%)",
    iconName: "Globe",
    logoSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <defs>
        <linearGradient id="emGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#34d399"/>
          <stop offset="100%" stop-color="#059669"/>
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill="#062319" stroke="url(#emGrad)" stroke-width="3"/>
      <path d="M50 18 L76 34 L76 66 L50 82 L24 66 L24 34 Z" fill="none" stroke="url(#emGrad)" stroke-width="3"/>
      <circle cx="50" cy="50" r="14" fill="url(#emGrad)"/>
    </svg>`,
  },
  {
    id: "nordic_polar",
    nameAr: "الخطوط القطبية النوردية العابرة للقارات",
    nameEn: "Nordic Polar Intercontinental Airways",
    companyNameAr: "الخطوط القطبية العابرة للأطلسي",
    companyName: "Nordic Polar Intercontinental Airways",
    operatorCode: "POL",
    callsign: "POLAR SKY",
    country: "المملكة المتحدة / دول الشمال الأوروبي (EGLL / LHR)",
    baseAirport: "LHR / EGLL",
    themeId: "nordicFrosted",
    scheduleDesign: "avionics_cockpit",
    tagAr: "الطيران العابر للقارات والمسارات القطبية",
    tagEn: "Polar & Transatlantic Long-Haul Aviation",
    badge: "Polar Silver",
    badgeColor: "#2563eb",
    category: "commercial",
    descriptionAr:
      "هوية قطبية فضية فائقة النقاء مستوحاة من ثلوج الشمال ومسارات الطيران القطبية. مثالية للرحلات الطويلة العابرة للمحيطات بكفاءة اسكندنافية مبهرة.",
    descriptionEn:
      "Crisp polar silver and deep arctic blue palette embodying long-range navigation excellence and Scandinavian operational precision.",
    recommendedFleet: "Boeing 787-10 Dreamliner, Airbus A350-1000",
    primaryColor: "#2563eb",
    secondaryColor: "#4f46e5",
    gradient: "linear-gradient(135deg, #2563eb 0%, #4f46e5 100%)",
    iconName: "Navigation",
    logoSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <defs>
        <linearGradient id="polGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#60a5fa"/>
          <stop offset="100%" stop-color="#1d4ed8"/>
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill="#0f172a" stroke="url(#polGrad)" stroke-width="3"/>
      <polygon points="50,16 60,40 84,50 60,60 50,84 40,60 16,50 40,40" fill="url(#polGrad)"/>
    </svg>`,
  },
  {
    id: "midnight_cyber",
    nameAr: "أسطول السايبر فائق الحداثة (Cyber Jet OLED)",
    nameEn: "CyberJet Autonomous Air Ops",
    companyNameAr: "أسطول السايبر فائق الحداثة",
    companyName: "CyberJet Autonomous Air Ops",
    operatorCode: "CYB",
    callsign: "CYBERNET",
    country: "عالمي — عمليات ذكية فائقة التطور",
    baseAirport: "GLOBAL",
    themeId: "midnightCyber",
    scheduleDesign: "avionics_cockpit",
    tagAr: "طيران المستقبل والذكاء الاصطناعي",
    tagEn: "Next-Gen AI & High-Tech Autonomous Fleet",
    badge: "Cyber OLED",
    badgeColor: "#06b6d4",
    category: "vip",
    descriptionAr:
      "هوية ليلية داكنة بتقنية OLED مع توهج سيان فسفوري نيون. مُصممة لعصر الذكاء الاصطناعي وطائرات الجيل القادم، وتوفر أعلى درجات التباين والراحة البصرية ليلاً.",
    descriptionEn:
      "True black OLED interface with luminous cyan accents built for advanced glass cockpits, AI automation, and futuristic aviation systems.",
    recommendedFleet: "HondaJet Elite II, Gulfstream G700, eVTOL Next-Gen Fleet",
    primaryColor: "#06b6d4",
    secondaryColor: "#3b82f6",
    gradient: "linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)",
    iconName: "Zap",
    logoSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
      <defs>
        <linearGradient id="cybGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#22d3ee"/>
          <stop offset="100%" stop-color="#0891b2"/>
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill="#020617" stroke="url(#cybGrad)" stroke-width="3"/>
      <path d="M50 20 L78 68 L50 56 L22 68 Z" fill="url(#cybGrad)"/>
      <circle cx="50" cy="40" r="3" fill="#67e8f9"/>
    </svg>`,
  },
];

export const getIdentityPresetById = (id) =>
  SYSTEM_IDENTITY_PRESETS.find((p) => p.id === id) || SYSTEM_IDENTITY_PRESETS[0];
