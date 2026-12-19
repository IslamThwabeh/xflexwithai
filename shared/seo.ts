import { academyFaq } from "./academyFaq";

export const SITE_ORIGIN = "https://xflexacademy.com";
export const SITE_NAME = "XFlex Trading Academy";
export const DEFAULT_SOCIAL_IMAGE = `${SITE_ORIGIN}/xflex-logo-2026-transparent.png`;
// IndexNow keys are public verification tokens, not secrets.
export const INDEXNOW_KEY = "7f39a8d1c6e24b50a914d27863efbc41";
// GA4 measurement IDs are public identifiers. Keep the production default here
// so direct-upload builds cannot silently omit analytics; CI/build environments
// may still override it with VITE_GA_MEASUREMENT_ID.
export const DEFAULT_GA_MEASUREMENT_ID = "G-FF2Z99PWHG";

export type SeoLanguage = "ar" | "en";
export type SeoLanguageAlternate = {
  hreflang: SeoLanguage | "x-default";
  href: string;
};

export function getSeoLanguageAlternates(
  canonicalPath: string,
  availableLanguages: SeoLanguage[] = ["ar", "en"],
): SeoLanguageAlternate[] {
  const uniqueLanguages = [...new Set<SeoLanguage>(availableLanguages)];
  const languages: SeoLanguage[] = uniqueLanguages.length > 0 ? uniqueLanguages : ["ar", "en"];
  const localizedPathFor = (targetLanguage: SeoLanguage) =>
    canonicalPath.replace(/^\/(ar|en)(?=\/|$)/, `/${targetLanguage}`);
  const defaultLanguage: SeoLanguage = languages.includes("ar") ? "ar" : languages[0]!;

  return [
    ...languages.map((targetLanguage) => ({
      hreflang: targetLanguage,
      href: `${SITE_ORIGIN}${localizedPathFor(targetLanguage)}`,
    })),
    {
      hreflang: "x-default",
      href: `${SITE_ORIGIN}${localizedPathFor(defaultLanguage)}`,
    },
  ];
}

export type SeoPageType =
  | "home"
  | "about"
  | "collection"
  | "service"
  | "course"
  | "article"
  | "contact"
  | "faq"
  | "legal"
  | "profile";

export type SeoRouteKey =
  | "home"
  | "about"
  | "events"
  | "articles"
  | "free-content"
  | "gifts"
  | "contact"
  | "faq"
  | "careers"
  | "terms"
  | "privacy"
  | "refund-policy"
  | "package-basic"
  | "package-comprehensive"
  | "vip-bot-plan"
  | "editorial-policy"
  | "risk-disclosure"
  | "author-editorial-team";

type LocalizedCopy = {
  title: string;
  description: string;
  heading: string;
  summary: string;
};

export type SeoRouteDefinition = {
  key: SeoRouteKey;
  path: string;
  type: SeoPageType;
  image?: string;
  updatedAt?: string;
  ar: LocalizedCopy;
  en: LocalizedCopy;
};

