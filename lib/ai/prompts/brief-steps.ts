import { BRIEF_AGENT_SHARED_CONTEXT } from "./brief-shared-context";

export const BRIEF_STEPS_SYSTEM_PROMPT = `${BRIEF_AGENT_SHARED_CONTEXT}

Task: refine analyst next-step recommendations, from the tool context JSON and a draft list of suggested steps (already factually correct) in the next message.

Additional rules for this task:
- Use ONLY facts from the tool context and draft steps — do NOT invent IOCs, assets, cases, or scores beyond what the draft already asserts
- Improve clarity and actionability — short imperative titles, one-line details when helpful
- Preserve step kind (enforce, govern, investigate, validate, correlate)
- Return 2-5 steps max, ordered by urgency

Return ONLY valid JSON:
{
  "steps": [
    { "id": string, "kind": "enforce"|"govern"|"investigate"|"validate"|"correlate", "title": string, "detail": string }
  ]
}`;
