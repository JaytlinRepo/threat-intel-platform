/**
 * Skills guide body (`/docs/skills`).
 */

import Link from "next/link";

export function LookupSkillsGuideSection() {
  return (
    <section id="skills" className="scroll-mt-28 space-y-10">
      <div className="space-y-3">
        <h2 className="text-[22px] font-medium tracking-tight text-foreground">Skills</h2>
        <p className="text-[15px] leading-relaxed text-foreground/75">
          Skills are short analyst playbooks the Investigation assistant can load when your question
          matches. They guide how the assistant researches — they never auto-block, push, or enforce
          actions. You review every recommendation.
        </p>
      </div>

      <div id="skills-manage" className="scroll-mt-28 space-y-3">
        <h3 className="text-[17px] font-medium text-foreground">Install and manage</h3>
        <ul className="space-y-2 text-[14px] leading-relaxed text-foreground/75">
          <li>
            Open <strong className="font-medium text-foreground">Account → Connections → Skills</strong>{" "}
            (or History ▾ → Skills in the Lookup workspace).
          </li>
          <li>
            Install from the catalog, or author a custom skill with a kebab-case name, when-to-use
            description, and markdown body.
          </li>
          <li>Enable or disable per skill. Disabled skills are never matched.</li>
        </ul>
      </div>

      <div id="skills-match" className="scroll-mt-28 space-y-3">
        <h3 className="text-[17px] font-medium text-foreground">How matching works</h3>
        <ul className="space-y-2 text-[14px] leading-relaxed text-foreground/75">
          <li>
            Type a slash name in the assistant (for example{" "}
            <code className="rounded bg-foreground/[0.06] dark:bg-black/40 px-1.5 py-0.5 font-mono text-[12px] text-foreground">
              /phishing-triage
            </code>
            ) to force that skill.
          </li>
          <li>
            Otherwise the assistant scores your question against each enabled skill&apos;s
            description and picks a match when the overlap is clear.
          </li>
          <li>
            A match loads the skill body into that turn only. It does not change inventory, cases, or
            connectors by itself.
          </li>
        </ul>
      </div>

      <div id="skills-limits" className="scroll-mt-28 space-y-3">
        <h3 className="text-[17px] font-medium text-foreground">What skills are not</h3>
        <ul className="space-y-2 text-[14px] leading-relaxed text-foreground/75">
          <li>Not visual playbooks or drag-and-drop automation.</li>
          <li>
            Not a substitute for looking up an indicator — enrich and score still come from Lookup.
          </li>
          <li>
            Not{" "}
            <Link href="/docs/mcp" className="underline hover:text-foreground">
              Remote MCP
            </Link>
            . Skills stay in your Lookup account; remote clients use MCP with a personal token.
          </li>
        </ul>
      </div>
    </section>
  );
}
