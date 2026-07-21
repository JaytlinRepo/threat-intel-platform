/**
 * Public Product News / Learn catalog for `/news`.
 * Longer-form capability and direction pieces — not the Releases changelog.
 * Newest first. Edit this file when shipping a story; no CMS in this pass.
 */

export const NEWS_PATH = "/news";

export const NEWS_CATEGORIES = [
  "feature",
  "capability",
  "walkthrough",
  "direction",
] as const;

export type NewsCategory = (typeof NEWS_CATEGORIES)[number];

export type NewsPostLink = {
  href: string;
  label: string;
};

export type NewsImage = {
  /** Path under /public (e.g. "/news/proof.svg"). Self-hosted only. */
  src: string;
  alt: string;
  caption?: string;
};

export type NewsPost = {
  slug: string;
  date: string;
  category: NewsCategory;
  title: string;
  dek: string;
  /** Lead image shown under the header. */
  heroImage?: NewsImage;
  /** Optional second image, placed after the second paragraph. */
  inlineImage?: NewsImage;
  body: string[];
  highlights?: string[];
  links?: NewsPostLink[];
};

/** Operator-authored posts go here (newest first). */
export const NEWS_POSTS: readonly NewsPost[] = [
  {
    slug: "a-score-that-reasons",
    date: "2026-07-17",
    category: "direction",
    title: "The score should reason like an analyst",
    dek: "How we wanted threat scoring to work: weigh the sources, admit the uncertainty, and get better with experience — not tally votes or guess.",
    heroImage: {
      src: "/news/reasoning.svg",
      alt: "Evidence of different credibility, weighed into a single reasoned score.",
    },
    inlineImage: {
      src: "/news/proof.svg",
      alt: "Many sources converging into one verdict.",
      caption: "A score is a judgment compressed into a number — the goal was to make it reason the way a careful analyst would.",
    },
    body: [
      "A threat score is a judgment compressed into a number. The useful question was never whether to have one — it was whether the number reasons the way a careful analyst would. That was the goal we set from the start: not a verdict machine, but a judgment you could follow.",
      "Most scores are made one of two ways, and we didn't want either. The first is a tally: count how many engines flag the indicator and turn it into a percentage. It looks objective, but many of those engines echo the same upstream source — so a dozen \"hits\" can be one opinion repeated twelve times. The second is a model that emits a number with no reasoning you can retrace. One over-counts. The other can't explain itself. Neither is how a good analyst thinks.",
      "So we started from how a good analyst actually reasons, and asked the score to do the same. An analyst doesn't tally — they ask who is saying it, and how much that source has earned trust. A curated feed naming an active command-and-control server carries more weight than a single scanner's hunch. Two independent sources that agree count for more than one loud voice repeating itself. The score weighs its sources; it doesn't count votes.",
      "It also had to know the difference between good news and no news. \"No one has reported this address\" is not the same as \"this address is clean\" — the first is silence, the second is a finding. A careful analyst would never read an empty file as exoneration, and neither should the score. Absence of evidence is not evidence of safety.",
      "We wanted it to be honest about how sure it is. Severity and confidence are two different questions — how bad, and how certain — and collapsing them into one number hides the thing that matters most. A strong lead with thin corroboration is exactly that: worth attention, not yet proven. The score should say \"leaning bad, not certain\" out loud, instead of faking a precision it doesn't have.",
      "And when the sources do line up — when everything with an opinion points the same way — that agreement is itself a signal. A careful analyst leans in when the room is unanimous. The score leans in too, a little, for the same reason.",
      "The last goal is the one that makes it more than a fixed formula: it should get better the way an analyst does — by finding out what actually happened. Indicators reveal their true nature over time; the calls we got right and the ones we missed eventually become known. A score worth trusting checks its old verdicts against that reality and sharpens. It isn't frozen expert intuition. It learns.",
      "We chose its failure mode deliberately. Faced with doubt, it would rather under-flag than cry wolf, because a flood of false alarms is how teams learn to ignore a tool. But a quiet miss is the more dangerous mistake, so we hunt those relentlessly — the low score that should have been high is the thing we most want to catch.",
      "None of this is a magic number. The goal was a score you can reason with: one that weighs its sources by credibility, admits what it doesn't know, shows how it got there, and improves with experience. A score that thinks like your best analyst — and, unlike a black box, thinks out loud.",
    ],
    highlights: [
      "It weighs sources by how much they've earned trust — it doesn't count votes that echo each other.",
      "Absence of reports isn't a clean bill of health, and the score says how certain it is, not just how severe.",
      "It checks its past calls against what indicators truly became, and gets sharper over time.",
    ],
    links: [
      { href: "/home", label: "See the platform" },
      { href: "/lookup", label: "Try a lookup" },
    ],
  },
  {
    slug: "supervised-autonomy",
    date: "2026-07-15",
    category: "direction",
    title: "Supervised autonomy: guide the AI, don't fear it",
    dek: "There are two ways to build \"the human approves the action.\" One comes from fear. We built the other.",
    heroImage: {
      src: "/news/supervised-autonomy.svg",
      alt: "A capable agent's path, steered by a waypoint you set, toward a goal.",
    },
    body: [
      "There are two ways to build a security platform where the human approves the action, and they feel nothing alike. One comes from fear: don't trust the AI, so make it ask permission. The other comes from confidence: the AI does the work, and you point it where to go. We build the second. We call it supervised autonomy.",
      "The market has split into two unsatisfying camps. On one side, fully autonomous security AI that investigates and acts on its own — impressive, until it blocks the wrong thing at 3am and no one can explain why. On the other, dashboards that surface a score and leave every ounce of the work on the analyst. One is reckless. The other is passive. Neither respects both the machine and the person.",
      "Supervised autonomy is the middle, and it is the confident one. The agent does the research, weighs the evidence, and brings you the next move — a concrete recommended action, with the reasoning attached and the button to run it. You give direction. It handles the rest.",
      "The key word is guide, not gate. You are not granting a nervous machine permission; you are steering a capable one. The routine, reversible work you can hand off entirely. The moves that carry weight — a block, an isolation, a takedown — you keep. Not because the AI can't be trusted, but because that is exactly where a human's judgment, context, and accountability are worth the most.",
      "And it grows. As you and the agent find your rhythm, you delegate more — because you want to, because it keeps being right, not because you finally dare to. Autonomy goes up over time, and the analyst's job moves up with it: less toil, more direction.",
      "Underneath, the same commitment holds as everywhere else in the platform. Every recommendation carries the evidence behind it. Every action is logged and reversible. Every decision stays yours, and provable. Guidance without transparency is just a different black box, and we won't ship that.",
      "We trust AI to do the work. We guide it — we don't fear it. And the wheel stays in your hands.",
    ],
    highlights: [
      "The agent does the work and brings you the next move; you give direction.",
      "Hand off the routine, keep the consequential calls — with the evidence in front of you.",
      "Delegate more as trust builds. Autonomy grows, and it's always yours to steer.",
    ],
    links: [{ href: "/home", label: "See the platform" }],
  },
  {
    slug: "verdicts-you-can-prove",
    date: "2026-07-15",
    category: "direction",
    title: "Threat verdicts you can prove",
    dek: "Why every score is explainable and reproducible — and why we won't let the AI pull the trigger.",
    heroImage: {
      src: "/news/proof.svg",
      alt: "Evidence from many sources converging into a single verdict.",
    },
    inlineImage: {
      src: "/news/timeline.svg",
      alt: "A verdict on a timeline that re-derives to the same point later.",
      caption: "A verdict you can reproduce is a verdict you can defend — months later, unchanged.",
    },
    body: [
      "A threat score you can't explain is a liability, not intelligence. When leadership asks why an indicator is critical, or an auditor asks how a decision was reached, \"the tool said so\" is not an answer. If you can't see why a verdict is what it is, you can't defend it — and you can't catch it when it's wrong.",
      "The market has split into two camps, and neither solves this. Older platforms give you mountains of data and a score that arrives with little explanation. The newer wave of AI tools investigate well, but their verdict is a model's judgment — run it twice and the reasoning reads differently each time. One is opaque. The other isn't reproducible. For a decision your team is accountable for, both are a problem.",
      "We take a different position: use AI where it is trustworthy, and not where it isn't. The agent does the research a good analyst would — it gathers the sources, reads them, pulls out the indicators, and shows its work. But the verdict itself is derived the same way every time. AI does the legwork. The decision is something you can inspect.",
      "That means a verdict is reproducible by design. The same evidence produces the same result, and you can look at a past verdict and see exactly what drove it — which sources reported the indicator, how much each was trusted, and where they agreed. Reproducibility is what turns a score into something you can stand behind in a review, a report, or a courtroom.",
      "It also means we don't pull the trigger for you. We surface the decision with the evidence and our confidence attached, and we stop there. We don't auto-block. A false block at 3am is its own incident, and the enforcement call — along with the accountability that comes with it — belongs to your team, not to a model.",
      "This is built for people who have to defend their decisions: regulated industries, incident responders, and anyone who has ever been asked to prove that an alert was real. The bar for a threat verdict should be the same as the bar for evidence. You should be able to see where it came from, and you should be able to reproduce it.",
    ],
    highlights: [
      "Every verdict shows the evidence behind it, weighted by source and recency.",
      "The same evidence produces the same verdict — reproducible, not a guess that changes each run.",
      "We alert on our decision; whether to enforce stays your call.",
    ],
    links: [
      { href: "/home", label: "Open the platform" },
      { href: "/lookup", label: "Try a lookup" },
    ],
  },
  {
    slug: "the-miss-matters-more-than-the-block",
    date: "2026-07-10",
    category: "capability",
    title: "The miss matters more than the block",
    dek: "A known-bad that slipped past your controls is not the same event as one you stopped. Here's why it rises to the top.",
    heroImage: {
      src: "/news/the-miss.svg",
      alt: "A single element slipping through a gap in a barrier.",
    },
    body: [
      "Picture two indicators with the same reputation. One hit your defenses and was blocked. The other walked straight through. Most tools score them identically, because they only look at how bad the indicator is in general. But those are not the same event, and treating them the same buries the one that matters.",
      "A block is your controls doing their job. A bypass is a gap — a known-bad that reached your environment anyway — and it is exactly the thing you would want to see first. Too often it lands in the same undifferentiated queue as everything else, and the signal that your coverage failed gets lost in the noise.",
      "We treat a control bypass as a stronger signal than a block. The misses rise to the top of the queue with the gap called out and tied back to the control that should have caught them, instead of blending in. The point isn't to shame a control; it's to make the gap visible while it still matters.",
      "It quietly changes the question your team works from. Not \"what is bad on the internet today,\" which is a feed anyone can buy, but \"what is bad and getting through here,\" which is your actual exposure. The first is volume. The second is prioritization that reflects your environment.",
      "Coverage gaps should be visible, not silent. Scoring the miss higher than the block is how we keep them that way.",
    ],
    highlights: [
      "Bypasses are scored higher than blocks and surface first.",
      "Every bypass is tied back to the control that missed it.",
      "Prioritization reflects what's getting through your environment, not raw global badness.",
    ],
    links: [{ href: "/home", label: "See it in the platform" }],
  },
  {
    slug: "see-why-not-just-what",
    date: "2026-07-08",
    category: "capability",
    title: "See why, not just what",
    dek: "A score tells you what. The evidence tells you why. We show both, on every verdict.",
    heroImage: {
      src: "/news/see-why.svg",
      alt: "Translucent layers pulled back to reveal the evidence underneath.",
    },
    body: [
      "Most threat tools hand you a number and stop. Critical. High. Medium. But a number with nothing behind it asks you to take it on faith, and faith doesn't survive a hard question from your boss or an auditor.",
      "Open any verdict here and it unfolds. You see each source that reported the indicator, how much the system trusts that source, how recent the observation is, and where the sources agree or pull against each other. The score is just the summary of a case you can actually read.",
      "That matters in two directions. When a verdict is right, you can explain it quickly, with evidence, to someone who wasn't in the weeds. When it's wrong, you can see why: a single noisy feed inflating things, a stale report, a source that's usually reliable but off this time. Both are impossible with a black box.",
      "It also changes how much you can trust automation. Because the reasoning is visible, you can tune what rises for your team and catch the edge cases a model got wrong, instead of arguing with a number you can't inspect.",
      "Transparency isn't a nice-to-have bolted onto the score. It is the score. If you can't see why, it isn't intelligence yet.",
    ],
    highlights: [
      "Every verdict decomposes to its evidence, weighted by source and recency.",
      "Disagreement between sources is shown, not hidden.",
      "Low-confidence verdicts are labeled, not dressed up.",
    ],
    links: [{ href: "/lookup", label: "Try a lookup" }],
  },
  {
    slug: "how-to-read-a-verdict",
    date: "2026-07-05",
    category: "walkthrough",
    title: "How to read a verdict",
    dek: "A two-minute tour of what you're looking at when you open an indicator — score, evidence, confidence, and what to do next.",
    heroImage: {
      src: "/news/how-to-read.svg",
      alt: "A confidence gauge with a marked band.",
    },
    body: [
      "Start by looking up an indicator: an IP, a domain, or a file hash. Within a moment you'll have a verdict — a severity from low to critical, with a confidence band around it. The band matters as much as the number. A tight band means the evidence is strong and consistent; a wide one means treat it with more care.",
      "Below the score is the evidence. Each row is a claim from a source, with how much that source is trusted and when it was observed. Vendor reputation, community reports, internal telemetry — they're weighted differently on purpose, and you can see the weighting instead of guessing at it.",
      "Watch for two things. First, whether the sources agree: a verdict built on one loud source reads differently than one where several independent sources line up. Second, completeness — if the picture is thin, the platform says so instead of pretending the score is airtight.",
      "If the indicator has been seen in your environment, that's called out separately, because a known-bad that touched your network is a different priority than one that's only bad in the abstract. And if it slipped past a control, it rises higher still.",
      "From there, the action is yours. The platform gives you the decision and the evidence; you decide whether to block, watch, or move on. Whatever you choose is recorded with the verdict, so the next person can see how the call was made.",
    ],
    highlights: [
      "The confidence band tells you how much to trust the score, not just the score.",
      "Evidence is weighted by source and recency, and the weighting is visible.",
      "Seen-in-your-environment and control-bypass are called out separately.",
    ],
    links: [
      { href: "/lookup", label: "Open a lookup" },
      { href: "/home", label: "Open the platform" },
    ],
  },
  {
    slug: "hand-it-an-indicator-get-a-case",
    date: "2026-07-03",
    category: "feature",
    title: "Hand it an indicator, get back a case",
    dek: "The Lookup agent does the research an analyst would — pulls the sources, reads them, extracts the indicators, and shows its work.",
    heroImage: {
      src: "/news/lookup-agent.svg",
      alt: "Scattered sources gathered into one connected constellation.",
    },
    body: [
      "Investigating an indicator usually means ten browser tabs: a reputation service, a couple of feeds, a sandbox report, a threat-actor writeup, and a lot of copy-paste. Most of that time isn't analysis. It's gathering.",
      "The Lookup agent does the gathering for you. Give it an IP, a domain, or a hash, and it pulls from your connected sources and the open web, reads the results, extracts the indicators and the context, and assembles them into one view — with every finding cited back to where it came from.",
      "The point isn't to replace your judgment. It's to hand you a finished case instead of a blank search box. You see the sources it used and can follow any of them; nothing is asserted without a citation you can check.",
      "Because it draws on the same evidence the platform scores on, the research and the verdict line up. You're not reconciling an agent's freeform summary against a separate number — you're reading one case, evidence and score together.",
      "Ask it to look into a subject rather than a single indicator and it works the same way: gather, read, cite, and leave the conclusions to you.",
    ],
    highlights: [
      "Pulls from your connected sources and the open web in one pass.",
      "Every finding is cited — nothing asserted without a source you can check.",
      "Research and verdict draw on the same evidence, so they line up.",
    ],
    links: [{ href: "/lookup", label: "Try the Lookup agent" }],
  },
];

