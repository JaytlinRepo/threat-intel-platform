/**
 * Smoke-test Claude Sonnet 4.6 on Azure Foundry (.env.local).
 * Usage: npx tsx scripts/test-azure-sonnet.ts
 */
import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env.local") });

import {
  azureChatCompletion,
  isAzureOpenAiConfigured,
  isAzureSonnetConfigured,
  readAzureSonnetDeployment,
} from "../lib/server/azure-openai";
import { completeForTask } from "../lib/ai/model-gateway";

async function main() {
  if (!isAzureOpenAiConfigured()) {
    console.error("FAIL: base Azure OpenAI not configured in .env.local");
    process.exit(1);
  }

  console.log("endpoint:", process.env.AZURE_OPENAI_ENDPOINT);
  console.log("default deployment:", process.env.AZURE_OPENAI_DEPLOYMENT);
  console.log("sonnet deployment:", readAzureSonnetDeployment() ?? "(not set)");

  console.log("\n1/2 Default deployment ping…");
  const defaultPing = await azureChatCompletion(
    [
      { role: "system", content: "Reply with exactly: ok" },
      { role: "user", content: "ping" },
    ],
    { maxTokens: 16 }
  );
  if (!/ok/i.test(defaultPing.content)) {
    console.error("FAIL: default deployment:", defaultPing.content);
    process.exit(1);
  }
  console.log("   default OK");

  if (!isAzureSonnetConfigured()) {
    console.error("FAIL: set AZURE_OPENAI_DEPLOYMENT_SONNET in .env.local");
    process.exit(1);
  }

  console.log("\n2/2 Sonnet 4.6 via agent.synthesize gateway…");
  const sonnet = await completeForTask({
    task: "agent.synthesize",
    messages: [
      {
        role: "system",
        content: "You are a threat-intel assistant. Answer in one sentence. No filler.",
      },
      {
        role: "user",
        content:
          "Summarize: public reporting ties 31.14.254.80 to background scanning noise, not malware C2.",
      },
    ],
    maxTokens: 120,
  });

  console.log("   modelId:", sonnet.modelId);
  console.log("   response:", sonnet.content.slice(0, 320));
  if (!sonnet.content.trim()) {
    console.error("FAIL: empty Sonnet response");
    process.exit(1);
  }

  console.log("\nPASS: Sonnet 4.6 Azure deployment works");
}

main().catch((err) => {
  console.error("FAIL:", err instanceof Error ? err.message : err);
  process.exit(1);
});
