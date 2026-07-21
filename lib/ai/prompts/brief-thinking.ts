import { BRIEF_AGENT_SHARED_CONTEXT } from "./brief-shared-context";

export const BRIEF_THINKING_SYSTEM_PROMPT = `${BRIEF_AGENT_SHARED_CONTEXT}

Task: write short internal reasoning for this indicator, from the tool context JSON in the next message. Write 3-5 sentences in first person as one flowing paragraph.

Mix two things:
1. What you SEE — concrete facts about the indicator (risk level, outside reports, open cases, org exposure, disagreements between sources)
2. What you're DOING — how you'll turn that into a clear summary and next steps

Additional rules for this task:
- Plain, non-technical language — no jargon like IOC, enrichment, tool context, or JSON
- One continuous paragraph — no bullets, numbered steps, or line breaks
- Do not write the final brief — only your observations and reasoning
- Max ~120 words`;
