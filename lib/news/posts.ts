/**
 * Public Product News / Learn catalog for `/news`.
 * Longer-form capability and direction pieces — not the Releases changelog.
 * Newest first. Operator-authored stories live in this file.
 * The Blog tab is the only CMS exception (see docs/decisions.md).
 */

export const NEWS_PATH = "/news";

export const NEWS_CATEGORIES = [
  "feature",
  "capability",
  "walkthrough",
  "direction",
] as const;

export type NewsCategory = (typeof NEWS_CATEGORIES)[number];

export const NEWS_TABS = [...NEWS_CATEGORIES, "blog"] as const;
export type NewsTab = (typeof NEWS_TABS)[number];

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

/**
 * Structured content blocks for long pieces that need headings and tables to
 * stay scannable. A post supplies EITHER `body` (legacy flat paragraphs) or
 * `sections` (blocks); the renderer prefers `sections` when present.
 */
export type NewsBlock =
  | { kind: "heading"; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "image"; image: NewsImage }
  | {
      kind: "table";
      columns: string[];
      rows: string[][];
      /** When true, the first column is a row header (left-aligned label). */
      rowHeader?: boolean;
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
  /** Optional second image, placed after the second paragraph (legacy body only). */
  inlineImage?: NewsImage;
  /** Legacy flat-paragraph body. Supply this OR `sections`. */
  body?: string[];
  /** Structured heading/paragraph/table/image blocks. Preferred for long pieces. */
  sections?: NewsBlock[];
  highlights?: string[];
  links?: NewsPostLink[];
};

