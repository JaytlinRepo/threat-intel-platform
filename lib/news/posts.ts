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
    slug: "measuring-hash-verdict-accuracy",
    date: "2026-07-28",
    category: "walkthrough",
    title: "We measured our own hash verdicts. Here are the numbers.",
    dek: "The method, the results, the boundary we found in our own scoring — including the parts that don't flatter us.",
    heroImage: {
      src: "/news/proof.svg",
      alt: "Evidence from many sources measured against ground truth that doesn't touch the evidence.",
    },
    inlineImage: {
      src: "/news/see-why.svg",
      alt: "A single input swept across its range to map exactly where the verdict changes.",
      caption: "We held one real known-good file fixed and varied only its detection count — mapping the decision boundary directly, with no labeled data at all.",
    },
    body: [
      "Ask a threat intelligence vendor how often their verdicts are right and you will not get a number. You will get a confidence score, a methodology page, and a customer logo wall. The accuracy question — when your platform says a hash is malicious, how often is it, and how often does it say so about software that isn't — is almost never answered, by anyone, publicly. We think that's the wrong posture for a product whose entire output is a judgment. So we measured ours, and this is the write-up: the method, the results, the boundary we found in our own scoring, and what we still can't tell you.",
      "The hard part isn't measuring — it's not cheating. The obvious way to test a threat intel engine is to feed it known-bad indicators and count how many it flags. This is nearly worthless. If you label your test set from a public feed, and your engine's evidence includes vendors that ingest that same feed, then a \"correct\" verdict may only prove that two copies of the same source agree with each other. The label and the evidence share a lineage; you measure your own plumbing. The same trap exists on the benign side: label something \"known good\" because VirusTotal says it's clean, then score it using VirusTotal, and a clean result tells you nothing. So the first requirement was ground truth that does not touch the evidence.",
      "For benign, we used publisher attestation. Every known-good hash came from either a publisher's own signed checksum file — Mozilla's SHA256SUMS, Node's SHASUMS256.txt, the Wireshark and PuTTY signature files, Debian and Ubuntu ISO checksums — or Authenticode chain verification, where we downloaded the binary from source, confirmed the embedded signature digest matched the file, and verified the signing chain to Microsoft Root CA 2011. A code signature is publisher attestation cryptographically bound to the artifact; we treat it as a peer basis to a checksum file, not a weaker one. Notably, we did not use NSRL as the basis: we checked it as a secondary signal and it confirmed only 3 of 39 current mainstream binaries — it skews heavily toward older Windows software. We also deliberately excluded offensive security tooling. If our engine flags Mimikatz or Cobalt Strike, that is correct behavior, not a false positive.",
      "For malicious, we used MalwareBazaar — and here we have to be careful about what \"we measured\" even means. Our first passes sampled MalwareBazaar's live \"recent\" window, which rotates constantly: the exact hashes differ every run, so the numbers differ every run, and nothing tells you whether a change between two runs is our engine moving or the world moving. That is the same unpinned-instrument problem we warn analysts about, committed by us. So the citable measurement is a pinned corpus: 120 fresh submissions, frozen to disk with each sample's full condition at the moment we sampled it — first-seen date, family, the VirusTotal malicious / suspicious / harmless / undetected vector, the Triage detonation grade, and the resulting score, confidence and completeness. The manifest ships alongside this post. Re-run it in September and any drift is attributable, because the inputs are pinned and the pull is dated on both ends. We also ran an aged-sample arm — at least 21 days old, stratified by family and by whether the family operates on attacker-owned or victim infrastructure — but those figures came from the same rotating sampling and are not yet frozen the same way, so we are holding them until that corpus is pinned too.",
      "Here is the finding that shaped the whole methodology: a single blended accuracy figure is misleading for any threat intel product, including ours. Most malware hashes are already known to VirusTotal, so scoring those correctly mostly demonstrates that we can read a VirusTotal response. The interesting question is what happens in the window where VT hasn't caught up — the fresh, the targeted, the not-yet-submitted. So every recall number is reported twice: full recall, the verdict with all evidence including VirusTotal; and VT-blind recall, the same case re-scored with VirusTotal's evidence removed entirely, isolating what the rest of the engine concludes on its own. We also report two thresholds, because they mean different things operationally: investigate is a score of 200 or higher — surfaced to an analyst — and actionable is 500 or higher, sufficient to act on.",
      "Precision, across 61 known-good hashes: zero flagged, at either threshold, in both arms — 39 mainstream software hashes and 22 dual-use admin tools. Seven of the 39 returned no VirusTotal data at all, mostly Linux ISOs; we count those as abstentions rather than folding them into the pass rate, because \"we had nothing to say\" is not \"we correctly said clean.\" The honest true-negative count on arm one is 32, not 39. Five dual-use binaries drew at least one detection, but the heaviest real consensus we could source on legitimate software was PuTTY's GUI executable at 3 of 69 engines, which scored 43.7 — nowhere near the investigate bar.",
      "Recall — and we are publishing three different numbers for it, on purpose. Our first pass reported 97% at investigate and 97% at actionable on the fresh arm. A second pass — same method, freshly pulled corpus — read 85% and 78%. Today's pinned run, 119 scored hashes of the 120 sampled (one carried no scorable evidence once the label source was stripped), reads 77% at investigate and 60% at actionable with full evidence, falling to 64% and 41% VT-blind. The first two numbers are not wrong; they are uncitable. They came from corpora that no longer exist, pulled from a window that had rotated by the next run — and the twenty-point spread between the best and the pinned figure at investigate is exactly the measurement noise that pinning removes. Read the progression correctly: this is not a product getting worse, it is an instrument getting honest. The same engine, unchanged, scored all three corpora; the only thing that moved was our willingness to freeze the ruler. Only the third number is attached to a corpus you can inspect, pulled 2026-07-28, so only the third is the one we will stand behind. Publishing all three is the point: the gap between them is a live demonstration of what every unpinned accuracy claim quietly hides.",
      "A 77% investigate rate means 27 of 119 fresh samples did not clear the bar, and that number deserves a breakdown rather than a footnote, because two different stories hide inside it. We split the 27. For 21 of them, no source we query had anything to say yet: either no VirusTotal panel at all, or a panel that came back with zero detections, and no sandbox result either. Fifteen of those were fresh Mirai ELF variants — the kind of sample that exists for hours before anything fingerprints it. That is a coverage limit, not a scoring failure: on a stratum drawn deliberately from the newest submissions, a large share is genuinely invisible to everyone, us included. The other 6 are the honest scoring-side cases, where a signal existed and did not reach the bar. Four were suspicious-grade sandbox detonations, which we weight deliberately below a conclusive malicious detonation; two were one or two VirusTotal engines, beneath our three-engine noise floor. We think those calls are defensible — but they are calls, and they belong in the scoring column, not the coverage one. Stated the other way: of the 98 samples where any source carried a positive signal, 92 reached investigate — 94%. The 77% headline is what happens when you count the samples nothing had seen yet; the 94% is what happens when there was anything at all to score. On the population this product exists to serve, that distinction is the whole story.",
      "That VT-blind actionable figure — 41% — is not a free-standing statistic. It equals, exactly, the rate at which a sandbox detonation returned a conclusive malicious grade: 49 of 119 hashes on both counts, and on the pinned corpus we confirmed it is not just the same rate but literally the same 49 hashes carrying both metrics. And the rate identity is not new: it held on our earlier unpinned arms too — 42% against 42% on one, 48% against 48% on another. A relationship that survives three independently sampled corpora and then resolves to exact set membership is not a coincidence in one sample; it is the architecture stating a fact about itself. With VirusTotal removed, sandbox behavior is the only evidence class in our model that independently reaches actionable on a file hash; nothing else gets there alone. That is the honest scope of our independent contribution on hashes — and it makes expanding detonation coverage the single highest-value evidence investment we can make on this indicator class, which is how we are now treating it. On the roughly 41% of samples where detonation is conclusive, we reach an actionable verdict without VirusTotal. On the rest, we do not.",
      "Sampling has a structural weakness: you can only measure the cases you can find. Our benign set topped out at 4.3% detection consensus, which means it could not have produced a false positive regardless of how our engine behaved. A clean result on a population incapable of failing is arithmetic, not evidence. So we stopped sampling and did something else: we took a real known-good binary with its real evidence — ProcDump, genuinely 0 of 70 — held every attribute fixed, and varied only the VirusTotal detection count through the same code path the live enrichment uses, then recomputed. This maps the decision boundary directly, and requires no labeled data at all.",
      "The sweep put the cliff in a stark place: 5 of 70 engines (7.1%) scored 47.6, but 6 of 70 (8.6%) jumped straight to 500 — and 11 of 70, and 70 of 70, all scored exactly 500 too. Three things fell out of this, and two of them were problems. The boundary tracks ratio, not count — we confirmed it on a second panel size, where 5 of 59 produced the identical cliff at 8.5%. The threshold was 8%, not 15%: our meaningful-detection gate fires at three or more engines and eight percent of panel, where we had assumed the operative threshold was the strong-detection band at 15%. And above the bar, all resolution was lost — a marginal six-engine detection scored identically to unanimous agreement across all seventy. That's wrong under any policy. Six detections at 8% is very often a cluster of correlated generic-heuristic signatures, one or two independent opinions wearing six hats; seventy is genuine multi-vendor confirmation. Collapsing both to the same number discards real information.",
      "So we split the band. A lone marginal detection — meaningful at ≥8% of panel but not strong at ≥15%, with no second independent evidence dimension — now resolves to investigate rather than actionable. Strong lone consensus is unchanged. Any case with two independent dimensions is unchanged. One detail matters for honesty here: the gate counts engines that return malicious or suspicious, not malicious alone, because that ratio is what the code actually thresholds on. On this pinned malware population the distinction changed nothing — every sample's suspicious count was zero, so the two ratios were identical — but that is a property of an unambiguous-malware population, not of the gate. On adware, riskware, and lightly-packed installers the suspicious count is routinely nonzero and the two ratios diverge; the panel we quote has to be the one the engine uses, and precision on that mixed population is a blind spot we have not measured. Before shipping the split we priced its recall cost — and this is where we correct ourselves in public. Our first write-up called the 8–15% marginal band a \"no-man's-land.\" That was wrong, and we softened it once already to \"sparse — 2 of 120.\" The pinned corpus puts the honest figure higher still: 4 of 119 samples land in the marginal band. Two of them cleared actionable anyway, each carried there by a malicious sandbox detonation as a genuine second dimension — the split leaves those untouched. The other two are exactly the case the split exists for: a lone marginal detection with nothing behind it, now resolving to investigate rather than actionable. So the band is not empty and it is not a no-man's-land; it is sparse but real, and it holds precisely the lone-signal pattern the change was built to catch. Downgrading it cost zero actionable recall, because the only marginal-band cases that reached actionable did so on a second dimension the split does not touch.",
      "Three limitations, stated plainly. Our precision figure is a floor, not a measurement: zero false positives across 61 hashes is a true statement about a population that could not have produced one. The false positives that worry us live in a population we could not source — packed and crypter-protected legitimate installers, older dual-use tools before vendor allowlisting caught up, remote-access software redistributed in abuse campaigns, signed drivers for gaming and overclocking utilities. Second, the band split cost us nothing, but it hasn't yet been shown to catch anything; the only two lone-marginal cases it touched in our sample were already below actionable, so this is a safe change, not a demonstrated improvement. Third, we have no lead-time claim on hashes, and probably never will — for a MalwareBazaar sample, our evidence and everyone else's begins when somebody submits the file. Lead time is a meaningful question for infrastructure, domains and IPs, where certificate transparency logs and passive DNS record activity before weaponization, and that's where we're measuring next.",
      "Why publish this? Two reasons. The first is that a verdict you can't audit isn't worth much — we ask analysts to defend assessments to auditors, clients, and occasionally counsel, and a platform that contributes to those assessments should be able to state what its numbers mean, where its thresholds sit, and where it's blind. \"Reproducible\" and \"explainable\" are easy to put on a website; the test is whether the vendor will publish a figure that isn't flattering. The second is more practical: every number above came from finding something wrong. The 8% threshold was not where we thought it was. The resolution loss above the bar was invisible until we swept it. Measurement that only confirms what you believed isn't measurement. We'll publish the infrastructure numbers when we have them, including the ones that don't flatter us.",
    ],
    highlights: [
      "Ground truth that doesn't leak: benign hashes from publisher checksums and Authenticode chains, never VirusTotal or NSRL; malicious from a pinned MalwareBazaar corpus — 120 hashes frozen to disk with each sample's condition at sampling, published as a manifest.",
      "We publish three recall numbers for the same test — 97/97, 85/78, and the pinned 77/60. The first two came from a corpus that rotated between runs; only the pinned one is citable. The drop isn't the product getting worse, it's the instrument getting honest.",
      "The 77% investigate rate breaks into 21 coverage misses (nothing had seen the sample yet — mostly fresh Mirai) and 6 scoring calls. When any source carried a positive signal, recall was 94% (92 of 98).",
      "VT-blind actionable recall equals sandbox-detonation co-occurrence exactly — 49 of 119, 41%, the same 49 hashes — and the rate held across three independent corpora. Detonation is our entire independent actionable signal on hashes; expanding it is the highest-value evidence investment we can make.",
      "We swept a real clean file's detection count to map the boundary directly, found the cliff at 8% with all resolution lost above it, and split the band at zero actionable recall cost.",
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
