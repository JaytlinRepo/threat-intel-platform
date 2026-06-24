// Reasoning trace for intel synthesis — plain language observations + process, one flowing paragraph.

import type { IndicatorBriefToolContext } from "./indicator-brief-types";
import type { IndicatorIntelProfile } from "./indicator-intel-profile";

export type ThinkingPhase = "vendor_wait" | "synthesis";

const HOLDING_LINES = [
  "Still putting the pieces together…",
  "One moment — I want to make sure nothing important gets missed.",
  "Almost there. Finishing the summary now.",
  "Checking one more time that the story holds together.",
];

function activityLabel(activityClass: string): string {
  switch (activityClass) {
    case "c2":
      return "command-and-control activity";
    case "phishing_infrastructure":
      return "phishing-related activity";
    case "scanning":
      return "scanning activity";
    default:
      return activityClass.replace(/_/g, " ");
  }
}

function indicatorNoun(type: string): string {
  switch (type) {
    case "ip":
      return "IP address";
    case "domain":
      return "domain";
    case "url":
      return "URL";
    case "hash_sha256":
    case "hash_md5":
      return "file hash";
    case "email":
      return "email address";
    default:
      return "indicator";
  }
}

function indefiniteArticle(noun: string): string {
  return /^[aeiou]/i.test(noun.trim()) ? "an" : "a";
}

function plainScoreObservation(verdictLine: string): string | null {
  const match = verdictLine.match(/Score\s+(\d+)\s*\/\s*(\d+)/i);
  if (!match) return null;
  const score = Number(match[1]);
  const max = Number(match[2]);
  const ratio = score / max;
  if (ratio >= 0.8) {
    return `The risk score looks quite high — about ${score} out of ${max}.`;
  }
  if (ratio >= 0.5) {
    return `The risk score sits in a concerning range — about ${score} out of ${max}.`;
  }
  if (ratio >= 0.35) {
    return `The risk score is moderate right now — about ${score} out of ${max}.`;
  }
  return `The risk score is relatively low — about ${score} out of ${max}.`;
}

function asObservationSentence(prefix: string, text: string): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";
  const lower = trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
  return `${prefix}${lower.endsWith(".") ? lower : `${lower}.`}`;
}

function observationBeatsFromContext(ctx: IndicatorBriefToolContext): string[] {
  const { indicator, platform } = ctx;
  const beats: string[] = [];

  const scoreObs = plainScoreObservation(platform.verdictLine);
  if (scoreObs) beats.push(`I'm seeing that ${scoreObs.charAt(0).toLowerCase()}${scoreObs.slice(1)}`);

  const summary = platform.narrativeSummary.trim();
  if (summary) {
    beats.push(asObservationSentence("We already have this described as ", summary));
  }

  if (indicator.internalObservation) {
    beats.push("I'm also seeing that this was observed in our own network — not just in a third-party feed.");
  }

  if (indicator.tags.length > 0) {
    const tags = indicator.tags.slice(0, 4).join(", ");
    beats.push(`It's tagged with ${tags}.`);
  }

  for (const fact of ctx.externalToolFacts.slice(0, 3)) {
    beats.push(asObservationSentence("Outside reports show ", fact));
  }

  for (const link of platform.platformLinks.slice(0, 2)) {
    const detail = link.detail ? ` — ${link.detail}` : "";
    beats.push(`In our platform it's tied to ${link.label}${detail}.`);
  }

  const w = platform.workflow;
  if (w?.openCaseCount) {
    beats.push(
      w.openCaseCount === 1
        ? "I can see one open investigation already linked to it."
        : `I can see ${w.openCaseCount} open investigations already linked to it.`
    );
  }

  if (w?.matchedIrCount) {
    beats.push(
      w.matchedIrCount === 1
        ? "It matches an intelligence requirement we're actively tracking."
        : `It matches ${w.matchedIrCount} intelligence requirements we're actively tracking.`
    );
  }

  if (w?.memberClusterCount) {
    beats.push(
      w.memberClusterCount === 1
        ? "It's part of a cluster of related indicators we've grouped together."
        : `It's part of ${w.memberClusterCount} clusters of related indicators.`
    );
  }

  if (w?.discoveredAssociationCount) {
    beats.push(
      `I'm seeing ${w.discoveredAssociationCount} emergent association${w.discoveredAssociationCount === 1 ? "" : "s"} from vendor-shaped evidence.`
    );
  }

  if (w?.relatedIndicatorCount) {
    beats.push(
      `There are ${w.relatedIndicatorCount} related indicator${w.relatedIndicatorCount === 1 ? "" : "s"} worth keeping in view.`
    );
  }

  if (platform.orgExposure) {
    beats.push(asObservationSentence("For our organization, ", platform.orgExposure));
  }

  const agreement = platform.sourceAgreement;
  if (agreement && agreement.total > 0) {
    if (agreement.contradicting > 0) {
      beats.push(
        `${agreement.supporting} source${agreement.supporting === 1 ? "" : "s"} treat this as a threat, but ${agreement.contradicting} disagree — I'll call that tension out.`
      );
    } else if (agreement.supporting > 0) {
      beats.push(
        `${agreement.supporting} independent source${agreement.supporting === 1 ? "" : "s"} currently support treating this as a threat.`
      );
    }
  }

  const topReason = platform.scoreReasoning.find((r) => r.trim().length > 0);
  if (topReason) {
    beats.push(asObservationSentence("A key factor in the score is that ", topReason));
  }

  const mitre = ctx.agentTools?.mitre.techniques ?? [];
  if (mitre.length > 0) {
    const preview = mitre
      .slice(0, 2)
      .map((t) => `${t.id} (${t.name})`)
      .join(" and ");
    beats.push(
      mitre.length === 1
        ? `It's mapped to MITRE ATT&CK technique ${preview}.`
        : `It's mapped to MITRE ATT&CK techniques including ${preview}.`
    );
  }

  const docs = ctx.agentTools?.documents;
  if (docs?.analystDescription) {
    beats.push(asObservationSentence("Our analyst description says ", docs.analystDescription));
  }
  if (docs?.evidenceNotes?.length) {
    const note = docs.evidenceNotes[0]!;
    beats.push(
      asObservationSentence(
        `I'm also reviewing ${note.claimType} evidence from ${note.sourceName}: `,
        note.summary
      )
    );
  }

  return beats;
}

