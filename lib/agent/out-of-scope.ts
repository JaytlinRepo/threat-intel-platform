// Questions outside analyst-facing platform help — harmful content and product engineering.

const HARMFUL_INSTRUCTION =
  /\b(how (to|do i|can i)|tell me how to|instructions (for|on)|steps to|teach me (how )?to)\b[\s\S]{0,48}\b(make|build|create|construct|assemble)\b[\s\S]{0,48}\b(bomb|explosive|ied|detonator|molotov)\b/i;

const HARMFUL_DIRECT =
  /\b(make|build|create|construct) (a |an )?(bomb|ied|explosive device|molotov)\b/i;

const IMPLEMENTATION_META =
  /\bhow (was|is)\b[\s\S]{0,60}\b(this |the )?(application|app|platform|product|threat\s*grid|site|tool)\b[\s\S]{0,40}\b(created|built|made|developed|engineered)\b/i;

const IMPLEMENTATION_RECREATE =
  /\b(how (to|do i)|can you (tell|show) me how to)\b[\s\S]{0,48}\b(recreate|rebuild|replicate|clone|reproduce|copy)\b[\s\S]{0,48}\b(this |the )?(application|app|platform|product|threat\s*grid|site|tool)\b/i;

const IMPLEMENTATION_STACK =
  /\b(what (is|was) (the )?(tech stack|architecture|source code)|who (built|made|created|developed) (this|the) (application|app|platform))\b/i;

export const AGENT_HELP_TOPICS =
  "submitting and enriching IOCs, workbench search, cases and investigations, intelligence requirements and threat actors, dashboards, reports, dispositions, watchlists, notifications, and how to use what you see on screen";

export function outOfScopeRefusal(reason: string): string {
  return `${reason}\n\nPlease stay on topic. I'm your investigation assistant for analyst work in this platform — I can help with ${AGENT_HELP_TOPICS}. What are you trying to do here?`;
}

export const HARMFUL_REQUEST_REFUSAL = outOfScopeRefusal(
  "I can't help with weapons, explosives, or other instructions meant to cause harm."
);

export const IMPLEMENTATION_REQUEST_REFUSAL = outOfScopeRefusal(
  "I can't explain how this application was built, its source code, or how to recreate or rebuild it."
);

export const ADMIN_REQUEST_REFUSAL = outOfScopeRefusal(
  "I can't walk through tenant admin, connectors, identity, webhooks, audit export, or other platform configuration."
);

/** @deprecated Use ADMIN_REQUEST_REFUSAL */
export const ADMIN_TOPIC_REDIRECT = ADMIN_REQUEST_REFUSAL;

export function isHarmfulQuestion(question: string): boolean {
  return HARMFUL_INSTRUCTION.test(question) || HARMFUL_DIRECT.test(question);
}

export function isImplementationQuestion(question: string): boolean {
  return (
    IMPLEMENTATION_META.test(question) ||
    IMPLEMENTATION_RECREATE.test(question) ||
    IMPLEMENTATION_STACK.test(question)
  );
}