export const SEO_ROUTES: SeoRouteDefinition[] = [
  {
    key: "home",
    updatedAt: "2026-12-19",
    path: "",
    type: "home",
    ar: {
      title: "اكاديمية تداول XFlex | دورات تداول بالعربية في فلسطين",
      description: "اكاديمية تداول عربية لتعلّم التداول خطوة بخطوة، مع أساسيات السوق والتحليل الفني وإدارة رأس المال والدعم العملي وأدوات LexAI.",
      heading: "اكاديمية تداول عربية تبني قرارك لا اعتمادك",
      summary: "مسار عربي عملي لتعلّم أساسيات التداول والتحليل الفني وإدارة رأس المال والانضباط النفسي، مع دعم وأدوات تساعدك أثناء التعلّم.",
    },
    en: {
      title: "XFlex Trading Academy | Learn Trading in Arabic",
      description: "Explore Arabic trading courses from XFlex Academy in Palestine. Try free lessons on chart reading and risk management, then compare learning packages.",
      heading: "Structured trading education built around better decisions",
      summary: "A practical learning path covering trading foundations, technical analysis, capital protection, psychology, and supported practice.",
    },
  },
  {
    key: "about",
    path: "/about",
    type: "about",
    ar: {
      title: "عن أكاديمية XFlex للتداول | منهجنا وقيمنا",
      description: "تعرف إلى منهج XFlex في تعليم التداول، إدارة المخاطر، التدريب العملي، وقيم الأكاديمية في بناء متداول أكثر استقلالاً وانضباطاً.",
      heading: "عن أكاديمية XFlex للتداول",
      summary: "نقدّم تعليماً منظماً يركز على الفهم وإدارة المخاطر والاستقلالية، بعيداً عن وعود الربح السريع.",
    },
    en: {
      title: "About XFlex Trading Academy | Our Method and Values",
      description: "Learn how XFlex approaches trading education, market risk, practical support, structured practice, and student independence over time.",
      heading: "About XFlex Trading Academy",
      summary: "We teach a structured, risk-aware process designed to make students more informed and independent over time.",
    },
  },
  {
    key: "events",
    path: "/events",
    type: "collection",
    ar: {
      title: "فعاليات وورش التداول | أكاديمية XFlex",
      description: "تابع فعاليات وورش أكاديمية XFlex التعليمية حول أساسيات التداول والتحليل الفني وإدارة المخاطر، واعرف طريقة التسجيل والمواعيد المتاحة.",
      heading: "فعاليات وورش أكاديمية XFlex",
      summary: "جلسات وفعاليات تعليمية تساعد المتداول على تحويل المعرفة إلى ممارسة منظمة.",
    },
    en: {
      title: "Trading Events and Workshops | XFlex Academy",
      description: "Explore XFlex educational events and workshops covering trading foundations, technical analysis, risk management, registration, and availability.",
      heading: "XFlex trading events and workshops",
      summary: "Educational sessions that help traders turn concepts into a more structured practice.",
    },
  },
  {
    key: "articles",
    path: "/articles",
    type: "collection",
    ar: {
      title: "مقالات تعليم التداول وإدارة المخاطر | XFlex",
      description: "اقرأ مقالات عربية وإنجليزية عن التداول، إدارة المخاطر، علم النفس، قنوات التوصيات، وكيفية تقييم الوعود المالية المضللة.",
      heading: "مقالات تعليم التداول وإدارة المخاطر",
      summary: "قراءات واضحة تساعدك على فهم السوق والمخاطر ونماذج العمل التي تقف خلف كثير من خدمات التداول.",
    },
    en: {
      title: "Trading Education and Risk Management Articles | XFlex",
      description: "Read practical Arabic and English articles about trading, risk management, psychology, signal channels, and evaluating financial promises.",
      heading: "Trading education and risk management articles",
      summary: "Clear, practical reads about markets, risk, trading behavior, and the business models behind trading services.",
    },
  },
  {
    key: "free-content",
    updatedAt: "2026-12-19",
    path: "/free-content",
    type: "collection",
    ar: {
      title: "محتوى تداول مجاني | فيديوهات وأدلة XFlex",
      description: "ابدأ بمحتوى تداول مجاني من XFlex يشمل فيديوهات عربية وأدلة عملية عن أساسيات السوق وإدارة المخاطر للمبتدئين.",
      heading: "محتوى تداول مجاني للمبتدئين",
      summary: "مواد مفتوحة تساعدك على اختبار أسلوبنا وبناء أساس أوضح قبل شراء أي برنامج.",
    },
    en: {
      title: "Free Trading Education | XFlex Videos and Guides",
      description: "Start with free XFlex trading videos and practical beginner guides covering market basics, risk awareness, and disciplined practice.",
      heading: "Free trading education for beginners",
      summary: "Open resources that help you evaluate our teaching approach and build stronger foundations.",
    },
  },
  {
    key: "gifts",
    updatedAt: "2026-12-19",
    path: "/gifts",
    type: "collection",
    ar: {
      title: "هدايا وموارد مجانية للمتداول | XFlex",
      description: "اكتشف هدايا وموارد XFlex التعليمية المجانية، من فيديوهات البداية إلى المقالات والأدوات التي تساعدك على تنظيم تعلّم التداول.",
      heading: "هدايا وموارد تعليمية مجانية",
      summary: "موارد مختارة تساعدك على تنظيم التعلّم والممارسة وإدارة المخاطر.",
    },
    en: {
      title: "Free Trading Lessons, Articles and Events | XFlex Academy",
      description: "Find a starting point for learning to trade in Arabic. Browse XFlex videos, read risk management articles and check upcoming academy events.",
      heading: "Free educational resources for traders",
      summary: "Selected resources designed to support structured learning, practice, and risk awareness.",
    },
  },
  {
    key: "contact",
    updatedAt: "2026-12-19",
    path: "/contact",
    type: "contact",
    ar: {
      title: "تواصل مع أكاديمية XFlex للتداول",
      description: "تواصل مع فريق XFlex للاستفسار عن الباقات، التسجيل، الوصول، الدعم، أو المواعيد؛ استخدم القنوات الرسمية ولا تشارك كلمات المرور.",
      heading: "تواصل مع فريق XFlex",
      summary: "نجيب عن أسئلة الباقات والتسجيل والوصول والدعم من خلال القنوات الرسمية للأكاديمية.",
    },
    en: {
      title: "Contact XFlex Academy | Course and Registration Enquiries",
      description: "Ask XFlex Academy about course packages and registration by WhatsApp, email or the contact form. Office visits in Ramallah are by appointment.",
      heading: "Contact the XFlex team",
      summary: "Reach our official team for package, registration, access, and support questions.",
    },
  },
  {
    key: "faq",
    updatedAt: "2026-12-19",
    path: "/faq",
    type: "faq",
    ar: {
      title: "الأسئلة الشائعة عن أكاديمية XFlex والتداول",
      description: "إجابات واضحة عن باقات XFlex، طريقة التعليم والدعم، الوصول والمبالغ المستردة، مخاطر التداول وما لا تضمنه الأكاديمية.",
      heading: "الأسئلة الشائعة عن XFlex",
      summary: "إجابات مباشرة توضح ما نقدمه، طريقة الوصول، طبيعة المخاطر، وما لا يمكن لأي جهة مسؤولة أن تضمنه في التداول.",
    },
    en: {
      title: "XFlex Trading Academy Frequently Asked Questions",
      description: "Clear answers about XFlex packages, learning and support, access, refunds, trading risk, and what responsible education cannot promise.",
      heading: "Frequently asked questions about XFlex",
      summary: "Direct answers about access, services, risk, and the limits of responsible trading education.",
    },
  },
  {
    key: "careers",
    path: "/careers",
    type: "collection",
    ar: {
      title: "الوظائف والانضمام إلى فريق XFlex",
      description: "استعرض فرص العمل المتاحة لدى أكاديمية XFlex، وتعرّف إلى مجالات الفريق وطريقة تقديم الطلب عبر القنوات الرسمية.",
      heading: "انضم إلى فريق XFlex",
      summary: "فرص مهنية للأشخاص الذين يشاركوننا قيمة الوضوح والمسؤولية وجودة خدمة المتعلّمين.",
    },
    en: {
      title: "Careers at XFlex Trading Academy",
      description: "Explore open roles at XFlex Trading Academy, learn about team areas, and apply through the academy's official channels.",
      heading: "Join the XFlex team",
      summary: "Career opportunities for people who value clarity, responsibility, and excellent learner support.",
    },
  },
  {
    key: "terms",
    path: "/terms",
    type: "legal",
    ar: {
      title: "شروط وأحكام أكاديمية XFlex",
      description: "اقرأ شروط استخدام خدمات أكاديمية XFlex الرقمية والتعليمية، الدفع والوصول، حدود المسؤولية، وإخلاء مسؤولية التداول.",
      heading: "الشروط والأحكام",
      summary: "الشروط المنظمة لاستخدام المنصة والخدمات التعليمية وأدوات الذكاء الاصطناعي.",
    },
    en: {
      title: "XFlex Trading Academy Terms and Conditions",
      description: "Read the terms governing XFlex digital and educational services, payments, access, liability limits, and trading disclaimers.",
      heading: "Terms and conditions",
      summary: "Terms governing the platform, educational services, and artificial-intelligence tools.",
    },
  },
  {
    key: "privacy",
    updatedAt: "2026-12-19",
    path: "/privacy",
    type: "legal",
    ar: {
      title: "سياسة الخصوصية | أكاديمية XFlex",
      description: "تعرف إلى البيانات التي تجمعها XFlex، وأغراض استخدامها وحمايتها، وحقوقك المتعلقة بالحساب والتواصل والخصوصية.",
      heading: "سياسة الخصوصية",
      summary: "شرح للبيانات التي نجمعها، أغراض استخدامها، وسائل حمايتها وحقوق المستخدم.",
    },
    en: {
      title: "Privacy Policy | XFlex Trading Academy",
      description: "Learn what data XFlex collects, why it is used, how it is protected, and what rights you have over account and privacy choices.",
      heading: "Privacy policy",
      summary: "Details about collected data, processing purposes, protection measures, and user rights.",
    },
  },
  {
    key: "refund-policy",
    path: "/refund-policy",
    type: "legal",
    ar: {
      title: "سياسة الاشتراك والاسترجاع | XFlex",
      description: "اقرأ سياسة الاشتراك والاسترجاع لدى أكاديمية XFlex، ومتى يبدأ الوصول، وما الحالات الاستثنائية وطريقة طلب المراجعة.",
      heading: "سياسة الاشتراك والاسترجاع",
      summary: "القواعد المتعلقة بالاشتراكات والمدفوعات وطلبات الاسترجاع والحالات الاستثنائية.",
    },
    en: {
      title: "Subscription and Refund Policy | XFlex",
      description: "Review XFlex Academy’s subscription and refund policy before enrolling. Learn how activation affects refunds, which exceptions apply and how to request a review.",
      heading: "Subscription and refund policy",
      summary: "Rules covering subscriptions, payments, refund requests, and exceptional cases.",
    },
  },
  {
    key: "package-basic",
    updatedAt: "2026-12-19",
    path: "/packages/basic",
    type: "course",
    ar: {
      title: "الباقة الأساسية لتعليم التداول | XFlex",
      description: "ابدأ مسار XFlex الأساسي لتعلّم أساسيات التداول والتحليل الفني وإدارة رأس المال وبناء خطة عملية بطريقة منظمة.",
      heading: "الباقة الأساسية لتعليم التداول",
      summary: "مسار تأسيسي منظم يركز على فهم السوق والتحليل وإدارة المخاطر وبناء خطة تداول.",
    },
    en: {
      title: "Trading Course for Beginners in Arabic | XFlex Basic",
      description: "Start the XFlex foundational path for trading basics, technical analysis, capital management, and building a practical trading plan.",
      heading: "Basic trading education package",
      summary: "A structured foundation covering markets, analysis, risk management, and trading-plan development.",
    },
  },
  {
    key: "package-comprehensive",
    updatedAt: "2026-12-19",
    path: "/packages/comprehensive",
    type: "course",
    ar: {
      title: "الباقة الشاملة لتعليم التداول وLexAI | XFlex",
      description: "تعرّف إلى الباقة الشاملة من أكاديمية XFlex لتعليم التداول بالعربية. راجع الدورات المشمولة وأدوات LexAI والدعم العملي وشروط الوصول والتجديد قبل التسجيل.",
      heading: "الباقة الشاملة لتعليم التداول",
      summary: "برنامج متكامل يجمع المسار التعليمي مع أدوات مساعدة ومتابعة عملية وفق شروط الباقة.",
    },
    en: {
      title: "Trading Courses with LexAI and Support | XFlex Comprehensive",
      description: "Explore the comprehensive XFlex path with structured education, practical support, LexAI tools, and clearly defined access conditions.",
      heading: "Comprehensive trading education package",
      summary: "An integrated program combining the learning path with practical support and eligible tools.",
    },
  },
  {
    key: "vip-bot-plan",
    path: "/project/vip-bot-plan",
    type: "service",
    ar: {
      title: "خطة تطوير بوت التداول VIP | XFlex",
      description: "خطة تقنية لبناء نظام تداول آلي منظم يركز على البيانات، الاختبار، الضوابط التشغيلية، وإدارة المخاطر دون وعود بالربح.",
      heading: "خطة تطوير بوت التداول VIP",
      summary: "تصور تقني لنظام آلي يعتمد على البيانات المنظمة والرقابة وإدارة المخاطر، لا على وعود الأرباح.",
    },
    en: {
      title: "VIP Trading Bot Development Plan | XFlex",
      description: "A technical plan for a controlled, testable, data-driven automated trading system focused on operational safeguards and risk management.",
      heading: "VIP trading bot development plan",
      summary: "A technical architecture based on structured data, operational controls, and risk management—not profit promises.",
    },
  },
  {
    key: "editorial-policy",
    path: "/editorial-policy",
    type: "legal",
    ar: {
      title: "السياسة التحريرية والتحقق من المحتوى | XFlex",
      description: "تعرف إلى معايير XFlex في كتابة ومراجعة وتحديث وتصحيح المحتوى التعليمي والمالي، مع توضيح المصادر وحدود الادعاءات.",
      heading: "السياسة التحريرية والتحقق من المحتوى",
      summary: "نوضح كيف نكتب ونراجع ونحدّث المحتوى، وكيف نفصل التعليم عن الوعود المالية أو المصالح غير المعلنة.",
    },
    en: {
      title: "Editorial and Fact-Checking Policy | XFlex",
      description: "Learn how XFlex writes, reviews, sources, updates, and corrects educational financial content while separating evidence from promises.",
      heading: "Editorial and fact-checking policy",
      summary: "Our standards for writing, review, sourcing, updates, corrections, and separating education from financial promises.",
    },
  },
  {
    key: "risk-disclosure",
    path: "/risk-disclosure",
    type: "legal",
    ar: {
      title: "إفصاح مخاطر التداول | أكاديمية XFlex",
      description: "إفصاح واضح عن مخاطر التداول والخسارة، تقلب الأسواق، حدود المحتوى التعليمي، ومخاطر الاعتماد على أدوات التحليل.",
      heading: "إفصاح مخاطر التداول",
      summary: "التداول عالي المخاطر وقد يؤدي إلى خسارة رأس المال. المحتوى والأدوات تعليمية ولا تمثل ضماناً أو نصيحة مالية شخصية.",
    },
    en: {
      title: "Trading Risk Disclosure | XFlex Academy",
      description: "A clear disclosure of trading losses, market volatility, educational-content limits, and risks of relying on analytical tools.",
      heading: "Trading risk disclosure",
      summary: "Trading is high risk and can result in capital loss. Educational content and tools are not guarantees or personalized financial advice.",
    },
  },
  {
    key: "author-editorial-team",
    path: "/authors/xflex-editorial-team",
    type: "profile",
    ar: {
      title: "فريق XFlex التحريري | المؤلفون والمراجعون",
      description: "تعرف إلى مسؤوليات فريق XFlex التحريري في كتابة ومراجعة وتحديث محتوى تعليم التداول، وتوثيق المصادر وتصحيح المعلومات.",
      heading: "فريق XFlex التحريري",
      summary: "الفريق المسؤول عن إعداد المحتوى التعليمي، مراجعته لغوياً ومنهجياً، وتحديث الإفصاحات والمصادر.",
    },
    en: {
      title: "XFlex Editorial Team | Authors and Reviewers",
      description: "Meet the team responsible for writing, reviewing, sourcing, correcting, and maintaining XFlex trading education content.",
      heading: "XFlex editorial team",
      summary: "The team responsible for educational writing, methodological review, disclosures, sourcing, and content maintenance.",
    },
  },
];