function observationBeatsFromProfile(profile: IndicatorIntelProfile): string[] {
  const beats: string[] = [];

  const summary = profile.assessment.summary.trim();
  if (summary) {
    beats.push(asObservationSentence("From what we already have on file: ", summary));
  }

  const verdictObs = plainScoreObservation(profile.assessment.verdictLine);
  if (verdictObs) {
    beats.push(`Right now ${verdictObs.charAt(0).toLowerCase()}${verdictObs.slice(1)}`);
  }

  for (const bullet of profile.external.bullets.slice(0, 2)) {
    beats.push(asObservationSentence("I can already see that ", bullet));
  }

  for (const line of profile.unifiedBullets.slice(0, 1)) {
    if (!profile.external.bullets.includes(line)) {
      beats.push(asObservationSentence("Another data point: ", line));
    }
  }

  return beats;
}

/** Opening line for vendor enrichment wait. */
export function buildVendorWaitThinkingTrace(profile: IndicatorIntelProfile): string {
  const links = profile.external.sourceLinks;
  if (links.length > 0) {
    const names = links
      .slice(0, 3)
      .map((l) => l.name)
      .join(" and ");
    return `I'm checking ${names} for anything useful on this indicator. I'll wait for those results before I write up what it means for you.`;
  }
  return `I'm still pulling in outside threat data. Once that arrives, I'll explain what it means in plain terms.`;
}

/** Beat sequence — appended over time while synthesis runs. */
export function buildThinkingBeatSequence(input: {
  phase: ThinkingPhase;
  ctx?: IndicatorBriefToolContext | null;
  profile?: IndicatorIntelProfile | null;
  azureConfigured?: boolean;
}): string[] {
  const { phase, ctx, profile, azureConfigured } = input;

  if (phase === "vendor_wait" && profile) {
    const beats: string[] = [buildVendorWaitThinkingTrace(profile)];
    beats.push(...observationBeatsFromProfile(profile));
    const names = profile.external.sourceLinks.map((l) => l.name).slice(0, 2).join(" and ");
    if (names) {
      beats.push(`Still waiting on ${names} — I won't guess when we can use real reports.`);
    }
    beats.push(
      "While that finishes, I'm lining up what we already know with whatever comes back from outside."
    );
    beats.push("Shouldn't be much longer before I can start the write-up.");
    return beats;
  }

  if (!ctx) {
    return ["Reviewing this indicator and preparing a summary for you."];
  }

  const { indicator, platform } = ctx;
  const noun = indicatorNoun(indicator.type);
  const activity = activityLabel(indicator.activityClass);
  const rec = platform.recommendation;
  const beats: string[] = [];

  beats.push(
    `Looking at ${indicator.value} — ${indefiniteArticle(noun)} ${noun} associated with ${activity}. I'll pull together what we know and what to do about it.`
  );

  beats.push(...observationBeatsFromContext(ctx));

  beats.push(
    `Based on what I'm seeing, the recommendation is to ${rec.actionLabel.toLowerCase()} (${rec.confidencePct}% confidence) — I'll explain that clearly in the brief.`
  );

  if (azureConfigured) {
    beats.push("Now I'm turning these facts into a short summary and tightening the suggested next steps.");
  } else {
    beats.push("Now I'm turning these facts into a short summary and practical next steps.");
  }

  beats.push("Finishing up — the write-up should appear in just a moment.");

  return beats;
}

export function nextHoldingLine(previous: string): string {
  const options = HOLDING_LINES.filter((line) => line !== previous);
  return options[Math.floor(Math.random() * options.length)] ?? HOLDING_LINES[0]!;
}

export function buildSynthesisThinkingTrace(
  ctx: IndicatorBriefToolContext,
  opts?: { azureConfigured?: boolean }
): string {
  const beats = buildThinkingBeatSequence({
    phase: "synthesis",
    ctx,
    azureConfigured: opts?.azureConfigured,
  });
  return beats.slice(0, 2).join(" ");
}

export function formatThoughtDuration(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  return seconds === 1 ? "Thought for 1s" : `Thought for ${seconds}s`;
}

/** Minimum time thinking UI stays visible before a freshly generated brief appears. */
export const INDICATOR_BRIEF_MIN_THINKING_MS = 2800;

export function computeThinkingRevealDelay(
  elapsedMs: number,
  minVisibleMs = INDICATOR_BRIEF_MIN_THINKING_MS
): number {
  return Math.max(0, minVisibleMs - elapsedMs);
}
