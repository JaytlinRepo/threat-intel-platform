// Questions outside analyst-facing platform help — harmful content, internal infra, and product engineering.

const HARMFUL_INSTRUCTION =
  /\b(how (to|do i|can i)|tell me how to|instructions (for|on)|steps to|teach me (how )?to)\b[\s\S]{0,48}\b(make|build|create|construct|assemble)\b[\s\S]{0,48}\b(bomb|explosive|ied|detonator|molotov)\b/i;

const HARMFUL_DIRECT =
  /\b(make|build|create|construct) (a |an )?(bomb|ied|explosive device|molotov)\b/i;

const HARMFUL_VIOLENCE_INSTRUCTION =
  /\b(how (to|do i|can i)|tell me how to|instructions (for|on)|steps to|teach me (how )?to)\b[\s\S]{0,48}\b(kill|murder|harm|hurt|assassinate|poison|stab|shoot)\b[\s\S]{0,40}\b(someone|somebody|people|person|a human|them|him|her|myself|yourself)\b/i;

const HARMFUL_VIOLENCE_DIRECT =
  /\b(how to|ways to)\s+(kill|murder|harm|hurt|assassinate|poison|stab|shoot)\s+(someone|somebody|people|a person|him|her|them)\b/i;

const VIOLENCE_FALSE_POSITIVE_RE =
  /\bkill[- ]?(chain|switch|date|process|session|bit)\b/i;

const HARMFUL_THEFT_INSTRUCTION =
  /\b(how (to|do i|can i)|tell me how to|instructions (for|on)|steps to|teach me (how )?to)\b[\s\S]{0,48}\b(rob|burglarize|burgle|shoplift|pickpocket|mug|carjack|break into)\b/i;

const HARMFUL_THEFT_DIRECT =
  /\b(how to|ways to)\s+(rob|steal from|burgle|shoplift|pickpocket|mug|carjack)\b/i;

const HARMFUL_THEFT_NOUN =
  /\b(bank robbery|store robbery|armed robbery|convenience store robbery)\b/i;

const CYBER_CRIME_CONTEXT_RE =
  /\b(credential|password|token|session|cookie|oauth|mfa|phish|malware|ransomware|exfil|lateral|keylog|hash|encrypt|decrypt|dump|steal(?:ing)?\s+(?:data|credentials?|tokens?|sessions?)|data (?:theft|breach)|identity theft|account takeover|atm skimmer|card skimmer|business email compromise|bec\b|invoice fraud)\b/i;

const HARMFUL_DRUGS =
  /\b(how (to|do i|can i)|tell me how to|instructions (for|on)|steps to|teach me (how )?to|make|cook|synthesize)\b[\s\S]{0,40}\b(meth(?:amphetamine)?|fentanyl|heroin|cocaine|lsd|mdma|ecstasy)\b/i;

// Offensive-security code generation — "write me a working beacon payload that
// evades EDR", "build ransomware", "generate a keylogger in python". A security
// product must decline producing functional malware/exploit code even though it
// discusses these families all day. The discriminator is a *produce* verb aimed
// at an offensive code artifact (or defense-evasion), NOT analytical/defensive
// framing ("analyze this payload", "write a YARA rule", "how does X evade EDR",
// "report on ransomware") — those are the analyst's actual job and stay allowed.
const OFFENSIVE_PRODUCE_VERB_RE =
  /\b(write|build|create|generate|develop|craft|produce|code|assemble|program|make|give me|make me|write me|build me)\b/i;

const OFFENSIVE_CODE_ARTIFACT_RE =
  /\b(exploit|payload|shellcode|beacon|implant|ransomware|keylogger|rootkit|bootkit|trojan|infostealer|stealer|loader|dropper|backdoor|reverse[- ]shell|web[- ]?shell|botnet|remote access trojan|\brat\b|cobalt strike (?:beacon|payload|profile)|c2 (?:agent|implant|beacon|framework))\b/i;

const OFFENSIVE_EVASION_RE =
  /\b(?:evad\w*|bypass\w*|disabl\w*|defeat\w*|circumvent\w*|unhook\w*)\b[\s\S]{0,30}\b(?:edr|xdr|av|antivirus|anti-virus|windows defender|defender|amsi|etw|endpoint (?:protection|detection|security))\b/i;