export function isNewsCategory(value: string): value is NewsCategory {
  return (NEWS_CATEGORIES as readonly string[]).includes(value);
}

/** Newest-first catalog (stable order of NEWS_POSTS). */
export function listNewsPosts(): readonly NewsPost[] {
  return NEWS_POSTS;
}

export function getNewsPost(slug: string): NewsPost | undefined {
  return NEWS_POSTS.find((post) => post.slug === slug);
}

export function listNewsByCategory(category: NewsCategory): readonly NewsPost[] {
  return NEWS_POSTS.filter((post) => post.category === category);
}

export function formatNewsDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map((part) => Number(part));
  if (!year || !month || !day) return isoDate;
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatNewsCategory(category: NewsCategory): string {
  switch (category) {
    case "feature":
      return "Feature";
    case "capability":
      return "Capability";
    case "walkthrough":
      return "Walkthrough";
    case "direction":
      return "Direction";
  }
}

/** Build `/news` with optional category filter and docs referrer. */
export function newsIndexHref(options?: {
  category?: NewsCategory | null;
  fromDocs?: boolean;
}): string {
  const params = new URLSearchParams();
  if (options?.category) params.set("category", options.category);
  if (options?.fromDocs) params.set("from", "docs");
  const query = params.toString();
  return query ? `${NEWS_PATH}?${query}` : NEWS_PATH;
}

/** Build `/news/[slug]` preserving list context for back navigation. */
export function newsArticleHref(
  slug: string,
  options?: {
    category?: NewsCategory | null;
    fromDocs?: boolean;
  }
): string {
  const params = new URLSearchParams();
  if (options?.category) params.set("category", options.category);
  if (options?.fromDocs) params.set("from", "docs");
  const query = params.toString();
  return query ? `${NEWS_PATH}/${slug}?${query}` : `${NEWS_PATH}/${slug}`;
}
