import { CURRENT_TERMS_VERSION } from "../../../shared/legal";
import {
  LEGAL_VERSION_LINKS,
  type LegalVersion,
} from "../../../shared/legalDocumentVersions";
export { CURRENT_TERMS_VERSION, LEGAL_VERSION_LINKS, type LegalVersion };
export function getLegalVersionLinks(version: string | null | undefined) {
  if (version === "v1" || version === "v2" || version === "v3")
    return LEGAL_VERSION_LINKS[version];
  return null;
}
export const CURRENT_LEGAL_LINKS = LEGAL_VERSION_LINKS[CURRENT_TERMS_VERSION];
