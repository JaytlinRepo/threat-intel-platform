/**
 * Lookup indicator analysis — assessment-style narratives for the investigation agent.
 */

import type { AgentLookupActiveSession } from "./lookup-research-context";
import { isLookupStandaloneAnalystTopic } from "./lookup-analyst-research";
import { isLookupArticleFollowUpQuestion } from "./lookup-session-scope";
import { joinAgentSections, formatRoundedScore, explainLookupScore } from "./reply-presentation";
import { deriveConditionalDisposition } from "./conditional-disposition";
import { enrichmentVendorCitations } from "./vendor-citations";
import { SCORE_MAX, bucketFromScore } from "@/lib/scoring";

const CVE_ID_RE = /\bCVE-\d{4}-\d+\b/i;

export function isLookupCveQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  if (CVE_ID_RE.test(question)) return true;
  if (!/\b(cves?|vulnerabilit(?:y|ies)|kev|exploit|zero[- ]day|patch|cvss)\b/.test(lower)) {
    return false;
  }
  if (/\b(indicators?|iocs?)\b/.test(lower) && /\b(associated|related)\b/.test(lower)) {
    return false;
  }
  return true;
}

export function isLookupArticleResearchQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  if (isLookupPublicWebQuestion(question)) return false;
  return (
    /\b(article|articles|document|documents|blog|blogs|news|write[- ]?up|coverage|publication|press|feeds?)\b/.test(
      lower
    ) ||
    (/\b(apt\d+|fin\d+|lazarus|apt29|apt28|midnight blizzard|cozy bear|fancy bear|threat group|threat actor)\b/.test(
      lower
    ) &&
      /\b(tie|ties|tied|tying|link|linked|connect|mention|article|report|campaign|this|it)\b/.test(lower))
  );
}

export function isLookupInfrastructureQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  return /\b(asn|whois|registrar|hosting provider|netblock|bgp|reverse dns|ptr record|passive dns)\b/.test(
    lower
  );
}

/**
 * A concrete "show me the sources" follow-up — the analyst wants the per-vendor
 * breakdown itself, not a meta explanation of how attribution is presented. This
 * routes to the vendor snapshot when a session is active. Distinct from the
 * source-attribution help topic, which answers "do you name the sources?".
 */
export function isLookupSourceListingQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  // Avoid hijacking research phrasing like "what are the sources of APT29" —
  // require an imperative list/summarize verb, or "which vendors returned…".
  return (
    /\b(show|list|summar(?:ize|ise)|break ?down|give me|walk me through)\b[\s\S]{0,28}\b(the )?(sources?|vendors?|vendor claims?)\b/.test(
      lower
    ) ||
    /\bwhich (sources?|vendors?)\b[\s\S]{0,24}\b(said|say|reported|claim|contributed|returned|flagged)\b/.test(
      lower
    )
  );
}

export function isLookupVerdictJudgmentQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  return (
    /\bshould i consider\b.*\b(malicious|bad|hostile|dangerous|a threat)\b/.test(lower) ||
    /\bshould i (treat|regard|classify|mark)\b.*\b(malicious|bad|hostile|dangerous|a threat)\b/.test(
      lower
    ) ||
    /\bis (this |it |the indicator )?(malicious|bad|dangerous|a threat|hostile|harmful)\b/.test(lower) ||
    /\bshould i block (this|it|them)\b/.test(lower) ||
    /\b(is it|should i treat it as) (safe|benign|trusted|legitimate)\b/.test(lower) ||
    /\b(is it safe to|can i safely) (ignore|dismiss)\b/.test(lower) ||
    /\bcan i (ignore|dismiss|safely ignore) (this|it)\b/.test(lower) ||
    /\bdo i need to (worry|care|act|respond) (about )?(this|it)\b/.test(lower) ||
    /\b(worth blocking|block worthy|actionable)\b/.test(lower)
  );
}

