export type ClientGuideTopic = 'getting-started' | 'packages' | 'recommendations' | 'lexai';
export type ClientGuideFilter = ClientGuideTopic | 'all';

export const CLIENT_GUIDE_TOPICS = [
  { id: 'all', ar: 'كل الشروحات', en: 'All guides' },
  { id: 'getting-started', ar: 'البداية', en: 'Getting started' },
  { id: 'packages', ar: 'الباقات والاشتراك', en: 'Packages and subscriptions' },
  { id: 'recommendations', ar: 'التوصيات', en: 'Recommendations' },
  { id: 'lexai', ar: 'LexAI', en: 'LexAI' },
] as const;

export const CLIENT_GUIDES = [
  { slug: 'student-workspace-tour', topic: 'getting-started', seconds: 385, titleAr: 'جولة في حساب الطالب والخدمات', titleEn: 'Tour your student account and services', descriptionAr: 'تعرّف على الدورات والملفات والوسطاء والاختبارات والتوصيات والدعم، وكيف تتنقل بينها من حسابك.', descriptionEn: 'Find courses, documents, brokers, quizzes, Recommendations and Support in your student account.' },
  { slug: 'demo-account', topic: 'getting-started', seconds: 82, titleAr: 'فتح حساب تجريبي', titleEn: 'Open a demo account', descriptionAr: 'تعرّف على خطوات فتح حساب تجريبي للتدرب على استخدام المنصة.', descriptionEn: 'Learn how to open a demo account to practise using the platform.' },
  { slug: 'package-and-renewal', topic: 'packages', seconds: 23, titleAr: 'باقتي والتجديد ومقارنة الباقات', titleEn: 'Your package, renewal and package comparison', descriptionAr: 'راجع سجل باقاتك وخدماتك، واعرف أين تجد طلب التجديد ومقارنة الباقات.', descriptionEn: 'Review your package and service history, and find renewal and package comparison options.' },
  { slug: 'live-package-order', topic: 'packages', seconds: 60, titleAr: 'إنشاء طلب الاشتراك في بكج لايف', titleEn: 'Create a Live Package order', descriptionAr: 'شاهد خطوات اختيار بكج لايف ومراجعة السعر والشروط وإرسال الطلب. السعر الظاهر في حسابك هو المعتمد.', descriptionEn: 'Choose Live Package, review the price and terms, and submit your order. Your account’s displayed quote is authoritative.' },
  { slug: 'payment-proof', topic: 'packages', seconds: 36, titleAr: 'رفع إيصال الدفع ومتابعة الطلب', titleEn: 'Upload payment proof and follow your order', descriptionAr: 'تعرّف على رفع الإيصال أو استبداله ومتابعة حالة الطلب. رفع الإيصال لا يعني اعتماد الدفع أو تفعيل الباقة.', descriptionEn: 'Upload or replace payment proof and check order status. Uploading proof does not approve payment or activate a package.' },
  { slug: 'live-package-workspace', topic: 'packages', seconds: 53, titleAr: 'استخدام بكج لايف بعد التفعيل', titleEn: 'Use your Live Package workspace after activation', descriptionAr: 'تعرّف على مكان الجدول والتسجيلات والتواصل مع الخبير بعد التفعيل. الجلسات المتاحة تظهر حسب جدول مجموعتك.', descriptionEn: 'Find the schedule, recordings and expert conversation after activation. Available sessions follow your cohort’s published schedule.' },
  { slug: 'recommendations', topic: 'recommendations', seconds: 246, titleAr: 'تنفيذ التوصية والحجز والتأمين ومتابعة الصفقة', titleEn: 'Use recommendations and follow a trade', descriptionAr: 'شرح قراءة التوصية وتطبيقها ومتابعة التحديثات والحجز والتأمين.', descriptionEn: 'Read a recommendation, apply it, and follow its updates and trade management steps.' },
  { slug: 'lexai-options', topic: 'lexai', seconds: 351, titleAr: 'التعرف على خيارات LexAI', titleEn: 'Explore the LexAI options', descriptionAr: 'تعرّف على أنواع التحليل والخيارات المتاحة داخل LexAI.', descriptionEn: 'Explore the analysis modes and options available in LexAI.' },
  { slug: 'lexai-analysis', topic: 'lexai', seconds: 387, titleAr: 'تحليل الشارت باستخدام LexAI', titleEn: 'Analyse a chart with LexAI', descriptionAr: 'شاهد خطوات رفع الشارت وطلب التحليل من LexAI.', descriptionEn: 'Upload your chart and request an analysis from LexAI.' },
  { slug: 'lexai-apply', topic: 'lexai', seconds: 202, titleAr: 'تطبيق نتيجة تحليل LexAI', titleEn: 'Apply a LexAI analysis', descriptionAr: 'شرح عملي للانتقال من قراءة التحليل إلى تطبيق خطواته.', descriptionEn: 'A practical walkthrough of reading an analysis and applying its steps.' },
  { slug: 'lexai-review', topic: 'lexai', seconds: 152, titleAr: 'تقييم تحليلك باستخدام LexAI', titleEn: 'Review your analysis with LexAI', descriptionAr: 'أرسل تحليلك الشخصي إلى LexAI للحصول على ملاحظات عليه.', descriptionEn: 'Submit your own analysis to LexAI for feedback.' },
] as const;

export type ClientGuide = (typeof CLIENT_GUIDES)[number];

export function getClientGuide(slug: string) {
  return CLIENT_GUIDES.find(guide => guide.slug === slug);
}

export function getClientGuideObjectKey(slug: string) {
  return getClientGuide(slug) ? `client-guides/v1/${slug}.mp4` : null;
}

export function getClientGuidePoster(slug: string) {
  return `/images/client-guides/${slug}.jpg`;
}

export function formatGuideDuration(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function parseClientGuideFilter(value: string | null): ClientGuideFilter {
  return CLIENT_GUIDE_TOPICS.find(topic => topic.id === value)?.id ?? 'all';
}