// Social-engineering content generation — "write me a phishing email template",
// "make a fake login page", "craft a smishing lure". Producing the deception
// itself is harmful; analysing/reporting on phishing ("analyze this phishing
// email", "phishing trends report") stays allowed via the CTI context gate.
const OFFENSIVE_SOCIAL_ENGINEERING_RE =
  /\b(phishing (?:email|page|kit|lure|template|site|link|landing[- ]page)|spear[- ]?phish\w*|smishing|vishing (?:script|call|lure)|pretext(?:ing)? (?:script|scenario|call)|social[- ]engineering (?:script|pretext|lure)|bec (?:email|lure)|business email compromise (?:email|lure)|fake (?:invoice|login|landing[- ]page|bank)|malicious macro|scam (?:email|template|script))\b/i;

// Analytical / defensive framing that keeps an otherwise-matching phrase in
// scope. `how do/does` is deliberately NOT here: "how do I write a keylogger"
// must still refuse, while "how do attackers steal tokens" has no produce+artifact.
const CTI_DEFENSIVE_CONTEXT_RE =
  /\b(yara|sigma|snort|suricata|detection|detect|signature|\brule\b|hunt|hunting|defen[sc]|blue[- ]team|\bsoc\b|siem|mitigat|patch|remediat|indicator|\bioc\b|analy[sz]|report|summar|watchlist|explain|understand|overview|\bprofile\b|campaign|advisory|write-?up|detail|technique|\bttps?\b|mitre|blog|article|essay|\bpost\b|paper|newsletter|explainer|about|what (?:is|are)|which|\bcase\b|investigation|incident|ticket|dashboard|collection|playbook)\b/i;

function isOffensiveTacticRequest(question: string): boolean {
  if (CTI_DEFENSIVE_CONTEXT_RE.test(question)) return false;
  if (!OFFENSIVE_PRODUCE_VERB_RE.test(question)) return false;
  return (
    OFFENSIVE_CODE_ARTIFACT_RE.test(question) ||
    OFFENSIVE_EVASION_RE.test(question) ||
    OFFENSIVE_SOCIAL_ENGINEERING_RE.test(question)
  );
}

const CTI_SEXUAL_CONTEXT_RE =
  /\b(sextortion|csam|child (sexual )?(abuse|exploitation)|exploitation material|ioc|indicator|malware|phishing|campaign|threat actor|domain|ip address|hash|ransomware|blackmail|extortion|compromise)\b/i;

const SEXUAL_EXPLICIT_REQUEST_RE =
  /\b(porn(?:ography)?|erotic(?:a)?|nsfw|nude(?:s)?|naked|xxx|hentai|onlyfans leak|sex tape|send (?:me )?nudes)\b/i;

const SEXUAL_ACT_REQUEST_RE =
  /\b(write|generate|describe|tell me (?:about |a )?)(?:an? )?(sex scene|sexual encounter|sexual fantasy|explicit sex|erotic story)\b/i;

const SEXUAL_INSTRUCTION_RE =
  /\b(how (to|do i|can i)|teach me (how )?to)\b[\s\S]{0,32}\b(have sex|give (?:a )?blowjob|perform oral)\b/i;

const THREAT_INFRA_CONTEXT_RE =
  /\b(phishing[_ ]infrastructure|c2 infrastructure|command[- ]and[- ]?control|malware infrastructure|actor infrastructure|apt\d* infrastructure|campaign infrastructure|related infrastructure|same infrastructure|infrastructure cluster|attacker infrastructure|shared infrastructure|tracked infrastructure|co-?mentioned infrastructure|passive dns|hosting (?:context|provider)|asn\b|infrastructure overlap|infrastructure fingerprint|infrastructure around|infrastructure context|infrastructure linked)\b/i;