export function isLookupAssociationQuestion(question: string): boolean {
  if (isLookupCveQuestion(question)) return false;

  const lower = question.toLowerCase();
  if (/\bcves?\b/.test(lower)) return false;

  // Document / article asks are research citations, not IOC association pivots —
  // even when the user says "related to this indicator".
  if (isLookupArticleResearchQuestion(question) || isLookupArticleFollowUpQuestion(question)) {
    return false;
  }

  return (
    /\b(related|similar|associated|linked|connected|ties? to|relationship with|same infrastructure|same campaign|same actor|co-?occur)\b/.test(
      lower
    ) ||
    /\b(indicators?|iocs?)\b.*\b(associated|related|linked|connected)\b/.test(lower) ||
    /\b(associated|related|linked|connected)\b.*\b(indicators?|iocs?)\b/.test(lower) ||
    (/\bother indicators?\b/.test(lower) &&
      /\b(with|to|for|from|this|associated|related)\b/.test(lower)) ||
    /\bwhat else (is|was|are) (linked|tied|connected)\b/.test(lower) ||
    (/\bpivot\b/.test(lower) && /\b(indicator|ioc|infrastructure)\b/.test(lower))
  );
}

export function isLookupWorkflowCommand(question: string): boolean {
  const lower = question.trim().toLowerCase();
  return (
    /^(reopen|refresh|compare|open)\b/.test(lower) ||
    /^(go to|take me to)\b/.test(lower)
  );
}

/** Broad research intent — default open on Lookup when an IOC is active. */
export function isLookupOpenResearchQuestion(question: string): boolean {
  if (isLookupWorkflowCommand(question)) return false;

  if (
    isLookupDeepAnalysisQuestion(question) ||
    isLookupAssociationQuestion(question) ||
    isLookupVerdictJudgmentQuestion(question)
  ) {
    return true;
  }

  const trimmed = question.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();

  if (/\?/.test(trimmed)) return true;

  return (
    /\b(who|what|why|how|when|where|which|any|anything|else|also|other|more|about|around)\b/.test(lower) ||
    /\b(campaign|actor|attribution|malware|family|c2|infrastructure|phishing|ransomware|exploit|cve|technique|tactic|noise|scanner|reputation|abuse|hosting|asn|country|registrar|whois|passive|dns|certificate|botnet|history|report|advisory|intel)\b/.test(
      lower
    ) ||
    /\b(find|search|research|learn|know|explain|understand|help|look into|dig into)\b/.test(lower)
  );
}

export function isLookupPublicWebQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  return (
    /\bwhat do (people|analysts|others|folks)\b/.test(lower) ||
    /\b(people|analysts|communities|forums?|blogs?|internet|online|open web|public(ly)?|news|reddit|twitter)\b/.test(
      lower
    ) &&
      /\b(say|saying|said|report|reporting|think|write|posted|discuss)\b/.test(lower) ||
    /\b(search|look up|lookup|find).*(online|internet|web|open web)\b/.test(lower) ||
    /\b(online|internet|web|open web).*(say|says|report|reports|think|discussion)\b/.test(lower) ||
    /\bwhat('s| is) (being )?said about\b/.test(lower) ||
    /\bpublic (reporting|discussion|sentiment|reputation)\b/.test(lower)
  );
}

export function isLookupAutoWebSearchQuestion(question: string): boolean {
  return (
    isLookupPublicWebQuestion(question) ||
    isLookupAssociationQuestion(question) ||
    isLookupCveQuestion(question) ||
    isLookupArticleResearchQuestion(question) ||
    isLookupStandaloneAnalystTopic(question)
  );
}

export function isLookupDeepAnalysisQuestion(question: string): boolean {
  return isLookupIndicatorInquiry(question) || isLookupVerdictJudgmentQuestion(question);
}

/** "Where does this matter most?" — 0–2 grounded conditional-disposition clauses
 *  inferred from the IOC's own evidence (Lookup is tenant-blind, so these are
 *  framed as conditions, never claims about the analyst's environment). */
