/**
 * LLM-planned tool loop — Sonnet (via a server-action planner) selects which
 * research tools to run and with what refined queries, results are fed back
 * once for a follow-up round, then the accumulated claims flow into the normal
 * bounded synthesis.
 *
 * The LLM only ever PLANS. Tool execution stays in the existing deterministic
 * tool implementations; unknown tool ids are ignored; parse failures return
 * null so the caller falls back to the code-planned path. Never throws.
 *
 * Intentionally does not import the model gateway — this module is pulled into
 * the client bundle via lookup-deliver / agent-provider. Planning hops to the
 * server through `planFn` (a server action).
 */

import type { AgentResearchRunContext } from "../research-tools/context";
import type {
  AgentResearchBundle,
  AgentResearchToolResult,
} from "../research-tools/types";
import { runCveLookupTool } from "../research-tools/cve-lookup";
import { runLookupSessionAnalyzeTool } from "../research-tools/lookup-session";
import { runAssociatedIocLookupTool } from "../research-tools/associated-ioc-lookup";
import {
  runMitreGroupLookupTool,
  runMitreTechniqueLookupTool,
} from "../research-tools/mitre-group-lookup";
import { runTenantCaseSearchTool } from "../research-tools/tenant-case-search";
import { runTenantDetectionStackHealthTool } from "../research-tools/tenant-detection-stack";
import { runTenantDispositionSearchTool } from "../research-tools/tenant-dispositions";
import { runTenantIndicatorGetTool } from "../research-tools/tenant-indicator";
import { runTenantSearchTool } from "../research-tools/tenant-search";
import { runTenantThreatGroupGetTool } from "../research-tools/tenant-threat-group";
import { augmentResearchBundle } from "../research-tools/augment-research-bundle";
import type { AgentToolStep, AgentWebCitation } from "../types";

/** Minimal chat shape — keep this file free of server-only Azure imports. */
export type PlannerChatMessage = { role: "system" | "user" | "assistant"; content: string };

/** A user-registered MCP tool the planner may choose; executed via runMcpTool. */
export type LoopMcpTool = {
  /** Planner-facing id, e.g. "mcp__<serverId>__<toolName>". */
  callId: string;
  serverId: string;
  serverName: string;
  toolName: string;
  description?: string;
};

export function buildMcpPlannerCallId(serverId: string, toolName: string): string {
  return `mcp__${serverId}__${toolName}`;
}

export type RunMcpToolFn = (input: {
  serverId: string;
  toolName: string;
  query: string;
}) => Promise<{
  ok: boolean;
  label?: string;
  claims?: Array<{ source: string; fact: string }>;
  citations?: AgentWebCitation[];
  message?: string;
}>;

const MAX_ROUNDS = 2;
const MAX_TOTAL_CALLS = 5;
const MAX_CALLS_PER_ROUND = 4;
// Caps citations fed back into the planner's next round and returned to the
// caller — an unbounded citation list bloats both the follow-up round's
// prompt and any downstream brief/attachment context built from the result.
const MAX_WEB_CITATIONS = 10;

function pushCitation(webCitations: AgentWebCitation[], citation: AgentWebCitation): void {
  if (webCitations.length >= MAX_WEB_CITATIONS) return;
  if (webCitations.some((row) => row.url === citation.url)) return;
  webCitations.push(citation);
}

export interface LlmToolLoopInput {
  question: string;
  researchContext: AgentResearchRunContext;
  webSearch: (query: string) => Promise<{
    ok: boolean;
    message?: string;
    citations?: AgentWebCitation[];
  }>;
  newToolStepId: () => string;
  /**
   * Planner. In-app this is a server action (Sonnet). Required — without it the
   * loop returns null so the caller falls back to the deterministic path.
   * Returning null from the planner means "unavailable".
   */
  planFn: (messages: PlannerChatMessage[]) => Promise<string | null>;
  /** User-registered MCP tools the planner may choose. */
  mcpTools?: LoopMcpTool[];
  /** Executes an MCP tool call server-side (secrets, external fetch). */
  runMcpTool?: RunMcpToolFn;
  /** Matched Skills playbook text — guides tool selection; never enforces. */
  skillGuidance?: string;
}

export interface LlmToolLoopResult {
  bundle: AgentResearchBundle;
  webCitations: AgentWebCitation[];
  toolSteps: AgentToolStep[];
  goal?: string;
}

type PlannerToolDef = {
  id: string;
  description: string;
  queryHint: string;
  available: (ctx: AgentResearchRunContext) => boolean;
};

