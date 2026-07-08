/**
 * Curated threat-actor context from public reporting — reference bullets for Lookup chat,
 * not autonomous attribution or LLM-generated narratives.
 */

import { joinAgentSections } from "./reply-presentation";

export type ThreatActorBrief = {
  canonicalName: string;
  alsoKnownAs: string[];
  motivation: string;
  bullets: string[];
};

const BRIEFS: ThreatActorBrief[] = [
  {
    canonicalName: "Scattered Spider",
    alsoKnownAs: ["UNC3944", "Scatter Swarm", "UNC5537"],
    motivation: "financially motivated cybercrime",
    bullets: [
      "English-speaking collective known for **identity-centric intrusions** — social engineering, SIM swapping, help-desk vishing, and MFA fatigue against large enterprises.",
      "Public reporting ties campaigns to **telecom, hospitality, retail, technology, and gambling** sectors where help-desk and IdP access unlocks cloud and SaaS tenants.",
      "Often described as partnering with **ransomware operators** (notably BlackCat / ALPHV) and running **data-theft extortion** after initial access.",
      "Commonly reported TTPs include phishing, credential theft, **Okta / Azure AD / cloud identity takeover**, endpoint compromise, and living-off-the-land movement.",
      "Tracked alongside related clusters (e.g. UNC5537) in vendor reporting — treat alias overlap as **separate tracking labels** until you confirm in primary sources.",
    ],
  },
  {
    canonicalName: "APT29",
    alsoKnownAs: ["Cozy Bear", "Midnight Blizzard", "NOBELIUM"],
    motivation: "Russian SVR-linked espionage",
    bullets: [
      "Long-running **espionage** group attributed in public reporting to Russia's SVR; targets governments, think tanks, and technology supply chains.",
      "Known for **spear-phishing**, malicious infrastructure on consumer cloud services, and **stealthy persistence** in Microsoft 365 / Azure environments.",
      "High-profile public cases include **SolarWinds supply-chain compromise** and ongoing diplomatic / government phishing waves.",
      "Frequently mapped to MITRE techniques around **T1566** (phishing), **T1078** (valid accounts), and cloud credential access.",
    ],
  },
  {
    canonicalName: "Lazarus",
    alsoKnownAs: ["HIDDEN COBRA", "ZINC", "APT38"],
    motivation: "North Korea–linked espionage and financial theft",
    bullets: [
      "DPRK-aligned cluster with **espionage, sabotage, and cryptocurrency theft** in public reporting.",
      "Notable campaigns include **WannaCry**, SWIFT-bank heists, and supply-chain / fake-job **social engineering** against defense and crypto firms.",
      "Often uses custom malware families and multi-stage loaders; verify family names against your own sample evidence.",
    ],
  },
  {
    canonicalName: "Volt Typhoon",
    alsoKnownAs: ["BRONZE SILHOUETTE"],
    motivation: "China-linked espionage / pre-positioning",
    bullets: [
      "Public advisories describe **living-off-the-land** intrusions against US and allied **critical infrastructure**, especially communications and energy.",
      "Emphasis on **edge device compromise**, credential harvesting, and long-dwell access without traditional malware where possible.",
      "CISA and Five Eyes reporting urge monitoring for **T1190** (exploit public-facing app) and lateral movement via built-in tools.",
    ],
  },
  {
    canonicalName: "LAPSUS$",
    alsoKnownAs: ["Lapsus", "DEV-0537"],
    motivation: "extortion-focused cybercrime",
    bullets: [
      "Teen / young-adult aligned extortion group known for **SIM swapping**, help-desk social engineering, and **credential theft** against tech and telecom firms.",
      "Public cases involved **source-code and data leaks** from major software and gaming companies; operations were heavily law-enforcement disrupted in 2022.",
      "TTP overlap with Scattered Spider in public literature — treat **attribution and cluster boundaries** as vendor-specific until confirmed.",
    ],
  },
  {
    canonicalName: "Cl0p",
    alsoKnownAs: ["TA505 splinter", "Clop"],
    motivation: "ransomware and data-extortion crime",
    bullets: [
      "Ransomware / extortion brand linked in reporting to **TA505 ecosystem** activity and large-scale **file-transfer appliance exploitation** (e.g. MOVEit campaigns).",
      "Known for **double extortion** — data theft followed by encryption or leak threats.",
      "IoCs and victim announcements often appear on leak sites; verify against your own evidence before blocking.",
    ],
  },
  {
    canonicalName: "LockBit",
    alsoKnownAs: ["Lockbit"],
    motivation: "ransomware-as-a-service",
    bullets: [
      "**RaaS** operation with affiliate model; one of the most prolific ransomware brands in public leak-site reporting through 2023–2024.",
      "Law-enforcement **Operation Cronos** (2024) publicly disrupted infrastructure; affiliates may rebrand — check current reporting.",
      "Typical flow: initial access broker → lateral movement → exfiltration → encryption / leak pressure.",
    ],
  },
  {
    canonicalName: "BlackCat",
    alsoKnownAs: ["ALPHV", "ALPHV/BlackCat"],
    motivation: "ransomware-as-a-service",
    bullets: [
      "Rust-based **RaaS** family prominent in 2022–2024 public reporting; affiliates include clusters tied to **Scattered Spider** initial access in some cases.",
      "FBI and CISA advisories document **double extortion** and rapid affiliate onboarding.",
      "Infrastructure seizures and exit scams have appeared in public reporting — confirm current status in primary sources.",
    ],
  },
];

const ALIAS_INDEX = new Map<string, ThreatActorBrief>();

for (const brief of BRIEFS) {
  const keys = [
    brief.canonicalName,
    ...brief.alsoKnownAs,
  ].map((name) => normalizeThreatActorKey(name));

  for (const key of keys) {
    ALIAS_INDEX.set(key, brief);
  }
}

function normalizeThreatActorKey(label: string): string {
  return label.trim().toLowerCase().replace(/\$/g, "").replace(/\s+/g, " ");
}

export function resolveThreatActorBrief(label: string): ThreatActorBrief | null {
  const key = normalizeThreatActorKey(label);
  if (ALIAS_INDEX.has(key)) {
    return ALIAS_INDEX.get(key)!;
  }

  for (const [aliasKey, brief] of ALIAS_INDEX) {
    if (key.includes(aliasKey) || aliasKey.includes(key)) {
      return brief;
    }
  }

  return null;
}

export function formatThreatActorBriefSection(brief: ThreatActorBrief): string {
  const aka =
    brief.alsoKnownAs.length > 0
      ? ` Also tracked as **${brief.alsoKnownAs.slice(0, 4).join("**, **")}**.`
      : "";

  const intro = `Public reporting describes **${brief.canonicalName}** as **${brief.motivation}**.${aka}`;

  const bullets = brief.bullets.map((line) => `• ${line}`).join("\n");

  return joinAgentSections(
    intro,
    bullets,
    "_Summarized from open vendor and government reporting — follow the links below for primary sources; I won't tie this to your environment without evidence._"
  );
}

export function threatActorBriefSummarySnippet(brief: ThreatActorBrief): string {
  const first = brief.bullets[0]?.replace(/\*\*/g, "") ?? "";
  return `${brief.canonicalName}: ${first}`.slice(0, 280);
}
