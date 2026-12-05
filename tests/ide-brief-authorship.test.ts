import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BRIEF_SYNTHESIZE_SYSTEM_PROMPT } from "@/lib/ai/prompts/brief-synthesize";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function readSource(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), "utf8");
}

describe("Lookup Assessment authorship", () => {
  it("hydrates Assessment only from azure session briefs", () => {
    const hook = readSource("components/ide/use-ide-brief.ts");
    expect(hook).toContain("if (!sessionBrief || sessionBrief.source !== \"azure\") return null;");
  });

  it("labels Assessment as the Investigation assistant and passes brief source", () => {
    const lookupDetail = readSource("components/ide/lookup-detail.tsx");
    const intelBrief = readSource("components/indicators/indicator-intel-brief.tsx");
    expect(lookupDetail).not.toContain("LookupInstantAssessment");
    expect(lookupDetail).toContain("briefSource={briefSource}");
    expect(lookupDetail).toContain("Investigation assistant");
    expect(intelBrief).toContain("Investigation assistant");
    expect(intelBrief).toContain("formatAgentBriefProse");
  });

  it("asks the agent to end sentences with a period and speak the action itself", () => {
    expect(BRIEF_SYNTHESIZE_SYSTEM_PROMPT).toMatch(/End it with a period/);
    expect(BRIEF_SYNTHESIZE_SYSTEM_PROMPT).toMatch(/never write "the platform recommends"/);
    expect(BRIEF_SYNTHESIZE_SYSTEM_PROMPT).toMatch(/Every sentence, including the last, must end with a period/);
  });
});