/** Operator-authored posts go here (newest first). */
export const NEWS_POSTS: readonly NewsPost[] = [
  {
    slug: "the-clock-is-an-input",
    date: "2026-07-30",
    category: "walkthrough",
    title: "The clock is an input: how an unpinned timestamp lied to us four times",
    dek: "A scoring engine that weighs evidence by age has a second input besides the evidence — the clock. We hit the same bug four times before we named it, and every time it returned a plausible number instead of an error.",
    sections: [
      {
        kind: "paragraph",
        text: "If a verdict depends on how old the evidence is, then the instant you evaluate \"now\" is an input to the score, exactly like the evidence is. The difference is that everyone pins the evidence and almost nobody pins the clock. An input nobody pins will eventually lie — and because it produces a number rather than a crash, it lies quietly.",
      },
      {
        kind: "paragraph",
        text: "We caught this four times across one body of work, and it took the fourth to name the class. A calibration gate scored fixed-date test evidence against the wall clock, silently applying weeks of time-decay to frozen inputs; the accuracy figure drifted with the calendar and happened to peak — 0.95 against a true 0.48 — on the exact day we looked at it. A recall measurement read near-zero when the real rate was an order of magnitude higher. An enrichment loop sampled its clock before it ran. And a frozen evidence snapshot re-scored from 314 to 49, because the clock was sampled a few seconds before enrichment stamped the evidence, so the strongest rows were dated after the scoring instant and dropped.",
      },
      {
        kind: "paragraph",
        text: "The tell is that none of these threw an error. The filter that dropped the strong rows wasn't broken — discarding evidence asserted after the scoring instant is exactly what \"score as of time T\" means, and the historical-replay machinery depends on it. The bug was upstream every time: sampling T before the work that produced the evidence. A crash gets fixed the same day. A plausible-but-wrong number gets shipped, cited, and built upon.",
      },
      {
        kind: "paragraph",
        text: "The durable fix isn't to catch the drop; it's to make it impossible. Derive the clock from the data instead of from a separate wall-clock read: score at the newest evidence timestamp plus a hair, and no row can ever fall after the clock. Pin the clock in tests so this week's number is comparable to last week's. The lesson travels well beyond threat intelligence — if your system has a time parameter, the clock is an input: pin it, validate it, and never sample it before the work it measures.",
      },
    ],
    links: [
      {
        href: "/news/malwarebazaar-listing-time-detection-gone",
        label: "Related field note: what a vanished API field costs",
      },
    ],
  },
  {
    slug: "malwarebazaar-listing-time-detection-gone",
    date: "2026-07-30",
    category: "walkthrough",
    title: "Field note: MalwareBazaar's API no longer carries listing-time detection",
    dek: "A short negative result for anyone reconstructing hash lead-time. The VirusTotal ratio recorded when a sample was listed is gone from the query API — zero of forty samples carried it. We're publishing the dead end so you don't have to find it yourself.",
    sections: [
      {
        kind: "paragraph",
        text: "We were reconstructing lead-time: not \"is this hash malicious today,\" but \"would we have flagged it at first-seen, before coverage caught up.\" Answering that honestly needs a point-in-time signal — what detection looked like the moment a sample was listed, not what it looks like now that every aggregator has had weeks to ingest it. The obvious source is MalwareBazaar, which records a first-seen date on every sample.",
      },
      {
        kind: "paragraph",
        text: "The first-seen date is still there. The listing-time detection ratio is not. Across 40 sampled entries, zero carried the VirusTotal figure that used to be recorded at submission. The query API returns current metadata; the historical detection panel — the one number that would tell you how thin coverage was on the day the sample appeared — is no longer exposed.",
      },
      {
        kind: "paragraph",
        text: "The consequence is worth stating plainly, because it's a trap. Score a MalwareBazaar sample \"as of first-seen\" without that field and you haven't replayed history — you've scored today's evidence and stapled a historical label onto it. Current vendor state reflects today's coverage, so the result looks like strong retroactive recall when it's really just present-day agreement. You can still get real value from first-seen — lead-time context, and strict-independent recall measured on evidence that doesn't launder the label — but you cannot reconstruct the detection panel as it stood at listing from this API. If you're building hash lead-time work on it, budget for that gap up front.",
      },
    ],
    links: [
      {
        href: "/news/measuring-hash-verdict-accuracy",
        label: "How we measure hash-verdict accuracy without cheating",
      },
    ],
  },
  {
    slug: "measuring-hash-verdict-accuracy",
    date: "2026-07-29",
    category: "walkthrough",
    title: "We measured our own hash verdicts, found three defects, and fixed them",
    dek: "Three defects the measurement found in our own scoring, and what we changed to fix them — including the claims we had to retract.",
    heroImage: {
      src: "/news/proof.svg",
      alt: "Evidence from many sources measured against ground truth that doesn't touch the evidence.",
    },
    sections: [
      {
        kind: "paragraph",
        text: "Ask a threat intelligence platform how often its verdicts are right and you rarely get a number — you get a confidence score, a methodology page, and a customer list. The accuracy question is almost never answered publicly by anyone in the category: when this platform says a hash is malicious, how often is it, and how often does it say so about software that isn't? So we measured ours. Here is the method, the results, three defects it exposed in our own scoring, and the claims we had to retract along the way.",
      },
      { kind: "heading", text: "The hard part isn't measuring. It's not cheating." },
      {
        kind: "paragraph",
        text: "Feed an engine known-bad indicators and count the hits, and you learn almost nothing. If you label your test set from a public feed and your engine's evidence includes vendors that ingest that same feed, a \"correct\" verdict may only prove that two copies of one source agree with each other. The label and the evidence share a lineage — you've measured your own plumbing. The same trap exists on the benign side. So the first requirement was ground truth that never touches the evidence.",
      },
      { kind: "heading", text: "Ground truth that doesn't leak" },
      {
        kind: "paragraph",
        text: "Every benign hash came from publisher attestation — either the vendor's own signed checksum file (Mozilla's SHA256SUMS, Node's SHASUMS256.txt, Wireshark, PuTTY, Debian and Ubuntu ISO checksums) or Authenticode verification, downloading from source and verifying the signing chain to Microsoft Root CA 2011. We did not use NSRL: it confirmed only 3 of 39 current mainstream binaries, skewing heavily toward older Windows software. We also excluded offensive security tooling — flagging Mimikatz or a C2 framework is correct behavior, not a false positive.",
      },
      {
        kind: "paragraph",
        text: "Every malicious hash came from a public malware repository, pinned as a fixed corpus with each sample's condition recorded at sampling time — first-seen date, family, detection counts, sandbox verdict — so a future re-run can tell \"our engine changed\" apart from \"the world changed.\" That pinning is the subject of a correction later in this post.",
      },
      { kind: "heading", text: "Why we report two régimes, never one number" },
      {
        kind: "paragraph",
        text: "Most malware hashes are already known to the major aggregator, so scoring those correctly mostly proves we can read an API response. What matters is the window where coverage hasn't caught up — fresh, targeted, not yet submitted. So every recall figure is reported twice: full (all evidence) and blind (the same case re-scored with the aggregator removed). Two thresholds, too: investigate is a score of 200+ (surfaced to an analyst); actionable is 500+ (sufficient to act on).",
      },
      { kind: "heading", text: "The numbers" },
      {
        kind: "paragraph",
        text: "Precision: across 61 known-good hashes — 39 mainstream binaries and 22 dual-use admin tools — zero false positives at either threshold. Seven mainstream hashes returned no aggregator data (mostly Linux ISOs); we count those as abstentions, not clean passes, so the honest true-negative count is 32. The heaviest real consensus we could source on legitimate software was PuTTY's GUI executable at 3 of 69 engines — a score of 43.7, nowhere near the investigate bar.",
      },
      {
        kind: "table",
        caption: "Recall — 119 scored samples from a pinned corpus of 120.",
        columns: ["", "Investigate", "Actionable"],
        rowHeader: true,
        rows: [
          ["Full recall", "77% (92/119)", "60% (71/119)"],
          ["Blind recall", "64%", "41%"],
        ],
      },
      {
        kind: "paragraph",
        text: "That 77% is mostly a fact about the corpus. Of the 27 misses, 21 were coverage — no source had anything yet, and ~15 of those were fresh Linux IoT variants only hours old. Just 6 were scoring calls: four suspicious-grade sandbox results (weighted below malicious-grade) and two under our three-engine floor. The more useful number: of the 98 samples where any source carried a positive signal, 92 reached investigate — 94%.",
      },
      {
        kind: "paragraph",
        text: "Sandbox detonation co-occurred on 41% of samples (49 of 119) — the exact same rate, and the exact same 49 hashes, as blind actionable recall. That identity has now held across three independently sampled corpora. With the aggregator removed, sandbox behavior is the only evidence class that reaches actionable on a hash alone. That is the honest scope of our independent contribution, and it points straight at where our next evidence investment belongs.",
      },
      { kind: "heading", text: "Mapping our own decision boundary, with zero labels" },
      {
        kind: "paragraph",
        text: "Sampling can only measure cases you can find — our benign set topped out at 4.3% detection consensus, a population incapable of producing a false positive. So we stopped sampling. We took a real known-good binary with its real evidence (ProcDump, genuinely 0 of 70), held every attribute fixed, and varied only the detection count through the same code path live enrichment uses. This maps the boundary directly, with no labeled data at all.",
      },
      {
        kind: "image",
        image: {
          src: "/news/see-why.svg",
          alt: "A single input swept across its range to map exactly where the verdict changes.",
          caption: "One real known-good file held fixed, detection count swept — the decision boundary mapped directly, with no labeled data.",
        },
      },
      {
        kind: "table",
        caption: "The sweep put the cliff at 8%, with all resolution lost above it.",
        columns: ["Detections", "Ratio", "Score", "Confidence"],
        rows: [
          ["5 / 70", "7.1%", "47.6", "55%"],
          ["6 / 70", "8.6%", "500", "52%"],
          ["11 / 70", "15.7%", "500", "52%"],
          ["70 / 70", "100%", "500", "52%"],
        ],
      },
      {
        kind: "paragraph",
        text: "Three defects fell out of it — all invisible to sampling, because the populations that trigger them don't naturally occur.",
      },
      { kind: "heading", text: "Defect 1 — the threshold was not where we thought" },
      {
        kind: "paragraph",
        text: "Our meaningful-detection gate fires at ≥3 engines and ≥8% of panel; we had assumed the operative threshold was the strong band at 15%. It wasn't — and the boundary tracks ratio, not count (5 of 59 produced the identical cliff at 8.5%). Worse, investigate and actionable were crossed simultaneously: a marginal six-engine detection went straight to actionable, with no investigate-first tier for hashes at all. So we split it — a lone marginal detection (≥8% but not ≥15%, with no second dimension) now resolves to investigate. We priced the recall cost against all 120 malicious samples first: zero. Malware doesn't populate that band; the marginal cases that reached actionable did so on a second dimension the split leaves untouched.",
      },
      { kind: "heading", text: "Defect 2 — all resolution was lost above the bar" },
      {
        kind: "paragraph",
        text: "A marginal six-engine detection scored identically to unanimous agreement across all seventy — wrong under any policy. Six detections at 8% is often correlated generic-heuristic signatures, one or two opinions wearing six hats; seventy is genuine multi-vendor confirmation. A lone strong consensus now ramps by detection ratio instead of pinning flat, with a ceiling deliberately below critical so only a second independent dimension can reach critical.",
      },
      {
        kind: "table",
        caption: "Score now tracks consensus strength across the strong band. Full calibration gate green.",
        columns: ["Ratio", "Before", "After"],
        rowHeader: true,
        rows: [
          ["15.7%", "500", "502"],
          ["42.9%", "500", "582"],
          ["100%", "500", "750"],
        ],
      },
      { kind: "heading", text: "Defect 3 — confidence was discarding information it already had" },
      {
        kind: "paragraph",
        text: "Confidence sat flat at 52% across 8.6%, 15.7%, and 100% — even though the underlying source confidence climbs from 0.47 to 0.95 across that range, computed and then thrown away by a fixed cap. Verdict confidence for a lone dimension is now pinned to that source confidence (still below what a two-dimension case can reach), lifting from 55% to 68% in the strong band. It stays flat within the band on purpose: source confidence genuinely saturates there. The score varies because consensus strength varies; confidence doesn't, because certainty about that single source doesn't. All three fixes shipped together against a green calibration gate.",
      },
      { kind: "heading", text: "What actually improved" },
      {
        kind: "paragraph",
        text: "None of this moved recall — that was the point. The fixes correct the shape of the verdict, not the count of hashes we catch: a lone strong consensus used to report the same score and the same confidence whether one band flagged it or all seventy did, and a marginal detection skipped the investigate tier entirely. After the fix, the score and confidence carry the information the evidence already contained, and recall on the pinned corpus is unchanged by design.",
      },
      {
        kind: "table",
        caption: "Three defects, one view. Recall held constant on purpose; the resolution is what improved.",
        columns: ["", "Before", "After"],
        rowHeader: true,
        rows: [
          ["Marginal detection (8–15%)", "Straight to actionable", "Investigate first"],
          ["Score, strong band (16→100%)", "Flat 500", "502 → 750 by consensus"],
          ["Confidence, strong band", "52–55%, flat", "Up to 68%, tracks source"],
          ["Recall (pinned corpus)", "77% / 60%", "77% / 60%, unchanged"],
        ],
      },
      { kind: "heading", text: "The corrections we had to publish about ourselves" },
      {
        kind: "paragraph",
        text: "Our first measurement runs weren't reproducible, and we didn't notice for a while. The malware corpus was pulled live from a rotating feed, so each run drew a different population — three readings of \"the same\" metric. The engine was unchanged across all three; only the corpus moved. This isn't a product getting worse, it's an instrument getting honest — and it's why the pinned corpus ships with this post.",
      },
      {
        kind: "table",
        caption: "Same engine, three corpora. Only the pinned run is citable.",
        columns: ["Run", "Investigate", "Actionable"],
        rowHeader: true,
        rows: [
          ["First (unpinned)", "97%", "97%"],
          ["Reconciliation (unpinned)", "85%", "78%"],
          ["Pinned corpus (citable)", "77%", "60%"],
        ],
      },
      {
        kind: "paragraph",
        text: "We also retracted a claim: an earlier version said the 8–15% band was empty. It isn't — the pinned corpus holds four of 119 there, two of them lone-signal cases. Sparse, not empty. And we found an inconsistency in our own reporting axis: our engine bands on malicious plus suspicious, while an early script counted malicious only. They coincided exactly here (suspicious counts were zero across all 120), but they diverge on adware, PUPs, and packed installers — the population where our precision blind spot lives.",
      },
      { kind: "heading", text: "What we still don't know" },
      {
        kind: "paragraph",
        text: "Our precision figure is a floor, not a measurement — zero false positives across a population that couldn't have produced one. The FPs that worry us live in a population we couldn't source: packed legitimate installers, older dual-use tools before allowlisting, redistributed remote-access software, signed gaming and overclocking drivers. The band split cost nothing but hasn't been shown to catch anything. And our malicious corpus is Linux-IoT-heavy while our sandbox backend is Windows-oriented, so part of the 77% reflects samples our detonation path structurally can't reach. We have no lead-time claim on hashes, and likely never will — for a repository sample, everyone's evidence begins when someone submits the file. Lead time is a question for infrastructure — domains and IPs, where certificate transparency and passive DNS record activity before weaponization — and that's what we're measuring next.",
      },
      { kind: "heading", text: "Why publish this" },
      {
        kind: "paragraph",
        text: "A verdict you can't audit isn't worth much. We ask analysts to defend assessments to auditors, clients, and occasionally counsel; a platform that contributes to those should be able to state what its numbers mean, where its thresholds sit, and where it's blind. \"Reproducible\" and \"explainable\" are easy to put on a website — the test is whether the vendor will publish a figure that isn't flattering, and a correction when they get one wrong. The measurement also paid for itself: every defect above was invisible to a 500-case internal suite, and holding real evidence fixed while sweeping one input found all three in an afternoon. Any team can run it against any scoring system — including the one you're currently using.",
      },
      {
        kind: "paragraph",
        text: "Method notes: benign ground truth is publisher checksums and Authenticode chains — never a detection aggregator, never NSRL. Malicious ground truth is a public-repository listing, pinned with each sample's condition at sampling. Blind figures remove aggregator evidence and re-score the same case. Both corpora ship with this post. Scoring is deterministic evidence algebra — the same evidence produces the same verdict, with no language model in the judgment path.",
      },
    ],
    highlights: [
      "Ground truth that doesn't leak: benign hashes from publisher checksums and Authenticode chains, never a detection aggregator, never NSRL; malicious from a pinned public-repository corpus of 120 hashes, frozen with each sample's condition at sampling and shipped alongside this post.",
      "Precision: zero false positives across 61 known-good hashes — but it's a floor, not a measurement, because nothing in that population approached the 8% detection gate.",
      "Recall on the pinned corpus: 77% investigate / 60% actionable full, 64% / 41% blind. The 77% breaks into 21 coverage misses (mostly fresh Linux IoT) and 6 scoring calls; where any source carried a signal, recall was 94% (92 of 98).",
      "Blind actionable recall equals sandbox-detonation co-occurrence exactly — the same 49 of 119 hashes, an identity that held across three independent corpora. Detonation is our entire independent actionable signal on hashes.",
      "Sweeping one real clean file's detection count mapped the boundary directly and exposed three defects — misplaced threshold, lost resolution above the bar, flat confidence — all three now fixed against a green calibration gate.",
    ],
    links: [
      { href: "/home", label: "See the platform" },
      { href: "/lookup", label: "Try a lookup" },
    ],
  },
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

export function isNewsTab(value: string): value is NewsTab {
  return (NEWS_TABS as readonly string[]).includes(value);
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

export function formatNewsCategory(category: NewsTab): string {
  switch (category) {
    case "feature":
      return "Features";
    case "capability":
      return "Capabilities";
    case "walkthrough":
      return "Walkthroughs";
    case "direction":
      return "Directions";
    case "blog":
      return "Blog";
  }
}

/** Index intro on All. Tab copy lives in NEWS_TAB_INTROS. */
export const NEWS_ALL_INTRO =
  "Features, capabilities, walkthroughs, and directions — how the product works and how to use it.";

export const NEWS_TAB_INTROS: Record<NewsTab, string> = {
  feature:
    "What shipped as its own surface — Lookup, the agent, and the pieces you can open and use.",
  capability:
    "How the product reasons under a verdict — scoring, evidence, and what rises when something gets through.",
  walkthrough:
    "Worked examples and field notes — how to read a verdict, how we measured ourselves, and what those measurements found.",
  direction:
    "Where the product is headed: how scoring, evidence, and the analyst workflow should work — not a changelog.",
  blog:
    "Research projects and analysis from practitioners who do this work — the method, the evidence, and the conclusions they will put their name on.",
};

export function newsTabIntro(tab: NewsTab): string {
  return NEWS_TAB_INTROS[tab];
}

/** Index heading: All stays News; every other tab uses its own name. */
export function newsIndexHeading(tab: NewsTab | null): string {
  return tab ? formatNewsCategory(tab) : "News";
}

/** Build `/news` with optional category filter and docs referrer. */
export function newsIndexHref(options?: {
  category?: NewsTab | null;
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
    category?: NewsTab | null;
    fromDocs?: boolean;
  }
): string {
  const params = new URLSearchParams();
  if (options?.category) params.set("category", options.category);
  if (options?.fromDocs) params.set("from", "docs");
  const query = params.toString();
  return query ? `${NEWS_PATH}/${slug}?${query}` : `${NEWS_PATH}/${slug}`;
}
