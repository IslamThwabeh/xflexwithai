import { ACADEMY_TIME_ZONE } from "./academyLocale";
import { CURRENT_TERMS_VERSION } from "./legal";
import { LEGAL_VERSION_LINKS } from "./legalDocumentVersions";

/** Label for the current public documents only. Historical receipts keep their own version. */
export function publicPolicyLabel(language: "ar" | "en") {
  const { publishedAt } = LEGAL_VERSION_LINKS[CURRENT_TERMS_VERSION];
  const date = new Intl.DateTimeFormat(language === "ar" ? "ar-PS" : "en-GB", {
    dateStyle: "long",
    timeZone: ACADEMY_TIME_ZONE,
  }).format(new Date(publishedAt));
  return `${language === "ar" ? "نسخة المستند" : "Document version"}: ${CURRENT_TERMS_VERSION} — ${date}`;
}
