// Agent composer slash-commands. Each command expands to a natural-language
// prompt that the existing lookup-agent router already understands (CVE /
// malware / associations / compare) — so this is a discoverability + speed
// layer, not a new routing path.

export interface SlashCommand {
  name: string;
  /** Typed trigger, always lowercase, e.g. "/cve". */
  trigger: string;
  /** Hint shown after the trigger in the menu, e.g. "<cve-id>". */
  argHint: string;
  description: string;
  /**
   * Expand the args (text after the trigger) into a prompt for the agent, or
   * return null when required args are missing (so submit is held back).
   */
  expand: (args: string, activeIndicator?: string) => string | null;
}

export const AGENT_SLASH_COMMANDS: SlashCommand[] = [
  {
    name: "associations",
    trigger: "/associations",
    argHint: "[indicator]",
    description: "Related CVEs, malware families, and shared infrastructure",
    expand: (args, active) => {
      const target = args.trim() || active;
      return target
        ? `What is ${target} associated with? Include any related CVEs, malware families, and shared infrastructure.`
        : "What is this indicator associated with? Include any related CVEs, malware families, and shared infrastructure.";
    },
  },
  {
    name: "cve",
    trigger: "/cve",
    argHint: "<cve-id>",
    description: "Look up a CVE — severity, exploitation, linked indicators",
    expand: (args) => {
      const id = args.trim();
      return id
        ? `Tell me about ${id}: severity, exploitation status, and any indicators associated with it.`
        : null;
    },
  },
  {
    name: "compare",
    trigger: "/compare",
    argHint: "<a> <b>",
    description: "Compare two indicators' threat assessments",
    expand: (args) => {
      const parts = args.trim().split(/\s+/).filter(Boolean);
      return parts.length >= 2
        ? `Compare ${parts[0]} and ${parts[1]}: how do their threat assessments differ and what do they share?`
        : null;
    },
  },
];

/** Split "/cve CVE-2024-1" into { trigger:"/cve", args:"CVE-2024-1" }. */
export function parseSlashDraft(draft: string): { trigger: string; args: string } | null {
  if (!draft.startsWith("/")) return null;
  const match = draft.match(/^(\/\S*)\s*([\s\S]*)$/);
  if (!match) return null;
  return { trigger: match[1].toLowerCase(), args: match[2] };
}

/** Commands to show in the menu as the analyst types `/…`. */
export function matchSlashCommands(draft: string): SlashCommand[] {
  const parsed = parseSlashDraft(draft);
  if (!parsed) return [];
  const token = parsed.trigger;
  return AGENT_SLASH_COMMANDS.filter(
    (command) => command.trigger.startsWith(token) || token.startsWith(command.trigger)
  );
}

/** The exact command whose trigger the draft's first token equals, if any. */
export function resolveSlashCommand(draft: string): { command: SlashCommand; args: string } | null {
  const parsed = parseSlashDraft(draft);
  if (!parsed) return null;
  const command = AGENT_SLASH_COMMANDS.find((c) => c.trigger === parsed.trigger);
  return command ? { command, args: parsed.args } : null;
}

/**
 * Expand a completed slash draft to a prompt. Returns null when the draft is
 * not a known command, or the command is known but still missing required args.
 */
export function expandSlashDraft(draft: string, activeIndicator?: string): string | null {
  const resolved = resolveSlashCommand(draft);
  if (!resolved) return null;
  return resolved.command.expand(resolved.args, activeIndicator);
}
