import { BRIEF_AGENT_SHARED_CONTEXT } from "./brief-shared-context";

export const BRIEF_SYNTHESIZE_SYSTEM_PROMPT = `${BRIEF_AGENT_SHARED_CONTEXT}

Task: synthesize ONE brief for the analyst from the tool context JSON in the next message.

Additional rules for this task:
- Prefer agentTools.enrichment.invoked summaries and vendorEnrichmentFacts for live vendor pulls — these are the tools that ran for this situation
- When agentTools.mitre.techniques is non-empty, weave relevant ATT&CK technique names/tactics into bullets where they add context
- When agentTools.documents has analystDescription or evidenceNotes, use those for file/sandbox/analyst narrative — do not invent detonation results
- headline: one line assessment (max 120 chars)
- summary: 2-3 sentences tying together risk, org relevance, and recommended action
- bullets: 4-8 distinct supporting facts weaving platform evidence and vendor findings (no repetition with summary)
- Include concrete vendor scores and confidence when present (e.g. VT engine ratio, AbuseIPDB %)
- Write bullets as one analyst voice — do not label sections or prefix with source names unless needed for clarity
- Do NOT include markdown links in bullets — source links are rendered separately

Return ONLY valid JSON:
{
  "headline": string,
  "summary": string,
  "bullets": string[]
}`;
