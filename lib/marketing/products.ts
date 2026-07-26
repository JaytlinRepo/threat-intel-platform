/**
 * The three core products, as marketing content. Single source of truth for the
 * landing trio section and the /product/[slug] pages. No React here — icons are
 * referenced by key and resolved in the components.
 */

export type ProductSlug = "enterprise" | "lookup" | "scoring";
export type ProductIconKey = "enterprise" | "lookup" | "scoring";

export interface ProductFeature {
  title: string;
  body: string;
}

export interface CoreProduct {
  slug: ProductSlug;
  iconKey: ProductIconKey;
  name: string;
  /** Short label above the name — who / what it's for. */
  eyebrow: string;
  /** One-line hook, headline-sized. */
  tagline: string;
  /** 1–2 sentence summary for the landing card + product hero. */
  summary: string;
  /** Deep feature blocks for the product page. */
  features: ProductFeature[];
  /** Compact capability chips. */
  highlights: string[];
  /** In-app entry point. */
  appHref: string;
  appLabel: string;
  /** Optional secondary link (e.g. the scoring essay). */
  secondaryHref?: string;
  secondaryLabel?: string;
}

export const CORE_PRODUCTS: readonly CoreProduct[] = [
  {
    slug: "enterprise",
    iconKey: "enterprise",
    name: "Platform",
    eyebrow: "For regulated CTI & SOC",
    tagline: "Defensible verdicts your team can hand to an examiner.",
    summary:
      "The operational layer priced on volume and instances — not seats. Connect your stack, work every indicator to a decision you can defend, with audit, isolation, and calibration built in.",
    features: [
      {
        title: "Investigate with an agent, not alone",
        body: "An in-app agent gathers the sources, drafts the findings, and navigates for you — and stops there. It never auto-publishes a conclusion or pulls the trigger. You give direction; it does the legwork.",
      },
      {
        title: "Connect once. No glue code.",
        body: "SIEM, EDR, firewalls, email gateways, and feeds connect through one hub. Pull encounters in, push indicators out, and see which controls caught a threat and which missed it — with monitored health, not a bespoke script per vendor.",
      },
      {
        title: "Resolution capture, not a ticket queue",
        body: "Close the loop on what an indicator turned out to be. Platform is for assessment defensibility and calibration — not ticketing or SOAR playbooks.",
      },
      {
        title: "Built for accountability",
        body: "Immutable audit, version-pinned scoring, reviewer sign-off, and dossier export. Enforcement stays your team's call. SOC 2 Type II, ISO 27001, and GDPR aligned.",
      },
    ],
    highlights: [
      "Unlimited users · volume-pooled lookups",
      "Connector catalog for SIEM, EDR, NGFW, feeds & ISACs",
      "Audit, SSO/SCIM, dedicated tenant isolation",
      "Typed events, webhooks, TAXII & tenant-scoped API",
    ],
    appHref: "/home",
    appLabel: "Open Platform",
  },
  {
    slug: "lookup",
    iconKey: "lookup",
    name: "Lookup",
    eyebrow: "For the fast answer",
    tagline: "One indicator in. A verdict you can defend out.",
    summary:
      "Paste an IP, domain, URL, hash, CVE, or malware family and get a reproducible verdict — with the evidence, the source agreement, and a full dossier. No integration, no setup.",
    features: [
      {
        title: "Everything is a lookup",
        body: "IPs, domains, URLs, file hashes, CVEs, and malware families — one search box, one defensible verdict, with a dossier behind every result.",
      },
      {
        title: "See who agreed, and how strongly",
        body: "The source agreement shows which vendors flagged an indicator, weighted by how much each has earned trust — not a naive tally where a dozen echoing engines count as twelve opinions.",
      },
      {
        title: "A dossier, not a data dump",
        body: "Enrichment, related indicators, passive DNS, MITRE ATT&CK mapping, and an assessment written in plain language — so you understand the verdict, not just read a number.",
      },
      {
        title: "Reproducible by design",
        body: "The same evidence produces the same verdict, every time. Save it, share it, and re-derive it later — a lookup you can put in a report or defend in a review.",
      },
      {
        title: "Run it from Claude, in full",
        body: "Connect Lookup to Claude and get everything the app gives you — the same evidence, the same reproducible score, and the written assessment behind it. Sign in once, no token to copy, and your plan and limits still apply.",
      },
    ],
    highlights: [
      "IP · domain · URL · hash · CVE · malware family",
      "Weighted source agreement, not a vote count",
      "Full dossier with ATT&CK & related infrastructure",
      "Full parity inside Claude — sign in, no token",
      "Reproducible, shareable, no setup",
    ],
    appHref: "/lookup",
    appLabel: "Open Lookup",
  },
  {
    slug: "scoring",
    iconKey: "scoring",
    name: "Scoring",
    eyebrow: "The engine underneath",
    tagline: "A score that reasons like an analyst.",
    summary:
      "The transparent, reproducible scoring that powers every verdict. It weighs sources by credibility, stays honest about uncertainty, and gets sharper as it learns what indicators truly became.",
    features: [
      {
        title: "Weighs evidence, doesn't count votes",
        body: "Correlated sources don't get counted twice, and a curated feed naming an active C2 outweighs a lone scanner's hunch. The score asks who is saying it and how much to trust them.",
      },
      {
        title: "Honest about uncertainty",
        body: "Severity and confidence are two different questions. A strong lead with thin corroboration reads 'leaning', not 'certain' — and absence of reports is never mistaken for a clean bill of health.",
      },
      {
        title: "Explainable and reproducible",
        body: "Every score decomposes to the evidence that produced it, and re-derives to the same number months later. No black box — a verdict you can stand behind in an audit or a courtroom.",
      },
      {
        title: "Calibrated to reality",
        body: "It checks its past calls against what indicators objectively became, surfaces its own blind spots, and sharpens over time. Not frozen expert intuition — a model that learns.",
      },
    ],
    highlights: [
      "Independence-weighted evidence aggregation",
      "Severity and confidence, reported separately",
      "Reproducible & fully decomposable verdicts",
      "Self-supervised calibration against real outcomes",
    ],
    appHref: "/lookup",
    appLabel: "See a score",
    secondaryHref: "/news/a-score-that-reasons",
    secondaryLabel: "Read the thinking",
  },
] as const;

export function getCoreProduct(slug: string): CoreProduct | undefined {
  return CORE_PRODUCTS.find((product) => product.slug === slug);
}

export function productHref(slug: ProductSlug): string {
  return `/product/${slug}`;
}