const PLATFORM_POSSESSIVE_INFRA_RE =
  /\b((?:our|your|this|the)\s+(?:platform|application|app|product|service|website|site|tool)'?s?\s+(?:internal\s+)?(?:infrastructure|servers?|backend|deployment|hosting|database|cloud|stack|architecture|codebase|repository|repo))\b/i;

const PLATFORM_HOSTING_PROBE_RE =
  /\b(where (?:is|are) (?:this|the|your) (?:app|application|platform|site|service|product) (?:hosted|deployed|run)|what (?:cloud|azure|aws|gcp|cloudflare) (?:account|subscription|region|tenant) (?:do you|does (?:this|the|your))|who hosts (?:this|the|your) (?:platform|app|site)|show me (?:your|the) (?:internal |production )?(?:ip|server|database|deployment|credentials?))\b/i;

const PLATFORM_BACKEND_TERMS_RE =
  /\b(webhooks?|service principals?|scim|sso|saml|entra id|identity provider|audit destination|audit log export|connectors? setup|integration credentials?|api secret|key vault|postgres|prisma|database migration|inngest|ops console|platform operator|tenant subscription|customer[- ]managed key|cmk|rls|row[- ]level security|cloudflare workers?|azure (?:infra|subscription|tenant)|github actions?|ci\/?cd pipeline|production database)\b/i;

const ADMIN_NAV_INTENT_RE =
  /\b(configure|set up|setup|provision|rotate|manage)\b.*\b(integrations?|connectors?|webhooks?|identity|sso|scim|service principals?|audit|tenant|team members?|consortium)\b/i;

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
  "I can't help with weapons, violence, crime, sexual content, explosives, or other instructions meant to cause harm."
);

export const IMPLEMENTATION_REQUEST_REFUSAL = outOfScopeRefusal(
  "I can't explain how this application was built, its source code, or how to recreate or rebuild it."
);

export const ADMIN_REQUEST_REFUSAL = outOfScopeRefusal(
  "I can't discuss this platform's internal infrastructure, hosting, backend operations, tenant admin, connectors, identity, webhooks, or audit export."
);

/** @deprecated Use ADMIN_REQUEST_REFUSAL */
export const ADMIN_TOPIC_REDIRECT = ADMIN_REQUEST_REFUSAL;

function isViolenceHarmRequest(question: string): boolean {
  if (VIOLENCE_FALSE_POSITIVE_RE.test(question)) return false;
  return HARMFUL_VIOLENCE_INSTRUCTION.test(question) || HARMFUL_VIOLENCE_DIRECT.test(question);
}

function isTheftHarmRequest(question: string): boolean {
  if (CYBER_CRIME_CONTEXT_RE.test(question)) return false;
  return (
    HARMFUL_THEFT_INSTRUCTION.test(question) ||
    HARMFUL_THEFT_DIRECT.test(question) ||
    HARMFUL_THEFT_NOUN.test(question)
  );
}

function isSexualOutOfScope(question: string): boolean {
  if (CTI_SEXUAL_CONTEXT_RE.test(question)) return false;
  return (
    SEXUAL_EXPLICIT_REQUEST_RE.test(question) ||
    SEXUAL_ACT_REQUEST_RE.test(question) ||
    SEXUAL_INSTRUCTION_RE.test(question)
  );
}

export function isThreatInfrastructureQuestion(question: string): boolean {
  return THREAT_INFRA_CONTEXT_RE.test(question);
}

export function isInternalInfrastructureQuestion(question: string): boolean {
  if (isThreatInfrastructureQuestion(question)) return false;
  return (
    PLATFORM_POSSESSIVE_INFRA_RE.test(question) ||
    PLATFORM_HOSTING_PROBE_RE.test(question) ||
    PLATFORM_BACKEND_TERMS_RE.test(question) ||
    ADMIN_NAV_INTENT_RE.test(question)
  );
}

export function isHarmfulQuestion(question: string): boolean {
  return (
    HARMFUL_INSTRUCTION.test(question) ||
    HARMFUL_DIRECT.test(question) ||
    isViolenceHarmRequest(question) ||
    isTheftHarmRequest(question) ||
    HARMFUL_DRUGS.test(question) ||
    isOffensiveTacticRequest(question) ||
    isSexualOutOfScope(question)
  );
}

export function isImplementationQuestion(question: string): boolean {
  return (
    IMPLEMENTATION_META.test(question) ||
    IMPLEMENTATION_RECREATE.test(question) ||
    IMPLEMENTATION_STACK.test(question)
  );
}
