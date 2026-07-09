/**
 * Turn assistant closing offers ("Want me to…?") into clickable follow-up chips.
 */

import type { AgentContextSuggestion } from "./context-suggestions";
import { formatSuggestionIocValue } from "./lookup-suggestions";

const OFFER_START_RE =
  /^(?:want me to|should i|would you like me to|would you like|would you prefer that i|would you prefer i)\s+/i;

const MAX_FOLLOW_UPS = 4;
const MAX_LABEL_LENGTH = 36;

function truncateLabel(text: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= MAX_LABEL_LENGTH) return cleaned;
  return `${cleaned.slice(0, MAX_LABEL_LENGTH - 1)}…`;
}

function isFollowUpOfferParagraph(text: string): boolean {
  const trimmed = text.trim();
  return OFFER_START_RE.test(trimmed) && trimmed.includes("?");
}

function extractOfferParagraphs(content: string): string[] {
  const paragraphs = content.trim().split(/\n\n+/);
  const offers: string[] = [];

  for (let index = paragraphs.length - 1; index >= 0; index -= 1) {
    const paragraph = paragraphs[index]!.trim();
    if (!isFollowUpOfferParagraph(paragraph)) {
      if (offers.length > 0) break;
      continue;
    }
    offers.unshift(paragraph);
    if (offers.length >= MAX_FOLLOW_UPS) break;
  }

  return offers;
}

function splitOfferAlternatives(offer: string): string[] {
  const compound = offer.match(
    /^(want me to\s+.+?)(?:\s+—\s+or\s+would you prefer\s+(?:that\s+)?i\s+)(.+)$/i
  );
  if (compound) {
    const first = compound[1]!.trim().endsWith("?") ? compound[1]!.trim() : `${compound[1]!.trim()}?`;
    const second = `Would you prefer I ${compound[2]!.trim()}`;
    return [first, second.endsWith("?") ? second : `${second}?`];
  }

  const simpleOr = offer.match(/^(want me to\s+.+?)\s+or\s+(.+?\?)$/i);
  if (simpleOr && (simpleOr[1]!.includes("**") || simpleOr[2]!.includes("**"))) {
    const firstBody = simpleOr[1]!.replace(/^want me to\s+/i, "").trim();
    const secondBody = simpleOr[2]!.replace(/\?$/, "").trim();
    return [`Want me to ${firstBody}?`, `Want me to ${secondBody}?`];
  }

  return [offer];
}

function promptForEntity(entity: string): string {
  if (/^T\d{4}(?:\.\d+)?$/i.test(entity)) return `explain ${entity}`;
  if (/^CVE-\d{4}-\d+$/i.test(entity)) return `what is ${entity}`;
  return `tell me about ${entity}`;
}

function expandOfferSuggestions(
  offer: string
): Array<{ label: string; prompt: string; idSlug: string }> {
  const alternatives = splitOfferAlternatives(offer);
  if (alternatives.length > 1) {
    return alternatives.map((alternative) => ({
      label: followUpLabel(alternative),
      prompt: followUpPrompt(alternative),
      idSlug: extractBoldLabels(alternative)[0] ?? alternative,
    }));
  }

  const bolds = extractBoldLabels(offer);
  if (bolds.length >= 2) {
    return bolds.map((entity) => ({
      label: formatChipEntity(entity),
      prompt: promptForEntity(entity),
      idSlug: entity,
    }));
  }

  return [
    {
      label: followUpLabel(offer),
      prompt: followUpPrompt(offer),
      idSlug: bolds[0] ?? offer,
    },
  ];
}

function extractBoldLabels(offer: string): string[] {
  const labels = [...offer.matchAll(/\*\*([^*]+)\*\*/g)].map((match) => match[1]!.trim());
  return [...new Set(labels)];
}

function followUpLabel(offer: string): string {
  const bolds = extractBoldLabels(offer);
  if (bolds.length === 1) {
    const verb = offer.match(/^want me to\s+([a-z]+)/i)?.[1]?.toLowerCase();
    if (verb === "run") return `Research ${formatChipEntity(bolds[0]!)}`;
    if (verb === "look") return `Look up ${formatChipEntity(bolds[0]!)}`;
    if (verb === "dig") return `Dig into ${formatChipEntity(bolds[0]!)}`;
    if (verb === "break") return `${formatChipEntity(bolds[0]!)} breakdown`;
    return formatChipEntity(bolds[0]!);
  }

  const stripped = offer
    .replace(OFFER_START_RE, "")
    .replace(/^would you prefer (?:that )?i\s+/i, "")
    .replace(/\*\*/g, "")
    .replace(/\?$/, "")
    .trim();
  return truncateLabel(stripped);
}

function formatChipEntity(value: string): string {
  if (/^[a-f0-9]{32,}$/i.test(value.trim())) {
    return formatSuggestionIocValue(value);
  }
  return truncateLabel(value);
}

function followUpPrompt(offer: string): string {
  return offer
    .trim()
    .replace(OFFER_START_RE, "")
    .replace(/^would you prefer (?:that )?i\s+/i, "")
    .replace(/\?$/, "")
    .trim();
}

function followUpId(index: number, slug: string): string {
  const normalized = slug
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 40);
  return `followup_${index}_${normalized || "offer"}`;
}

export function extractMessageFollowUpSuggestions(content: string): AgentContextSuggestion[] {
  const offers = extractOfferParagraphs(content);
  const suggestions: AgentContextSuggestion[] = [];
  const seen = new Set<string>();

  for (const offer of offers) {
    for (const row of expandOfferSuggestions(offer)) {
      if (!row.prompt || seen.has(row.prompt.toLowerCase())) continue;
      seen.add(row.prompt.toLowerCase());
      suggestions.push({
        id: followUpId(suggestions.length, row.idSlug),
        label: row.label,
        prompt: row.prompt,
      });
      if (suggestions.length >= MAX_FOLLOW_UPS) return suggestions;
    }
  }

  return suggestions;
}
