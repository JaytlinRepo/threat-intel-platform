import { describe, expect, it } from "vitest";
import {
  buildAlertPayload,
  formatAlertPlainText,
  formatAlertSlackBlocks,
  formatAlertWebhookBody,
} from "@/lib/alerts/alert-delivery";
import type { IntelligenceAlert } from "@/lib/alerts/intelligence-alert";

const alert: IntelligenceAlert = {
  id: "alert_ind_1",
  indicatorId: "ind_1",
  indicatorValue: "185.220.101.42",
  indicatorType: "ip",
  kind: "net_new",
  severity: "critical",
  relevance: 100,
  headline: "APT29 — C2 — 185.220.101.42",
  reasons: ["Observed in your environment.", "Maps to 1 asset in your inventory."],
  recommendedAction: "Investigate — confirm scope in your environment",
  recommendedActionKind: "investigate",
};

const ctx = { tenantName: "Acme Financial", indicatorLinkBase: "https://app/workbench/indicators" };

describe("buildAlertPayload", () => {
  it("builds a titled payload with severity, kind, tenant, and link", () => {
    const p = buildAlertPayload(alert, ctx);
    expect(p.title).toContain("CRITICAL");
    expect(p.title).toContain("Net-new");
    expect(p.title).toContain("Acme Financial");
    expect(p.title).toContain("APT29 — C2");
    expect(p.link).toBe("https://app/workbench/indicators/ind_1");
  });
});

describe("channel formatters", () => {
  it("plain text lists reasons + recommended action + link", () => {
    const text = formatAlertPlainText(alert, ctx);
    expect(text).toMatch(/• Observed in your environment/);
    expect(text).toMatch(/Recommended: Investigate/);
    expect(text).toContain("you decide the action");
    expect(text).toContain("https://app/workbench/indicators/ind_1");
  });

  it("slack blocks include header, reasons, recommended, and a link button", () => {
    const msg = formatAlertSlackBlocks(alert, ctx);
    expect(msg.blocks[0]!.type).toBe("header");
    const kinds = msg.blocks.map((b) => b.type);
    expect(kinds).toContain("section");
    expect(kinds).toContain("actions");
  });

  it("webhook body is structured JSON tagged as intellescope", () => {
    const body = formatAlertWebhookBody(alert, ctx);
    expect(body).toMatchObject({
      source: "intellescope",
      severity: "critical",
      kind: "net_new",
      indicator: "185.220.101.42",
      recommendedAction: "Investigate — confirm scope in your environment",
    });
    expect(body.reasons).toHaveLength(2);
  });

  it("omits the link when no link base is given", () => {
    expect(buildAlertPayload(alert).link).toBeUndefined();
    expect(formatAlertPlainText(alert)).not.toContain("http");
  });
});
