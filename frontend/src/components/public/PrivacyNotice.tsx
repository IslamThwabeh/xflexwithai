export function PrivacyNotice({ ar }: { ar: boolean }) {
  const sections = ar ? [
    ["الحساب والتعلّم", "نجمع عند التسجيل الاسم والبريد الإلكتروني والهاتف والمدينة والدولة. نستخدم بيانات الحساب وتقدّم الدروس والاختبارات لتقديم التعليم والدعم وحماية الحساب. نحفظ كلمات المرور بصيغة مجزأة."],
    ["الطلبات والتواصل", "نعالج بيانات الطلب والدفع وإثباتات التحويل للتحقق من الاشتراك. عند مراسلتنا نستخدم بريدك ونص رسالتك والمرفقات للرد والمتابعة. لا ترسل كلمة المرور أو رمز الدخول في رسالة."],
    ["التخزين الضروري", "تستخدم المنصة ملفات ارتباط وتخزين المتصفح لتسجيل الدخول والأمان واللغة والإحالات ومتابعة الطلبات وحفظ اختيارك للخصوصية. قد يتعذّر تسجيل الدخول إذا حظرت التخزين الضروري."],
    ["التحليلات والإعلانات", "إذا وافقت، نستخدم Google Analytics 4 وملفات ارتباط مثل ‎_ga لقياس الزيارات ومصدرها والحملات واللغة واختيارات الباقات والنقرات وإتمام النماذج وبدء الطلبات. قد تتلقى Google معلومات عن الجهاز والشبكة. لا نرسل نص الرسائل أو بيانات التسجيل إلى التحليلات. تتبع الإعلانات وتخصيصها معطّلان."],
    ["تغيير اختيارك", "يمكنك الرفض دون التأثير على التسجيل أو التعلّم. لتغيير قرارك استخدم «تفضيلات ملفات الارتباط» أسفل الصفحة. يسري الاختيار في هذا المتصفح حتى تغييره أو مسح بيانات الموقع. لا يؤدي سحب الموافقة إلى حذف البيانات المرسلة سابقاً."],
    ["مقدّمو الخدمة", "تستخدم الأكاديمية Cloudflare لاستضافة الموقع وحمايته وقياس الأداء، وخطوط Google لعرض النص، وخدمات البريد لإرسال الرسائل. قد تتلقى هذه الخدمات معلومات تقنية مثل عنوان الشبكة. تخضع الروابط الخارجية، ومنها واتساب ومنصات التواصل، لسياسات تلك الخدمات عند فتحها."],
    ["الطلبات والحقوق", "للاستفسار أو طلب الوصول إلى بياناتك أو نسخة منها أو تصحيحها أو حذفها أو إلغاء الرسائل التسويقية، راسلنا على البريد أدناه. ننشر أي تعديلات هنا مع تاريخ التحديث."],
  ] : [
    ["Accounts and learning", "Registration collects your name, email, phone, city and country. We use account information, lesson progress and quiz results to provide education and support and protect your account. We store password hashes."],
    ["Orders and messages", "We process orders, payment details and transfer receipts to verify subscriptions. We use your email, messages and attachments to respond to enquiries. Never send a password or login code in a message."],
    ["Essential storage", "Cookies and browser storage support sign-in, security, language, referrals, order continuity and your privacy choice. Blocking essential storage may prevent sign-in."],
    ["Analytics and advertising", "With your permission, Google Analytics 4 uses cookies such as _ga to measure visits, referral sources, campaigns, language, package choices, clicks, completed forms and checkout activity. Google may receive device and network information. We exclude message text and registration details from these events. Advertising tracking and personalization are disabled."],
    ["Changing your choice", "You can reject analytics and still register and study. Use Cookie preferences at the bottom of the page to change your choice. It applies in this browser until you change it or clear site data. Withdrawal does not erase data already sent."],
    ["Service providers", "We use Cloudflare for hosting, security and performance measurement, Google Fonts for typography and email providers for communications. These providers may receive technical information such as your IP address. When you open WhatsApp or social links, the destination’s privacy policy applies."],
    ["Requests and updates", "Email us below to ask about your data, request access, a copy, correction or deletion, or opt out of marketing. We post changes here with an updated date."],
  ];
  return <>
    {sections.map(([title, text]) => (
      <section key={title}>
        <h2 className="mb-2 text-xl font-bold">{title}</h2>
        <p>{text}</p>
      </section>
    ))}
    <a dir="ltr" href="mailto:support@xflexacademy.com" className="inline-block text-emerald-800 underline">support@xflexacademy.com</a>
  </>;
}
