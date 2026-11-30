// Published archives are immutable. Add a new version when the document text changes.
export const LEGAL_VERSION_LINKS = {
  v1: {
    label: "v1 - March 2026",
    publishedAt: "2026-03",
    terms: "/legal/terms-v1",
    refund: "/legal/refund-v1",
  },
  v2: {
    label: "v2 - June 2026",
    publishedAt: "2026-06",
    terms: "/legal/terms-v2",
    refund: "/legal/refund-v2",
  },
  v3: {
    label: "v3 - November 2026",
    publishedAt: "2026-11-30",
    terms: "/legal/terms-v3",
    refund: "/legal/refund-v3",
    termsSha256:
      "62b88b713760420010d887da563da5cac43540a1c467878fe40db70f65f15f93",
    refundSha256:
      "50b4e9e435d63094cfd0b592e7ce7197c00fb0bab3df4c25f298e03dc8a9749c",
  },
} as const;
export type LegalVersion = keyof typeof LEGAL_VERSION_LINKS;
