import { describe, expect, it } from "vitest";
import {
  lookupAccountNavToAction,
  matchLookupAccountNav,
} from "@/lib/agent/lookup-account-nav";
import {
  LOOKUP_ACCOUNT_CONNECTIONS_PATH,
  LOOKUP_ACCOUNT_LEGAL_PATH,
  LOOKUP_ACCOUNT_PATH,
  LOOKUP_ACCOUNT_PRIVACY_PATH,
  LOOKUP_ACCOUNT_SETTINGS_PATH,
  LOOKUP_ACCOUNT_SUPPORT_PATH,
  LOOKUP_ACCOUNT_USAGE_PATH,
} from "@/lib/lookup-product";

describe("matchLookupAccountNav", () => {
  it("routes password changes to settings", () => {
    const match = matchLookupAccountNav("how do I change my password?");
    expect(match?.topicId).toBe("password");
    expect(match?.navigation.href).toBe(LOOKUP_ACCOUNT_SETTINGS_PATH);
  });

  it("routes plan / usage / allowance questions to plan & usage", () => {
    for (const q of [
      "how many lookups do I have left today?",
      "what plan am I on?",
      "upgrade my plan",
      "how much of my monthly allowance is left",
    ]) {
      const match = matchLookupAccountNav(q);
      expect(match?.topicId, q).toBe("plan-usage");
      expect(match?.navigation.href, q).toBe(LOOKUP_ACCOUNT_USAGE_PATH);
    }
  });

  it("routes billing/payment/cancel to plan & usage (billing hub)", () => {
    for (const q of [
      "where do I update my payment method?",
      "I want to cancel my subscription",
      "how do I see my invoices?",
    ]) {
      const match = matchLookupAccountNav(q);
      expect(match?.topicId, q).toBe("billing");
      expect(match?.navigation.href, q).toBe(LOOKUP_ACCOUNT_USAGE_PATH);
    }
  });

  it("routes data export / deletion to privacy", () => {
    const match = matchLookupAccountNav("can I export my data?");
    expect(match?.topicId).toBe("privacy");
    expect(match?.navigation.href).toBe(LOOKUP_ACCOUNT_PRIVACY_PATH);
  });

  it("routes support and legal", () => {
    expect(matchLookupAccountNav("how do I contact support?")?.navigation.href).toBe(
      LOOKUP_ACCOUNT_SUPPORT_PATH
    );
    expect(matchLookupAccountNav("show me the terms of service")?.navigation.href).toBe(
      LOOKUP_ACCOUNT_LEGAL_PATH
    );
  });

  it("routes notifications and language to settings", () => {
    expect(matchLookupAccountNav("turn off email notifications")?.navigation.href).toBe(
      LOOKUP_ACCOUNT_SETTINGS_PATH
    );
    expect(matchLookupAccountNav("change the language")?.navigation.href).toBe(
      LOOKUP_ACCOUNT_SETTINGS_PATH
    );
  });

  it("routes tool/MCP connection requests to Connections", () => {
    for (const q of [
      "how do I connect a tool?",
      "where do I add an MCP server?",
      "open my integrations",
      "connect Shodan as a tool",
    ]) {
      const match = matchLookupAccountNav(q);
      expect(match?.topicId, q).toBe("connections");
      expect(match?.navigation.href, q).toBe(LOOKUP_ACCOUNT_CONNECTIONS_PATH);
    }
  });

  it("falls back to the account home for generic account requests", () => {
    const match = matchLookupAccountNav("take me to my account");
    expect(match?.topicId).toBe("account-home");
    expect(match?.navigation.href).toBe(LOOKUP_ACCOUNT_PATH);
  });

  it("does not hijack threat-research questions", () => {
    for (const q of [
      "is this IP doing password spraying?",
      "what's the rate limit on this endpoint?",
      "is this indicator linked to account takeover?",
      "what are the search terms for this campaign?",
      "does this domain have a privacy-protected registration?",
      "tell me about APT29",
      "what is CVE-2024-1234",
    ]) {
      expect(matchLookupAccountNav(q), q).toBeNull();
    }
  });

  it("builds a navigate action from a match", () => {
    const match = matchLookupAccountNav("change my password")!;
    const action = lookupAccountNavToAction(match);
    expect(action.kind).toBe("navigate");
    expect(action.payload.href).toBe(LOOKUP_ACCOUNT_SETTINGS_PATH);
  });
});