const PLANNER_TOOLS: PlannerToolDef[] = [
  {
    id: "tenant_search",
    description:
      "Search the tenant's own indicator inventory with facets (actor, activity, type, score, recency).",
    queryHint: "search phrase, e.g. 'indicators tagged apt29' or 'high score c2 IPs last week'",
    available: (ctx) => Boolean(ctx.tenant) && ctx.surface !== "analyst_ide",
  },
  {
    id: "tenant_indicator",
    description: "Pull the tenant record for one specific indicator value (score, state, evidence).",
    queryHint: "the exact indicator value, e.g. '185.220.101.42'",
    available: (ctx) => Boolean(ctx.tenant) && ctx.surface !== "analyst_ide",
  },
  {
    id: "tenant_threat_group",
    description: "Tenant-tracked threat group record — campaigns and linked indicator counts.",
    queryHint: "actor name, e.g. 'APT29'",
    available: (ctx) => Boolean(ctx.tenant),
  },
  {
    id: "tenant_case_search",
    description: "Search open/closed investigation cases in the tenant.",
    queryHint: "case topic, e.g. 'phishing wave'",
    available: (ctx) => Boolean(ctx.tenant) && ctx.surface !== "analyst_ide",
  },
  {
    id: "tenant_disposition_search",
    description:
      "Closed-loop dispositions and bypass causes in this tenant (blocked, bypassed, false positive).",
    queryHint: "e.g. 'bypassed last 7 days' or 'false positives'",
    available: (ctx) => Boolean(ctx.tenant) && ctx.surface !== "analyst_ide",
  },
  {
    id: "tenant_detection_stack_health",
    description:
      "Read-only detection-stack connector health (status, last sync, errors) — never credentials.",
    queryHint: "e.g. 'which connectors are degraded'",
    available: (ctx) => Boolean(ctx.tenant) && ctx.surface !== "analyst_ide",
  },
  {
    id: "mitre_group_lookup",
    description: "MITRE ATT&CK reference profile for a threat group (aliases, techniques, motivation).",
    queryHint: "actor name, e.g. 'Volt Typhoon'",
    available: () => true,
  },
  {
    id: "mitre_technique_lookup",
    description: "MITRE ATT&CK technique reference (id, tactic, mitigations).",
    queryHint: "technique id or topic, e.g. 'T1566' or 'spearphishing'",
    available: () => true,
  },
  {
    id: "cve_lookup",
    description: "CVE reference from platform vulnerability feeds (severity, KEV, summary).",
    queryHint: "the CVE id, e.g. 'CVE-2024-3400'",
    available: () => true,
  },
  {
    id: "associated_ioc_lookup",
    description:
      "List IOCs associated with the focused indicator via vendor passive DNS / co-occurrence, plus tenant-graph peers on the platform.",
    queryHint: "leave empty — uses the open lookup or focused tenant indicator",
    available: (ctx) =>
      Boolean(ctx.lookupSession) ||
      (ctx.surface !== "analyst_ide" && Boolean(ctx.tenant)),
  },
  {
    id: "lookup_session_analyze",
    description: "Analyze the open lookup session — score, vendor claims, evidence.",
    queryHint: "leave empty — uses the open session",
    available: (ctx) => Boolean(ctx.lookupSession),
  },
  {
    id: "web_search",
    description:
      "Open-web search for external advisories, vendor write-ups, and news (returns citations).",
    queryHint: "concise search phrase, e.g. 'APT29 2026 campaign advisory'",
    available: () => true,
  },
];

type PlannedCall = { tool: string; query?: string };

function parsePlannerJson(raw: string): { calls: PlannedCall[]; goal?: string; done?: boolean } | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    const parsed = JSON.parse(cleaned) as {
      calls?: unknown;
      goal?: unknown;
      done?: unknown;
    };
    const calls = Array.isArray(parsed.calls)
      ? parsed.calls
          .filter(
            (row): row is { tool: string; query?: string } =>
              typeof row === "object" &&
              row !== null &&
              typeof (row as { tool?: unknown }).tool === "string"
          )
          .map((row) => ({
            tool: row.tool,
            query: typeof row.query === "string" ? row.query.slice(0, 200) : undefined,
          }))
      : [];
    return {
      calls,
      goal: typeof parsed.goal === "string" ? parsed.goal : undefined,
      done: parsed.done === true,
    };
  } catch {
    return null;
  }
}

