import { describe, expect, it } from "vitest";
import { makeSourceDocument, sourceDocumentArtifactRef } from "@/lib/source-document";
import { buildIndicatorFromSubmission } from "@/lib/submission/build-indicator-from-draft";
import type { SubmissionDraft, User } from "@/lib/types";

const USER = {
  id: "u_test",
  fullName: "Test Analyst",
  email: "test@example.com",
  role: "user" as const,
  team: "CTI",
  tenantId: "t_acme",
  qualityScore: 0.8,
} as User;

const DRAFT: SubmissionDraft = {
  indicatorType: "ip",
  value: "203.0.113.90",
  sourceOfObservation: "external_report",
  contextOfObservation:
    "Partner bulletin on ransomware infrastructure — observed across three members this week.",
  activityTags: ["c2"],
  corroboratingEvidence: "",
  sensitivity: "TLP:AMBER",
};

describe("source document linkage", () => {
  it("ties submitted indicators to the uploaded report via id + evidence", () => {
    const doc = makeSourceDocument({
      filename: "isac-bulletin.csv",
      text: "203.0.113.90\n",
      uploadedBy: USER.id,
      id: "sdoc_test1",
    });

    const { indicator, evidence } = buildIndicatorFromSubmission({
      draft: { ...DRAFT, sourceDocumentId: doc.id },
      user: USER,
      gaps: [],
      enrichment: null,
      sourceDocument: doc,
    });

    expect(indicator.sourceDocumentId).toBe(doc.id);
    expect(evidence.some((ev) => ev.claimType === "document_reference")).toBe(true);
    expect(
      evidence.every(
        (ev) =>
          ev.claimType !== "document_reference" ||
          ev.rawArtifactRef === sourceDocumentArtifactRef(doc.id)
      )
    ).toBe(true);
    expect(evidence.find((ev) => ev.claimType === "document_reference")?.signal).toBe("neutral");
    expect(evidence.find((ev) => ev.claimType === "human_analyst_assertion")?.rawArtifactRef).toBe(
      sourceDocumentArtifactRef(doc.id)
    );
  });

  it("leaves paste-only submissions without a source document", () => {
    const { indicator, evidence } = buildIndicatorFromSubmission({
      draft: DRAFT,
      user: USER,
      gaps: [],
      enrichment: null,
    });
    expect(indicator.sourceDocumentId).toBeUndefined();
    expect(evidence.some((ev) => ev.claimType === "document_reference")).toBe(false);
  });
});
