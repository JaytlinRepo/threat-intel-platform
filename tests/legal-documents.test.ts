import { describe, expect, it } from "vitest";
import {
  LEGAL_DOCUMENT_VERSION,
  legalDocumentMeta,
  tenantAdminAcceptanceDocuments,
  userAcceptanceDocuments,
} from "@/lib/legal/catalog";
import { legalDocumentSections } from "@/lib/legal/content";
import {
  documentIdsCoveredByAcceptances,
  pendingDocumentsForRole,
} from "@/lib/legal/acceptance-client";
import { legalAcceptanceRequired } from "@/lib/legal/acceptance-policy";
import { isLegalAcceptanceBypassPath } from "@/lib/legal/bypass-paths";

describe("legal catalog", () => {
  it("includes core documents at a shared version", () => {
    expect(legalDocumentMeta("privacy")?.version).toBe(LEGAL_DOCUMENT_VERSION);
    expect(legalDocumentMeta("terms")?.requiresAcceptance).toBe(true);
    expect(legalDocumentMeta("dpa")?.audience).toBe("tenant_admin");
    expect(legalDocumentMeta("cookies")?.requiresAcceptance).toBe(false);
  });

  it("renders sections for each document", () => {
    expect(legalDocumentSections("privacy").length).toBeGreaterThan(3);
    expect(legalDocumentSections("dpa").some((s) => /subprocessor/i.test(s.title))).toBe(true);
  });
});

describe("legal acceptance pending", () => {
  it("requires terms and privacy for all users", () => {
    const pending = pendingDocumentsForRole("user", [], []);
    expect(pending.map((d) => d.id).sort()).toEqual(["privacy", "terms"]);
  });

  it("requires DPA for tenant admins only", () => {
    const pending = pendingDocumentsForRole("admin", [], []);
    expect(pending.map((d) => d.id).sort()).toEqual(["dpa", "privacy", "terms"]);
  });

  it("clears pending when versions match", () => {
    const accepted = userAcceptanceDocuments().map((doc) => ({
      documentId: doc.id,
      documentVersion: doc.version,
    }));
    expect(pendingDocumentsForRole("user", accepted, []).length).toBe(0);
    const adminDocs = tenantAdminAcceptanceDocuments();
    const tenantAccepted = adminDocs.map((doc) => ({
      documentId: doc.id,
      documentVersion: doc.version,
    }));
    expect(pendingDocumentsForRole("admin", accepted, tenantAccepted).length).toBe(0);
  });

  it("identifies pending docs already covered by stored acceptances", () => {
    const pending = pendingDocumentsForRole("admin", [], []);
    const covered = documentIdsCoveredByAcceptances(pending, [
      { documentId: "privacy", documentVersion: LEGAL_DOCUMENT_VERSION },
      { documentId: "terms", documentVersion: "other" },
    ]);
    expect(covered).toEqual(["privacy"]);
  });
});

describe("legalAcceptanceRequired", () => {
  it("is false in test env without DATABASE_URL", () => {
    expect(legalAcceptanceRequired()).toBe(false);
  });
});

describe("isLegalAcceptanceBypassPath", () => {
  it("allows legal and auth surfaces without acceptance", () => {
    expect(isLegalAcceptanceBypassPath("/legal/accept")).toBe(true);
    expect(isLegalAcceptanceBypassPath("/login")).toBe(true);
    expect(isLegalAcceptanceBypassPath("/signup/verify")).toBe(true);
    expect(isLegalAcceptanceBypassPath("/lookup/verify-account")).toBe(true);
    expect(isLegalAcceptanceBypassPath("/lookup/shared/abc")).toBe(true);
    expect(isLegalAcceptanceBypassPath("/docs")).toBe(true);
    expect(isLegalAcceptanceBypassPath("/contact")).toBe(true);
    expect(isLegalAcceptanceBypassPath("/news")).toBe(true);
    expect(isLegalAcceptanceBypassPath("/news/any-slug")).toBe(true);
    expect(isLegalAcceptanceBypassPath("/academy")).toBe(true);
  });

  it("does not bypass Lookup or enterprise app routes", () => {
    expect(isLegalAcceptanceBypassPath("/lookup")).toBe(false);
    expect(isLegalAcceptanceBypassPath("/lookup/billing/pay")).toBe(false);
    expect(isLegalAcceptanceBypassPath("/home")).toBe(false);
  });
});
