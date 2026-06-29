export const LEGAL_DOCUMENT_VERSION = "2025-06-01";

export type LegalDocumentId =
  | "privacy"
  | "terms"
  | "dpa"
  | "subprocessors"
  | "cookies";

export type LegalAudience = "public" | "user" | "tenant_admin";

export interface LegalDocumentMeta {
  id: LegalDocumentId;
  title: string;
  shortTitle: string;
  version: string;
  audience: LegalAudience;
  requiresAcceptance: boolean;
  summary: string;
  href: string;
}

export const LEGAL_DOCUMENTS: LegalDocumentMeta[] = [
  {
    id: "privacy",
    title: "Privacy Policy",
    shortTitle: "Privacy",
    version: LEGAL_DOCUMENT_VERSION,
    audience: "public",
    requiresAcceptance: true,
    summary: "How we collect, use, and protect personal data.",
    href: "/legal/privacy",
  },
  {
    id: "terms",
    title: "Terms of Service",
    shortTitle: "Terms",
    version: LEGAL_DOCUMENT_VERSION,
    audience: "public",
    requiresAcceptance: true,
    summary: "Contractual terms for using the platform.",
    href: "/legal/terms",
  },
  {
    id: "dpa",
    title: "Data Processing Agreement",
    shortTitle: "DPA",
    version: LEGAL_DOCUMENT_VERSION,
    audience: "tenant_admin",
    requiresAcceptance: true,
    summary: "Processor terms for customer organizational data (GDPR Art. 28).",
    href: "/legal/dpa",
  },
  {
    id: "subprocessors",
    title: "Subprocessor List",
    shortTitle: "Subprocessors",
    version: LEGAL_DOCUMENT_VERSION,
    audience: "public",
    requiresAcceptance: false,
    summary: "Third parties that may process data on our behalf.",
    href: "/legal/subprocessors",
  },
  {
    id: "cookies",
    title: "Cookie Notice",
    shortTitle: "Cookies",
    version: LEGAL_DOCUMENT_VERSION,
    audience: "public",
    requiresAcceptance: false,
    summary: "Essential cookies used for authentication and security.",
    href: "/legal/cookies",
  },
];

export function legalDocumentMeta(id: string): LegalDocumentMeta | undefined {
  return LEGAL_DOCUMENTS.find((doc) => doc.id === id);
}

export function userAcceptanceDocuments(): LegalDocumentMeta[] {
  return LEGAL_DOCUMENTS.filter((doc) => doc.requiresAcceptance && doc.audience !== "tenant_admin");
}

export function tenantAdminAcceptanceDocuments(): LegalDocumentMeta[] {
  return LEGAL_DOCUMENTS.filter((doc) => doc.requiresAcceptance && doc.audience === "tenant_admin");
}
