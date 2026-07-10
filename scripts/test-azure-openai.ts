/**
 * Smoke-test Azure OpenAI credentials from .env.local.
 * Usage: npx tsx scripts/test-azure-openai.ts
 */
import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env.local") });

import { azureChatCompletion, isAzureOpenAiConfigured } from "../lib/server/azure-openai";
import { interpretNaturalLanguageWithAzure } from "../lib/search-interpret-llm";
import { assessNarrativeWithAzure } from "../lib/coach-llm";
import { makeThreatGroup } from "../tests/fixtures";

async function main() {
  if (!isAzureOpenAiConfigured()) {
    console.error("FAIL: Azure OpenAI env vars missing in .env.local");
    process.exit(1);
  }

  console.log("endpoint:", process.env.AZURE_OPENAI_ENDPOINT);
  console.log("deployment:", process.env.AZURE_OPENAI_DEPLOYMENT);
  console.log("1/2 Ping responses API…");
  const pong = await azureChatCompletion(
    [
      { role: "system", content: "Reply with exactly: ok" },
      { role: "user", content: "ping" },
    ],
    { maxTokens: 16 }
  );
  if (!/ok/i.test(pong.content)) {
    console.error("FAIL: unexpected ping response:", pong.content);
    process.exit(1);
  }
  console.log("   responses API OK");

  console.log("2/2 NL search interpret…");
  const interpreted = await interpretNaturalLanguageWithAzure(
    "xyzzy frobnitz c2 in our network last week scores above 900"
  );
  if (!interpreted) {
    console.error("FAIL: interpretNaturalLanguageWithAzure returned null");
    process.exit(1);
  }
  console.log("   interpreted query:", JSON.stringify(interpreted.query, null, 2));

  console.log("3/3 Submission coach…");
  const coached = await assessNarrativeWithAzure(
    "Sentinel KQL alert flagged C2 beaconing from a finance workstation. Matches APT29 infrastructure; unusual for this host.",
    [makeThreatGroup({ id: "tg-apt29", canonicalName: "APT29", aliases: ["Cozy Bear"] })]
  );
  if (!coached) {
    console.error("FAIL: assessNarrativeWithAzure returned null");
    process.exit(1);
  }
  console.log("   coach score:", coached.score, "coverage:", coached.coverage.filter((c) => c.addressed).length);
  console.log("PASS: Azure OpenAI credentials work");
}

main().catch((err) => {
  console.error("FAIL:", err instanceof Error ? err.message : err);
  process.exit(1);
});
