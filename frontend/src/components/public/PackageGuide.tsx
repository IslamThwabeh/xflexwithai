export function PackageGuide({ ar, comprehensive }: { ar: boolean; comprehensive: boolean }) {
  const locale = ar ? "/ar" : "/en";
  return (
    <section className="mt-8 rounded-[28px] bg-white p-6 text-sm leading-7 text-slate-800 md:p-8">
      <h2 className="mb-2 text-lg font-bold">
        {comprehensive
          ? (ar ? "كيف تستفيد من المسار الشامل؟" : "How does the Comprehensive path work?")
          : (ar ? "ماذا تتعلم في المسار الأساسي؟" : "What will you learn in Basic?")}
      </h2>
      <p>{comprehensive
        ? (ar ? "إذا كنت تبحث عن تطبيق عملي بعد دراسة الأساسيات، راجع تحليلك للرسم البياني وقارنه بقراءة LexAI. دوّن ما قد يغيّر قرارك وراجع أسئلتك مع فريق الدعم. تحقق من شروط تفعيل الأدوات ومدتها قبل الاشتراك."
          : "Choose this path if you want guided practice alongside the lessons. Compare your own chart analysis with LexAI, note what would change your decision and discuss questions with support. Check the activation and renewal conditions for each tool before registering.")
        : (ar ? "ابدأ من أساسيات السوق دون خبرة سابقة. تدرّب على قراءة الرسم البياني وتحديد الاتجاه، ثم اكتب خطة تشرح أسباب الدخول والخروج وكيفية إدارة المخاطر. جرّب درساً مجانياً لتتعرف على أسلوب الشرح."
          : "You can start without trading experience. Learn how to read a chart and identify a trend, then write a plan explaining your entry, exit and risk limits. Try a free lesson to see how the material is taught.")}</p>
      <h2 className="mb-2 mt-5 text-lg font-bold">{ar ? "كيف أسجّل؟" : "How do I register?"}</h2>
      <p>{ar ? "راجع الدورات المشمولة والسعر الحالي، ثم اختر الباقة وسجّل الدخول أو أنشئ حساباً. اتبع تعليمات الدفع في صفحة الطلب. تقديم الطلب وحده لا يفعّل الاشتراك."
        : "Review the included courses and current price, choose the package and sign in or create an account. Follow the payment instructions at checkout. Submitting a request alone does not activate access."}</p>
      <nav aria-label={ar ? "قبل التسجيل" : "Before registering"} className="mt-4 flex flex-wrap gap-x-5 gap-y-3 font-semibold text-emerald-800 underline underline-offset-4">
        <a href={locale + "/contact"}>{ar ? "اسأل عن الباقة" : "Ask about this package"}</a>
        <a href={locale + (comprehensive ? "/packages/basic" : "/packages/comprehensive")}>
          {comprehensive ? (ar ? "قارن بالأساسية" : "Compare with Basic") : (ar ? "قارن بالشاملة" : "Compare with Comprehensive")}
        </a>
        <a href={locale + "/free-content"}>{ar ? "الدروس المجانية" : "Free lessons"}</a>
        <a href={locale + "/refund-policy"}>{ar ? "شروط الاشتراك والاسترجاع" : "Subscription and refund policy"}</a>
        <a href={locale + "/risk-disclosure"}>{ar ? "مخاطر التداول" : "Trading risks"}</a>
      </nav>
    </section>
  );
}