/** Phrase the LLM's refined query so each tool's intent gate accepts it. */
function executePlannedCall(
  call: PlannedCall,
  ctx: AgentResearchRunContext
): AgentResearchToolResult | null {
  const query = call.query?.trim() || ctx.question;
  const withQuestion = (question: string): AgentResearchRunContext => ({
    ...ctx,
    question,
  });

  switch (call.tool) {
    case "tenant_search":
      return runTenantSearchTool(withQuestion(`search indicators matching ${query}`));
    case "tenant_indicator":
      return runTenantIndicatorGetTool(withQuestion(`details on indicator ${query}`));
    case "tenant_threat_group":
      return runTenantThreatGroupGetTool(withQuestion(`${query} threat actor`));
    case "tenant_case_search":
      return runTenantCaseSearchTool(withQuestion(`cases about ${query}`));
    case "tenant_disposition_search":
      return runTenantDispositionSearchTool(withQuestion(query));
    case "tenant_detection_stack_health":
      return runTenantDetectionStackHealthTool(withQuestion(query));
    case "mitre_group_lookup":
      return runMitreGroupLookupTool(`${query} threat actor`, null);
    case "mitre_technique_lookup":
      return runMitreTechniqueLookupTool(query);
    case "cve_lookup":
      return runCveLookupTool(query);
    case "lookup_session_analyze":
      return ctx.lookupSession
        ? runLookupSessionAnalyzeTool(ctx.lookupSession, ctx.question)
        : null;
    case "associated_ioc_lookup":
      return runAssociatedIocLookupTool(ctx);
    default:
      return null;
  }
}

function plannerSystemPrompt(tools: PlannerToolDef[]): string {
  const catalog = tools
    .map((tool) => `- ${tool.id}: ${tool.description} (query: ${tool.queryHint})`)
    .join("\n");
  const hasMcp = tools.some((tool) => tool.id.startsWith("mcp__"));
  const mcpRule = hasMcp
    ? `\n- The analyst connected external MCP tools (the "External tool via <name>" entries). When the question names one of those tools/servers, or clearly matches its stated purpose, you MUST pick that tool instead of web_search.`
    : "";
  return `You plan tool calls for a CTI research assistant inside a threat-intelligence platform.

Available tools:
${catalog}

Rules:
- Choose 1-${MAX_CALLS_PER_ROUND} tools that together answer the analyst's question. Fewer, well-targeted calls beat many.
- "our / we / my" questions are about tenant data — prefer tenant_* tools first.
- "associated / related / linked indicators" on an open lookup or focused tenant indicator → associated_ioc_lookup first, then web_search for public reporting.
- Technique IDs (T#### or T####.###) → mitre_technique_lookup first; add web_search only for recent reporting or procedure examples.
- web_search is for external advisories, vendor reporting, or news the platform can't know.${mcpRule}
- query is a short retrieval phrase (an actor name, IOC value, CVE id, or 3-6 word search) — never the analyst's full sentence.
- Respond with JSON only: {"goal":"one line","calls":[{"tool":"tenant_search","query":"..."}]}`;
}

function resultsDigest(
  executed: AgentResearchToolResult[],
  webCitations: AgentWebCitation[]
): string {
  const lines = executed.map((tool) => {
    const first = tool.claims
      .slice(0, 2)
      .map((claim) => claim.fact.replace(/\*\*/g, "").slice(0, 140))
      .join(" | ");
    return `- ${tool.label} (${tool.claims.length} facts)${first ? `: ${first}` : ": no results"}`;
  });
  if (webCitations.length > 0) {
    lines.push(`- Web search: ${webCitations.length} citations found`);
  }
  return lines.join("\n");
}

/** True when the LLM tool loop is not explicitly disabled. */
export function isLlmToolLoopAvailable(): boolean {
  return process.env.AGENT_LLM_TOOL_LOOP !== "0";
}

