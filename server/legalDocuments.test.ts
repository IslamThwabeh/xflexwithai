import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  getLegalVersionLinks,
  CURRENT_LEGAL_LINKS,
} from "../frontend/src/lib/legalVersions";
import { LEGAL_VERSION_LINKS } from "../shared/legalDocumentVersions";
import {
  CURRENT_TERMS_VERSION,
  TERMS_ACCEPTANCE_POLICY,
} from "../shared/legal";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Router } from "wouter";
import { TermsOfServiceAr } from "../frontend/src/pages/TermsOfServiceAr";
import { TermsOfServiceEn } from "../frontend/src/pages/TermsOfServiceEn";
import { RefundPolicyAr } from "../frontend/src/pages/RefundPolicyAr";
import { RefundPolicyEn } from "../frontend/src/pages/RefundPolicyEn";

describe("versioned legal documents", () => {
  it("preserves the historical v1, v2 and v3 archive text", () => {
    const historical = {
      "terms-v3": "62b88b713760420010d887da563da5cac43540a1c467878fe40db70f65f15f93",
      "refund-v3": "50b4e9e435d63094cfd0b592e7ce7197c00fb0bab3df4c25f298e03dc8a9749c",
      "terms-v1":
        "a7058ddb324ffe072e152ecc8a91a24030d340867dbcd07a51b31d6328525cf5",
      "refund-v1":
        "f8c950795b639e0ae0aee0e1495e78ee780cb8f16138720465b045de656e8354",
      "terms-v2":
        "ff6cfb5b9e4621d7bb8505cb86faa097cca2e8c5cb720e2c4edd064daaa30da0",
      "refund-v2":
        "ee364bc82b92f179600b123afce5c7334489e35a0e3c2410fd26661d334d7560",
    };
    for (const [file, hash] of Object.entries(historical))
      expect(
        createHash("sha256")
          .update(
            readFileSync(
              new URL(`../frontend/public/legal/${file}.html`, import.meta.url),
              "utf8"
            ).replaceAll("\r\n", "\n")
          )
          .digest("hex")
      ).toBe(hash);
  });
  it("keeps the current published wording identical to its v4 snapshot in both languages", () => {
    const previous = (globalThis as any).React;
    (globalThis as any).React = React;
    try {
      for (const [kind, components] of [
        ["terms", [TermsOfServiceAr, TermsOfServiceEn]],
        ["refund", [RefundPolicyAr, RefundPolicyEn]],
      ] as const) {
        const archive = readFileSync(
          new URL(`../frontend/public/legal/${kind}-v4.html`, import.meta.url),
          "utf8"
        );
        for (const component of components) {
          const html = renderToStaticMarkup(
            React.createElement(
              Router,
              { ssrPath: "/ar/terms" },
              React.createElement(component)
            )
          )
            .replaceAll("/ar/refund-policy", "/legal/refund-v4")
            .replaceAll("/en/refund-policy", "/legal/refund-v4")
            .replaceAll("/ar/terms", "/legal/terms-v4")
            .replaceAll("/en/terms", "/legal/terms-v4");
          expect(archive).toContain(html);
        }
      }
    } finally {
      (globalThis as any).React = previous;
    }
  });
  it("never substitutes v1 for missing, unsupported or inherited object-key versions", () => {
    for (const version of [
      null,
      undefined,
      "",
      "v5",
      "V2",
      "v2.html",
      "__proto__",
      "constructor",
    ])
      expect(getLegalVersionLinks(version)).toBeNull();
    expect(getLegalVersionLinks("v1")?.terms).toBe("/legal/terms-v1");
    expect(getLegalVersionLinks("v2")?.refund).toBe("/legal/refund-v2");
  });
  it("binds the new acceptance version to the exact archived bytes and migration registry", () => {
    expect(CURRENT_TERMS_VERSION).toBe("v4");
    expect(TERMS_ACCEPTANCE_POLICY).toBe("current_version");
    expect(CURRENT_LEGAL_LINKS).toBe(LEGAL_VERSION_LINKS.v4);
    const migration = readFileSync(
      new URL(
        "../database/migrations/149_legal_v4_reconsent.sql",
        import.meta.url
      ),
      "utf8"
    );
    for (const kind of ["terms", "refund"] as const) {
      const data = readFileSync(
        new URL(
          `../frontend/public${CURRENT_LEGAL_LINKS[kind]}.html`,
          import.meta.url
        )
      );
      const hash = createHash("sha256").update(data).digest("hex");
      expect(hash).toBe(
        CURRENT_LEGAL_LINKS[kind === "terms" ? "termsSha256" : "refundSha256"]
      );
      expect(migration).toContain(hash);
      expect(data.toString()).toContain('lang="ar"');
      expect(data.toString()).toContain('lang="en"');
      expect(data.toString()).not.toMatch(
        /href="\/(?:ar|en)\/(?:terms|refund-policy)"/
      );
    }
  });
});