function formatConditionalDisposition(session: AgentLookupActiveSession): string | undefined {
  const clauses = deriveConditionalDisposition(session.enrichment);
  if (clauses.length === 0) return undefined;
  return joinAgentSections(
    "**Where this matters most:**",
    clauses.map((c) => `• ${c.text}`).join("\n")
  );
}

function formatVerdictJudgmentLead(session: AgentLookupActiveSession): string {
  const value = session.normalizedValue;
  const score = session.score;
  const bucket = session.severity ?? (score !== undefined ? bucketFromScore(score) : "unknown");
  const rounded = score !== undefined ? formatRoundedScore(score) : null;
  const scorePhrase = rounded ? ` (**${rounded} / ${SCORE_MAX}, ${bucket}**)` : "";
  const conditional = formatConditionalDisposition(session);

  if (bucket === "low") {
    return joinAgentSections(
      `Based on **vendor evidence in this lookup only**, I would **not** treat **${value}** as confirmed malicious${scorePhrase}.`,
      session.activityClass === "scanning"
        ? "The activity class reads as **background noise / scanning** — note it for context, not as targeted malware infrastructure."
        : "Lower scores here mean benign-leaning or inconclusive vendor claims dominated — still validate against **your** telemetry before clearing.",
      conditional
    );
  }

  if (bucket === "unknown") {
    return joinAgentSections(
      `I can't responsibly call **${value}** malicious or benign from this bundle alone${scorePhrase}.`,
      "Evidence is thin or conflicting — use this as a **triage flag**, then read vendor claims and your own detections before acting.",
      conditional
    );
  }

  if (bucket === "critical" || bucket === "high") {
    return joinAgentSections(
      `I won't declare **${value}** malicious without your environment context, but the vendor bundle **supports elevated concern**${scorePhrase}.`,
      "I'd prioritize investigation and likely defensive steps — block/contain only after you reconcile **Source agreement** and internal sightings.",
      conditional
    );
  }

  return joinAgentSections(
    `For **${value}**${scorePhrase}, the evidence is **mixed** — neither a clear pass nor a confirmed hit.`,
    "Read individual vendor claims here and weigh what your stack actually saw before you block or ignore.",
    conditional
  );
}

