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
  v4: {
    label: "v4 - December 2026",
    publishedAt: "2026-12-03",
    terms: "/legal/terms-v4",
    refund: "/legal/refund-v4",
    termsSha256: "ebe3a749d79782a6c11b3cd6b09087745d5472f91f13cb2dd13172d3fd9ed453",
    refundSha256: "7b7c5274e4b32672d4cad20aedb345f4a3ef9141a0bcf5a669635058697e1edb",
  },
} as const;
export type LegalVersion = keyof typeof LEGAL_VERSION_LINKS;
