import { CURRENT_TERMS_VERSION } from "../../../shared/legal";
import { formatAcademyDateTime } from "../../../shared/academyLocale";
import {
  LEGAL_VERSION_LINKS,
  type LegalVersion,
} from "../../../shared/legalDocumentVersions";
export { CURRENT_TERMS_VERSION, LEGAL_VERSION_LINKS, type LegalVersion };
export function getLegalVersionLinks(version: string | null | undefined) {
  if (version === "v1" || version === "v2" || version === "v3" || version === "v4")
    return LEGAL_VERSION_LINKS[version];
  return null;
}
export const CURRENT_LEGAL_LINKS = LEGAL_VERSION_LINKS[CURRENT_TERMS_VERSION];

/** SQLite legacy values are stored UTC even when their suffix is absent. */
export function formatLegalAcceptanceTime(value: string | null | undefined, language: "ar" | "en") {
  if (!value) return "—";
  const normalized = value.replace(" ", "T");
  const utc = /(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized) ? normalized : `${normalized}Z`;
  if (Number.isNaN(Date.parse(utc))) return "—";
  return formatAcademyDateTime(utc, language);
}