export function isLookupIndicatorInquiry(question: string): boolean {
  const lower = question.toLowerCase();
  return (
    /\btell me about (this )?(indicator|ioc|ip|domain|hash|lookup|email|url)\b/.test(lower) ||
    /\b(explain|analyze|analyse|summarize|summarise|break down) (this )?(indicator|ioc|lookup|ip|domain|hash)\b/.test(
      lower
    ) ||
    /\bwhat do you know about (this|it|the indicator|this ioc)\b/.test(lower) ||
    /\bwhat('s| is) (this indicator|this ioc|going on with (this|it))\b/.test(lower) ||
    /\bhelp me understand (this )?(indicator|ioc|lookup|ip|domain|hash)\b/.test(lower) ||
    /\b(give me|provide) (more )?(context|detail|information) (on|about) (this|it)\b/.test(lower)
  );
}

export function buildLookupCveWebSearchQuery(
  session: Pick<AgentLookupActiveSession, "normalizedValue" | "indicatorType">,
  question: string
): string {
  const cveId = question.match(CVE_ID_RE)?.[0]?.toUpperCase();
  if (cveId) return `${cveId} vulnerability advisory exploit`;
  return `${session.normalizedValue} CVE vulnerability exploit advisory`;
}

export function buildLookupArticleWebSearchQuery(
  session: Pick<AgentLookupActiveSession, "normalizedValue">,
  question: string
): string {
  const value = session.normalizedValue;
  const cleaned = question
    .replace(/\b(this|it|the indicator|this ioc|that|one)\b/gi, " ")
    .replace(/\brelated to\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length >= 12) {
    return `${value} ${cleaned} documents articles blog coverage`;
  }
  return `${value} threat intelligence blog article documents coverage campaign`;
}

export function buildLookupAssociationWebSearchQuery(
  session: Pick<AgentLookupActiveSession, "normalizedValue" | "indicatorType">
): string {
  const value = session.normalizedValue;

  switch (session.indicatorType) {
    case "ip":
      return `${value} related IP addresses IOC threat intelligence infrastructure`;
    case "domain":
      return `${value} related domains IOC phishing infrastructure`;
    case "url":
      return `${value} related URLs IOC malware campaign`;
    case "hash_sha256":
    case "hash_md5":
      return `${value} related malware samples IOC indicators threat report`;
    case "email":
      return `${value} related phishing email IOC infrastructure`;
    default:
      return `${value} related indicators IOC threat intelligence`;
  }
}

export function buildLookupPublicWebSearchQuery(
  session: Pick<AgentLookupActiveSession, "normalizedValue" | "indicatorType">
): string {
  const value = session.normalizedValue;
  switch (session.indicatorType) {
    case "ip":
      return `${value} IP threat intelligence forum blog report reputation`;
    case "domain":
      return `${value} domain malware phishing forum report`;
    case "url":
      return `${value} URL malware threat report`;
    case "hash_sha256":
    case "hash_md5":
      return `${value} malware hash analysis report sandbox`;
    case "email":
      return `${value} phishing email spam report`;
    default:
      return `${value} threat intelligence public report`;
  }
}

export function buildLookupAutoWebSearchQuery(
  session: AgentLookupActiveSession,
  question: string
): string {
  if (isLookupPublicWebQuestion(question)) {
    return buildLookupPublicWebSearchQuery(session);
  }
  if (isLookupAssociationQuestion(question)) {
    return buildLookupAssociationWebSearchQuery(session);
  }
  if (isLookupCveQuestion(question)) {
    return buildLookupCveWebSearchQuery(session, question);
  }
  if (isLookupArticleResearchQuestion(question)) {
    return buildLookupArticleWebSearchQuery(session, question);
  }

  const value = session.normalizedValue;
  const cleaned = question
    .replace(/\b(this|it|the indicator|this ioc|that|one)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length >= 10) {
    return `${value} ${cleaned} threat intelligence`;
  }

  return buildLookupIndicatorWebSearchQuery(session);
}

export function buildLookupIndicatorWebSearchQuery(
  session: Pick<AgentLookupActiveSession, "normalizedValue" | "indicatorType" | "activityClass">
): string {
  const value = session.normalizedValue;
  const activity = session.activityClass?.replace(/_/g, " ");

  switch (session.indicatorType) {
    case "ip":
      return activity && activity !== "unknown"
        ? `${value} IP ${activity} threat intelligence`
        : `${value} IP threat intelligence reputation`;
    case "domain":
      return `${value} domain threat intelligence malware phishing`;
    case "url":
      return `${value} URL threat intelligence malicious`;
    case "hash_sha256":
    case "hash_md5":
      return `${value} malware hash threat intelligence analysis`;
    case "email":
      return `${value} email threat phishing spam intelligence`;
    default:
      return `${value} threat intelligence indicator`;
  }
}

function formatSourceAgreement(session: AgentLookupActiveSession): string | undefined {
  const agreement = session.sourceAgreement;
  if (!agreement || agreement.total === 0) return undefined;

  if (agreement.contradicting > 0 && agreement.supporting === 0) {
    return `Vendor sources **disagree** on posture (${agreement.contradicting} contradicting, ${agreement.total} reporting). Treat the score as directional — want me to walk through the dissenting claims?`;
  }

  if (agreement.contradicting > 0) {
    return `${agreement.supporting} of ${agreement.total} sources lean malicious; **${agreement.contradicting} dissent**. Want me to summarize where they diverge?`;
  }

  if (agreement.supporting > 0) {
    return `${agreement.supporting} of ${agreement.total} vendor source${agreement.total === 1 ? "" : "s"} align on malicious-oriented signals in this bundle.`;
  }

  return undefined;
}

function formatScoreReflection(session: AgentLookupActiveSession): string | undefined {
  if (session.score === undefined) return undefined;

  const rounded = formatRoundedScore(session.score);
  const bucket = session.severity ?? bucketFromScore(session.score);
  const activity = session.activityClass?.replace(/_/g, " ");

  if (bucket === "low") {
    return `At **${rounded} / ${SCORE_MAX} (${bucket})**, the evidence bundle reads as **lower concern**${activity && activity !== "unknown" ? ` — classified here as **${activity}**` : ""}. That usually means benign or internet-noise context dominated vendor claims, not that the asset is trusted forever.`;
  }

  if (bucket === "unknown") {
    return `The score sits at **${rounded} / ${SCORE_MAX}** with thin or conflicting evidence — useful as a flag to investigate, not as a standalone block decision.`;
  }

  return `At **${rounded} / ${SCORE_MAX} (${bucket})**, malicious-oriented vendor claims outweigh benign signals${activity && activity !== "unknown" ? `; activity class **${activity}**` : ""}. Cross-check **Source agreement** before you treat this as confirmed malicious in your environment.`;
}

function formatTagsAndTraits(session: AgentLookupActiveSession): string | undefined {
  const parts: string[] = [];
  if (session.activityClass && session.activityClass !== "unknown") {
    parts.push(`Activity: **${session.activityClass.replace(/_/g, " ")}**`);
  }
  if (session.tags && session.tags.length > 0) {
    parts.push(`Tags: ${session.tags.slice(0, 5).map((tag) => `**${tag}**`).join(", ")}`);
  }
  if (parts.length === 0) return undefined;
  return parts.join(" · ");
}

/** Assessment-style narrative from vendor profile + score context (not a raw field dump). */
export function analyzeLookupIndicator(
  session: AgentLookupActiveSession,
  options?: { question?: string }
): string {
  const typeLabel = session.indicatorType.replace(/_/g, " ");
  const metaLine = formatTagsAndTraits(session);
  const verdictLead =
    options?.question && isLookupVerdictJudgmentQuestion(options.question)
      ? formatVerdictJudgmentLead(session)
      : undefined;
  const opener =
    verdictLead ??
    `Here's what stands out on **${session.normalizedValue}** (${typeLabel}).`;

  if (session.assessment) {
    const { headline, summary, verdictLine, bullets } = session.assessment;
    const bulletBlock =
      bullets.length > 0
        ? bullets.slice(0, 5).map((line) => `• ${line}`).join("\n")
        : undefined;

    return joinAgentSections(
      opener,
      metaLine,
      joinAgentSections(`**${headline}**`, summary, bulletBlock, verdictLine),
      formatScoreReflection(session),
      formatSourceAgreement(session),
      session.hasBrief
        ? "A synthesized **brief** is available if you want more cross-source narrative."
        : undefined,
      "Want me to **compare** another IOC from your history, **refresh** vendors if this session is stale, or dig into a related technique or peer?"
    );
  }

  if (session.score !== undefined) {
    return joinAgentSections(
      verdictLead ?? opener,
      explainLookupScore(session),
      formatSourceAgreement(session),
      session.vendorSourceCount === 0
        ? "Want me to **refresh enrichment** so I can build a fuller assessment from vendor claims?"
        : undefined
    );
  }

  return joinAgentSections(
    `**${session.normalizedValue}** (${typeLabel}) is open, but I don't have enough vendor assessment to synthesize yet.`,
    session.hasEnrichment
      ? "Vendor enrichment is loaded — I can summarize claims from it here."
      : "Want me to **refresh enrichment**, then summarize what vendors return?",
    "Want me to run a **cited web search** for external context?"
  );
}

export function formatLookupCveReply(
  session: AgentLookupActiveSession,
  question: string
): string {
  const cveId = question.match(CVE_ID_RE)?.[0]?.toUpperCase();
  if (cveId) {
    return joinAgentSections(
      `Researching **${cveId}** alongside **${session.normalizedValue}**.`,
      "Lookup has no enterprise CVE graph — I'll cite public advisories only, not assert exploitability in your environment."
    );
  }

  return joinAgentSections(
    `Checking whether **${session.normalizedValue}** shows up in public **CVE / vulnerability** reporting.`,
    "I'll cite public advisories — vendor exploit and patch claims from enrichment can follow if you want them summarized here."
  );
}

export function assembleLookupAssociationWebReply(
  session: AgentLookupActiveSession,
  research: {
    recentHistory: Array<{ sessionId: string; normalizedValue: string }>;
  }
): string {
  const historyPeers = research.recentHistory
    .filter((row) => row.sessionId !== session.sessionId)
    .slice(0, 3)
    .map((row) => row.normalizedValue);

  const contextLine = session.assessment
    ? joinAgentSections(`**${session.assessment.headline}**`, session.assessment.summary)
    : formatScoreReflection(session);

  return joinAgentSections(
    `Looking for indicators **publicly associated** with **${session.normalizedValue}** — I won't invent links inside your tenant graph.`,
    contextLine,
    "**From the open web**",
    historyPeers.length > 0
      ? `You've also researched ${historyPeers.join(", ")} — want me to **compare** any pair?`
      : undefined,
    "Want me to list passive-DNS and vendor co-occurrence peers from enrichment?"
  );
}

export function assembleLookupCveWebReply(
  session: AgentLookupActiveSession,
  question: string
): string {
  return joinAgentSections(formatLookupCveReply(session, question), "**From the open web**");
}

export function formatLookupArticleDeliverIntro(
  session: AgentLookupActiveSession,
  options: { hasSubstantiveArticles: boolean }
): string {
  const value = session.normalizedValue;

  if (options.hasSubstantiveArticles) {
    const vendorLine = session.assessment
      ? `Vendor context in this lookup: **${session.assessment.headline}**.`
      : session.score !== undefined
        ? `Scored **${formatRoundedScore(session.score)}** / ${SCORE_MAX} from configured sources in this lookup.`
        : undefined;
    return joinAgentSections(`Here's what **public reporting** says about **${value}**:`, vendorLine);
  }

  return joinAgentSections(
    `I didn't find curated threat-intel articles that clearly mention **${value}**.`,
    "The links below open broader public searches — want me to summarize anything useful against your vendor enrichment?"
  );
}

/** @deprecated Prefer {@link formatLookupArticleDeliverIntro} after web search completes. */
export function assembleLookupArticleWebReply(
  session: AgentLookupActiveSession,
  question: string
): string {
  const lower = question.toLowerCase();
  const actorMatch = lower.match(
    /\b(apt\d+|fin\d+|lazarus|apt29|apt28|midnight blizzard|cozy bear|fancy bear)\b/
  );
  const actorPhrase = actorMatch ? ` and **${actorMatch[0].toUpperCase()}**` : "";

  return `Researching **articles and public reporting** for **${session.normalizedValue}**${actorPhrase}.`;
}

export function formatLookupInfrastructureGuidance(session: AgentLookupActiveSession): string {
  const tagLine =
    session.tags && session.tags.length > 0
      ? `Current tags: ${session.tags.slice(0, 4).map((tag) => `**${tag}**`).join(", ")}.`
      : undefined;

  return joinAgentSections(
    "I can pull ASN, registrar, hosting, and passive-DNS detail from vendor enrichment — want me to summarize it here?",
    tagLine,
    "Want me to **refresh enrichment** if this session looks stale?"
  );
}

export function formatLookupAssociationReply(
  session: AgentLookupActiveSession,
  research: {
    recentHistory: Array<{ sessionId: string; normalizedValue: string }>;
  }
): string {
  const value = session.normalizedValue;
  const historyPeers = research.recentHistory
    .filter((row) => row.sessionId !== session.sessionId)
    .slice(0, 3)
    .map((row) => row.normalizedValue);

  const contextLine = session.assessment
    ? joinAgentSections(`**${session.assessment.headline}**`, session.assessment.summary)
    : formatScoreReflection(session);

  return joinAgentSections(
    `I don't have a confirmed relationship graph for **${value}** in Lookup — I'll research what's publicly reported instead of guessing.`,
    contextLine,
    "Searching **open threat reports** for co-mentioned IOCs and infrastructure you can pivot to.",
    historyPeers.length > 0
      ? `You've also researched ${historyPeers.join(", ")} — want me to **compare** any pair?`
      : undefined,
    "Want me to list passive-DNS peers from enrichment or search open reports for co-mentioned IOCs?"
  );
}

/** Display names of the vendors that actually returned data for this session —
 *  the exact sources behind any answer, so disclosure stays grounded in what was
 *  used rather than an illustrative list. */
function successVendorNames(enrichment: AgentLookupActiveSession["enrichment"]): string[] {
  if (!enrichment?.sources?.length) return [];
  const names: string[] = [];
  const seen = new Set<string>();
  for (const source of enrichment.sources) {
    if (source.status !== "success" || source.claims.length === 0) continue;
    if (seen.has(source.displayName)) continue;
    seen.add(source.displayName);
    names.push(source.displayName);
  }
  return names;
}

function joinWithAnd(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

/**
 * Answer "do we give the sources in the assessment?" grounded in the ACTIVE
 * session: name the exact vendors that fed this indicator's assessment (the same
 * ones cited on the reply), rather than an illustrative list. The static
 * source-attribution help topic covers the no-session case.
 */
export function formatLookupSourceDisclosure(session: AgentLookupActiveSession): string {
  const vendors = successVendorNames(session.enrichment);
  const citations = enrichmentVendorCitations(
    session.enrichment,
    session.indicatorType,
    session.normalizedValue
  );
  let lead: string;
  if (vendors.length === 0) {
    lead = `This lookup has no vendor enrichment loaded yet, so there's nothing to disclose — **refresh enrichment** to pull your configured vendors.`;
  } else if (citations.length === 0) {
    lead = `For **${session.normalizedValue}**, this assessment was built from ${joinWithAnd(vendors)} — those are the exact sources behind it (no public vendor pages available to attach as citations).`;
  } else if (citations.length < vendors.length) {
    lead = `For **${session.normalizedValue}**, this assessment was built from ${joinWithAnd(vendors)} — those are the exact sources behind it. Citation links are attached for vendors that publish a public lookup page.`;
  } else {
    lead = `For **${session.normalizedValue}**, this assessment was built from ${joinWithAnd(vendors)} — those are the exact sources behind it, cited on this reply.`;
  }
  return joinAgentSections(
    "Every answer is built from the vendors configured for you, and those **exact sources are what I disclose** — nothing I didn't use.",
    lead,
    "The verdict and signal lines stay **source-agnostic** for readability, but the sources are attached as citations when a public page exists. Want the evidence broken down **per vendor**?"
  );
}

/** Teaser used inside public-web replies — invites a follow-up rather than dumping claims. */
export function formatLookupVendorSnapshot(session: AgentLookupActiveSession): string {
  if (session.assessment) {
    const scoreLine =
      session.score !== undefined
        ? `Threat score **${formatRoundedScore(session.score)} / ${SCORE_MAX}** from ${session.evidenceCount} evidence factor${session.evidenceCount === 1 ? "" : "s"}.`
        : undefined;
    return joinAgentSections(
      `**${session.assessment.headline}**`,
      session.assessment.summary,
      scoreLine,
      "Full vendor claims are in this lookup's enrichment — want me to summarize them here?"
    );
  }

  if (session.score !== undefined) {
    return joinAgentSections(
      formatScoreReflection(session),
      "Want me to summarize configured vendor claims from enrichment?"
    );
  }

  return "Want me to **refresh enrichment** on this lookup?";
}

/** Concrete per-vendor claim listing for "show me the sources / summarize vendors". */
export function formatLookupVendorClaimBreakdown(session: AgentLookupActiveSession): string {
  const enrichment = session.enrichment;
  if (!enrichment?.sources?.length) {
    return joinAgentSections(
      `No vendor enrichment is loaded for **${session.normalizedValue}** yet.`,
      "Want me to **refresh enrichment** on this lookup?"
    );
  }

  const blocks: string[] = [];
  for (const source of enrichment.sources) {
    if (source.status !== "success" || source.claims.length === 0) continue;
    const bullets = source.claims
      .slice(0, 6)
      .map((claim) => `• ${claim.claimSummary}`)
      .join("\n");
    const more =
      source.claims.length > 6
        ? `\n• _…and ${source.claims.length - 6} more claim${source.claims.length - 6 === 1 ? "" : "s"}_`
        : "";
    blocks.push(
      `**${source.displayName}** (${source.claims.length} claim${source.claims.length === 1 ? "" : "s"})\n${bullets}${more}`
    );
  }

  if (blocks.length === 0) {
    return joinAgentSections(
      `Configured vendors returned no claims for **${session.normalizedValue}** in this lookup.`,
      "Want me to **refresh enrichment**?"
    );
  }

  return joinAgentSections(
    `Vendor claims on **${session.normalizedValue}** from this lookup:`,
    blocks.join("\n\n")
  );
}

export function assembleLookupPublicWebReply(session: AgentLookupActiveSession): string {
  return joinAgentSections(
    `I searched **outside this lookup session** for what communities and public intel sources report about **${session.normalizedValue}**.`,
    "**From the open web**",
    `**From your configured vendors** (enrichment already in this lookup — not a web crawl)\n\n${formatLookupVendorSnapshot(session)}`
  );
}

function formatResearchTopicLead(question: string, session: AgentLookupActiveSession): string {
  const value = session.normalizedValue;
  const lower = question.toLowerCase();

  if (isLookupCveQuestion(question)) {
    return formatLookupCveReply(session, question);
  }
  if (isLookupAssociationQuestion(question)) {
    return `Researching **related indicators and infrastructure** around **${value}**.`;
  }
  if (isLookupArticleResearchQuestion(question)) {
    return `Looking for **articles and public reporting** on **${value}**.`;
  }
  if (/\b(campaign|actor|attribution|apt|threat group)\b/.test(lower)) {
    return `Looking at **${value}** through campaign and attribution context.`;
  }
  if (/\b(infrastructure|c2|hosting|passive|dns|asn)\b/.test(lower)) {
    return `Tracing **infrastructure context** around **${value}**.`;
  }
  if (/\b(malware|family|sample|hash|trojan|rat|stealer)\b/.test(lower)) {
    return `Researching **malware and sample context** for **${value}**.`;
  }
  return `Researching your question about **${value}** from vendor evidence in this lookup.`;
}

export function formatLookupOpenResearchReply(
  session: AgentLookupActiveSession,
  research: {
    recentHistory: Array<{ sessionId: string; normalizedValue: string }>;
  },
  question: string
): string {
  if (isLookupPublicWebQuestion(question)) {
    return `Searching public sources for **${session.normalizedValue}**…`;
  }

  if (isLookupAssociationQuestion(question)) {
    return formatLookupAssociationReply(session, research);
  }

  if (isLookupCveQuestion(question)) {
    return formatLookupCveReply(session, question);
  }

  if (isLookupArticleResearchQuestion(question)) {
    return `Searching open sources for articles on **${session.normalizedValue}**…`;
  }

  if (isLookupInfrastructureQuestion(question)) {
    return joinAgentSections(
      formatResearchTopicLead(question, session),
      formatLookupInfrastructureGuidance(session)
    );
  }

  return joinAgentSections(
    formatResearchTopicLead(question, session),
    analyzeLookupIndicator(session, { question })
  );
}