export async function runLlmToolLoop(
  input: LlmToolLoopInput
): Promise<LlmToolLoopResult | null> {
  if (!isLlmToolLoopAvailable()) return null;

  const ctx = input.researchContext;
  const mcpTools = input.runMcpTool ? input.mcpTools ?? [] : [];
  const mcpDefs: PlannerToolDef[] = mcpTools.map((t) => ({
    id: t.callId,
    // Tool descriptions come from the external server and are untrusted — cap
    // length so a hostile description can't flood the planner prompt.
    description: `External tool via ${t.serverName}${
      t.description ? ` — ${t.description.slice(0, 200)}` : ""
    }`,
    queryHint: "the input for this tool (an IOC value, name, or short phrase)",
    available: () => true,
  }));
  const tools = [...PLANNER_TOOLS.filter((tool) => tool.available(ctx)), ...mcpDefs];
  const plan = input.planFn;

  const contextLine = ctx.pageContext?.narrative
    ? `Page context: ${ctx.pageContext.narrative.replace(/\*\*/g, "")}`
    : `Surface: ${ctx.surface}`;

  const executed: AgentResearchToolResult[] = [];
  const webCitations: AgentWebCitation[] = [];
  const toolSteps: AgentToolStep[] = [];
  const seenCalls = new Set<string>();
  let goal: string | undefined;
  let totalCalls = 0;

  try {
    for (let round = 1; round <= MAX_ROUNDS; round += 1) {
      const skillBlock =
        round === 1 && input.skillGuidance?.trim()
          ? `\n\nSkill playbook (follow when planning tools):\n${input.skillGuidance.trim()}`
          : "";
      const userContent =
        round === 1
          ? `${contextLine}\n\nAnalyst question: ${input.question}${skillBlock}`
          : `Results so far:\n${resultsDigest(executed, webCitations)}\n\nIf these answer the question, respond {"done":true}. Otherwise request up to 2 more calls (e.g. a refined web_search): {"calls":[...]}`;

      const raw = await plan([
        { role: "system", content: plannerSystemPrompt(tools) },
        { role: "user", content: userContent },
      ]);
      // null → planner unavailable (server model not configured). Bail so the
      // caller falls back to the deterministic planner.
      if (raw == null) return round === 1 ? null : finish();
      const parsed = parsePlannerJson(raw);
      if (!parsed) return round === 1 ? null : finish();
      if (round === 1 && parsed.calls.length === 0) return null;
      if (parsed.done || parsed.calls.length === 0) return finish();
      goal = goal ?? parsed.goal;

      const roundCalls = parsed.calls
        .filter((call) => tools.some((tool) => tool.id === call.tool))
        .slice(0, MAX_CALLS_PER_ROUND);

      for (const call of roundCalls) {
        if (totalCalls >= MAX_TOTAL_CALLS) break;
        const key = `${call.tool}:${(call.query ?? "").toLowerCase()}`;
        if (seenCalls.has(key)) continue;
        seenCalls.add(key);
        totalCalls += 1;

        if (call.tool === "web_search") {
          const query = call.query?.trim() || input.question;
          toolSteps.push({
            id: input.newToolStepId(),
            label: "Web search",
            detail: query,
          });
          try {
            const result = await input.webSearch(query);
            if (result.ok && result.citations) {
              for (const citation of result.citations) {
                pushCitation(webCitations, citation);
              }
            }
          } catch {
            // web failure is non-fatal — research claims still deliver
          }
          continue;
        }

        const mcpTool = mcpTools.find((t) => t.callId === call.tool);
        if (mcpTool && input.runMcpTool) {
          const query = call.query?.trim() || input.question;
          toolSteps.push({
            id: input.newToolStepId(),
            label: `${mcpTool.serverName} · ${mcpTool.toolName}`,
            detail: query,
            external: true,
          });
          try {
            const res = await input.runMcpTool({
              serverId: mcpTool.serverId,
              toolName: mcpTool.toolName,
              query,
            });
            if (res.ok && res.claims && res.claims.length > 0) {
              executed.push({
                toolId: call.tool,
                label: res.label ?? `${mcpTool.serverName} · ${mcpTool.toolName}`,
                detail: query,
                claims: res.claims.map((c, i) => ({
                  id: `${call.tool}_${i}`,
                  source: c.source,
                  fact: c.fact,
                })),
                citations: res.citations,
              });
              for (const citation of res.citations ?? []) {
                pushCitation(webCitations, citation);
              }
            }
          } catch {
            // external tool failure is non-fatal — other research still delivers
          }
          continue;
        }

        const result = executePlannedCall(call, ctx);
        if (result) {
          executed.push(result);
          toolSteps.push({
            id: input.newToolStepId(),
            label: result.label,
            detail: result.detail,
          });
        }
      }

      if (totalCalls >= MAX_TOTAL_CALLS) break;
    }
  } catch {
    // Planner/gateway failure — only fall back when nothing ran yet.
    if (executed.length === 0 && webCitations.length === 0) return null;
  }

  return finish();

  function finish(): LlmToolLoopResult | null {
    const baseBundle: AgentResearchBundle = {
      tools: executed,
      claims: executed.flatMap((tool) => tool.claims),
    };
    const bundle = augmentResearchBundle(input.question, baseBundle, ctx);
    for (const tool of bundle.tools) {
      if (executed.some((row) => row.toolId === tool.toolId)) continue;
      toolSteps.push({
        id: input.newToolStepId(),
        label: tool.label,
        detail: tool.detail,
      });
    }
    if (bundle.tools.length === 0 && webCitations.length === 0) return null;
    return {
      bundle,
      webCitations,
      toolSteps,
      goal,
    };
  }
}