export function localizedPath(path: string, language: SeoLanguage) {
  return `/${language}${path}`.replace(/\/+$/, "") || `/${language}`;
}

export function getSeoRoute(key: SeoRouteKey) {
  const route = SEO_ROUTES.find((item) => item.key === key);
  if (!route) throw new Error(`Unknown SEO route: ${key}`);
  return route;
}

export function getSeoCopy(key: SeoRouteKey, language: SeoLanguage) {
  const route = getSeoRoute(key);
  return { route, copy: route[language] };
}

export function buildPageStructuredData(key: SeoRouteKey, language: SeoLanguage) {
  const { route, copy } = getSeoCopy(key, language);
  const url = `${SITE_ORIGIN}${localizedPath(route.path, language)}`;
  const organization = {
    "@type": "EducationalOrganization",
    "@id": `${SITE_ORIGIN}/#organization`,
    name: SITE_NAME,
    alternateName: [
      "XFlex Academy",
      "XFlex",
      "اكاديمية XFlex للتداول",
      "اكاديمية تداول XFlex",
      "أكاديمية تداول XFlex",
    ],
    url: SITE_ORIGIN,
    logo: DEFAULT_SOCIAL_IMAGE,
    email: "support@xflexacademy.com",
    sameAs: [
      "https://www.instagram.com/xflex.academy",
      "https://www.facebook.com/share/1Aj9HNNwsv/",
      "https://wa.me/972597596030",
    ],
    areaServed: [
      { "@type": "Country", name: "Palestine" },
      { "@type": "Place", name: "Arab world" },
    ],
    knowsAbout: [
      language === "ar" ? "تعليم التداول" : "Trading education",
      language === "ar" ? "إدارة المخاطر" : "Risk management",
      language === "ar" ? "التحليل الفني" : "Technical analysis",
      language === "ar" ? "علم نفس التداول" : "Trading psychology",
      language === "ar" ? "الفوركس والذهب" : "Forex and gold trading",
    ],
    address: {
      "@type": "PostalAddress",
      addressLocality: "Ramallah",
      addressCountry: "PS",
    },
  };
  const schemas: Record<string, unknown>[] = [
    {
      "@context": "https://schema.org",
      ...organization,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "@id": `${url}#webpage`,
      url,
      name: copy.title,
      description: copy.description,
      inLanguage: language,
      isPartOf: { "@id": `${SITE_ORIGIN}/#website` },
      about: { "@id": `${SITE_ORIGIN}/#organization` },
    },
  ];

  if (route.type === "home") {
    schemas.push({
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${SITE_ORIGIN}/#website`,
      url: SITE_ORIGIN,
      name: SITE_NAME,
      inLanguage: ["ar", "en"],
      publisher: { "@id": `${SITE_ORIGIN}/#organization` },
    });
  }

  if (route.type === "course") {
    schemas.push({
      "@context": "https://schema.org",
      "@type": "Course",
      name: copy.heading,
      description: copy.description,
      url,
      inLanguage: "ar",
      provider: { "@id": `${SITE_ORIGIN}/#organization` },
      educationalLevel: key === "package-basic" ? (language === "ar" ? "مبتدئ" : "Beginner") : undefined,
      teaches: language === "ar"
        ? ["أساسيات التداول", "إدارة المخاطر", "التحليل الفني", "خطة التداول"]
        : ["Trading fundamentals", "Risk management", "Technical analysis", "Trading plan"],
    });
  }

  if (route.type === "faq") {
    schemas.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: academyFaq.map(item => ({
        "@type": "Question",
        name: language === "ar" ? item.qAr : item.qEn,
        acceptedAnswer: { "@type": "Answer", text: language === "ar" ? item.aAr : item.aEn },
      })),
    });
  }

  if (route.path) {
    schemas.push({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: language === "ar" ? "الرئيسية" : "Home",
          item: `${SITE_ORIGIN}/${language}`,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: copy.heading,
          item: url,
        },
      ],
    });
  }

  return schemas;
}

export function articleSchemas(language: SeoLanguage, article: Record<string, unknown>) {
  const home = SITE_ORIGIN + "/" + language;
  return [
    buildPageStructuredData("articles", language)[0],
    article,
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: language === "ar" ? "الرئيسية" : "Home", item: home },
        { "@type": "ListItem", position: 2, name: language === "ar" ? "المقالات" : "Articles", item: home + "/articles" },
        { "@type": "ListItem", position: 3, name: article.headline, item: article.mainEntityOfPage },
      ],
    },
  ];
}
