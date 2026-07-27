// Corpus version + changelog — versions the calibration corpus ALONGSIDE the
// scoring engine, recording for each change the pre/post gate numbers and the
// RATIONALE for expected movement. This exists because a bare bucketAccuracy
// number is uninterpretable on its own: whether a drop is a regression or a
// deliberate label correction depends on WHY the corpus (or the engine) moved.
//
// Rule: any change that is expected to move gate numbers — a scoring-engine
// change OR a corpus relabel — appends an entry here BEFORE the change lands,
// with pre numbers filled and post numbers filled once measured. Never silently
// retune the corpus to a target; record the movement and its justification.

export interface CorpusVersionEntry {
  version: string;
  date: string; // ISO date the entry was authored
  /** Human ref for the engine state this corpus version pairs with. */
  engineRef: string;
  /** Rubric-gate bucketAccuracy before the change (null if brand-new). */
  preBucketAccuracy: number | null;
  /** Rubric-gate bucketAccuracy after the change (null until measured). */
  postBucketAccuracy: number | null;
  /** When an entry bundles an ENGINE change AND a corpus RELABEL that offset each
   *  other, this records the gate AFTER the engine change but BEFORE the relabel —
   *  so a deliberate band retirement is never hidden behind a net-zero pre==post.
   *  A pre==post with a non-null value here means "moved, then moved back", not
   *  "nothing happened". Null when the entry is engine-only or relabel-only. */
  engineOnlyBucketAccuracy?: number | null;
  /** Oracle-track direction accuracy before/after (the reality check). */
  preOracleDirectionAccuracy: number | null;
  postOracleDirectionAccuracy: number | null;
  /** WHY movement is expected, and how deliberate diffs are told from regressions. */
  rationale: string;
}

/** Current corpus version. Bump when a CorpusVersionEntry is added. */
export const CORPUS_VERSION = "1.8.0";

/** Append-only changelog, newest last. */
export const CORPUS_CHANGELOG: CorpusVersionEntry[] = [
  {
    version: "1.0.0",
    date: "2026-07-07",
    engineRef: "dev @ retune baseline (DEFAULT_SCORING_PARAMS retune to 0.912)",
    preBucketAccuracy: 0.762,
    postBucketAccuracy: 0.912,
    preOracleDirectionAccuracy: null,
    postOracleDirectionAccuracy: null,
    rationale:
      "Baseline. The 500-case gate is 100% rubric-labeled (analyst-rubric.ts): " +
      "every expectedBucket is a hand-authored judgment, not an observed outcome, " +
      "and the rubric shares thresholds with the engine. So this bucketAccuracy " +
      "measures agreement with a consanguineous rubric, NOT accuracy. The only " +
      "observed-outcome labels live in the separate oracle-anchored track (9 cases).",
  },
  {
    version: "1.1.0",
    date: "2026-07-26",
    engineRef: "branch: current worktree (pre step-1 composable-floor refactor)",
    // This branch measures 0.776 on the rubric gate (the retune to 0.912 is NOT
    // in this branch's history). Recorded so the movement is attributable.
    preBucketAccuracy: 0.776,
    postBucketAccuracy: 0.776,
    preOracleDirectionAccuracy: null,
    postOracleDirectionAccuracy: null,
    rationale:
      "Provenance audit + tagging (no engine change). Added labelProvenance to " +
      "every case; no expectedBucket changed, so post == pre (0.776, a true no-op). " +
      "EXPECTED next movement is recorded in 1.2.0 (step-1 composable floor).",
  },
  {
    version: "1.2.0",
    date: "2026-07-26",
    engineRef: "branch: current worktree (step-1 composable malicious-evidence floor)",
    // Pre-step-1 same-branch baseline measured 0.826, NOT the 0.776 recorded in
    // 1.1.0: the corpus drifted upward between the two entries due to concurrent,
    // UNRELATED corpus work in this worktree (the syn_grid_abuse_vt_* IP grid +
    // live_ip_* additions from other in-flight sessions). That drift is not
    // attributable to step-1.
    //
    // TWO movements, recorded separately — NOT one net-zero figure. Reporting only
    // pre==post would be indistinguishable from the retuning we were told not to do:
    //   (a) ENGINE change retired the strong-lone-VT→critical band  → 0.826 → 0.824
    //       (syn_hash_vt_strong now diverges from its critical label)
    //   (b) LABEL correction on that same rubric_override case       → 0.824 → 0.826
    //       (critical→high, the band the retired step-bonus had pinned)
    // The offset is real and deliberate; it is not "no movement".
    preBucketAccuracy: 0.826,
    engineOnlyBucketAccuracy: 0.824,
    postBucketAccuracy: 0.826,
    preOracleDirectionAccuracy: null,
    postOracleDirectionAccuracy: null,
    rationale:
      "Step-1: retired the flat hashVendorConsensusBonus + hash-critical + " +
      "standalone-detonation floors, replaced by one composable malicious-evidence " +
      "floor with VT/detonation PARITY (1 independent dimension → high, 2 → " +
      "critical). A/B against the same-branch baseline isolates ONE moved case: " +
      "syn_hash_vt_strong (strong lone VT). MOVEMENT (a): the engine change alone " +
      "dropped it critical→high (0.826→0.824) — a DELIBERATE band retirement, the " +
      "whole point of step-1. MOVEMENT (b): its label was corrected critical→high " +
      "(0.824→0.826) because that case is rubric_override — its 'critical' was " +
      "pinned to the retired step-bonus, not derived by the rubric (which calls " +
      "strong-single-vendor 'medium'), and the correction was pre-registered in " +
      "1.1.0. The two offset to pre==post, but they are two distinct, individually- " +
      "justified moves, not a no-op. 0 hard-constraint violations, 0 oracle-track " +
      "direction flips. SEPARATELY: the absolute 0.826 sits below the 0.90 gate for " +
      "a reason UNRELATED to step-1 — ~87 IP/domain cases from the concurrent grid/ " +
      "live additions. Those are UNDER INVESTIGATION (real IP/domain defect vs. " +
      "wrong grid labels — not assumed benign); not retuned here either way. NOTE: " +
      "0.826 is agreement with a consanguineous rubric (0% observed), so it is a " +
      "diagnostic, NOT a steering target — chasing it >0.90 optimizes rubric- " +
      "agreement, which the rubric header itself flags as having blocked a real C2 fix.",
  },
  {
    version: "1.3.0",
    date: "2026-07-26",
    engineRef: "branch: current worktree (UNCHANGED — label-only correction, zero scoring math)",
    // Resolves the "~87 IP/domain cases UNDER INVESTIGATION" the 1.2.0 entry deferred.
    // Verdict of the investigation: WRONG GRID LABELS, not an engine defect. The
    // rubric labeled a single strong vendor dimension "medium"; the engine (post-
    // retune) scores it "low" (~143–151, below the 200 floor). This is a pure LABEL
    // correction — analyst-rubric.ts derivation only — NO DEFAULT_SCORING_PARAMS or
    // scoring-engine change. Confirmed: the full scoring/calibration suite is green
    // with zero engine edits.
    preBucketAccuracy: 0.776,
    engineOnlyBucketAccuracy: null,
    postBucketAccuracy: 0.934,
    preOracleDirectionAccuracy: null,
    postOracleDirectionAccuracy: null,
    rationale:
      "THE DESK CALL (\"the 62\", now 92 medium=>low after grid growth): a lone " +
      "AbuseIPDB 75–99% with zero corroboration does NOT deserve Medium — it is an " +
      "actionable lead, a Low. The naive rubric grid disagreed with the engine on 92 " +
      "single-strong-vendor cases; the grid labels were the naive ones. Corrected the " +
      "shared derivation (deriveExpectedBucket + deriveMatrixExpectedBucket) so that: " +
      "(1) a single strong vendor dimension without corroboration is LOW; " +
      "(2) the ONLY single-vendor case that clears Medium alone is a MAXIMAL AbuseIPDB " +
      "100% (matching the engine's deliberate retune, which lifts 100%→~207 but leaves " +
      "75/87% below the floor); (3) 'corroboration' is now counted in STRONG independent " +
      "dimensions (abuse≥75 / VT≥15% / campaign-malware / GreyNoise-malicious), so a " +
      "weak 2% VT can no longer manufacture a false Medium via raw supportingSources≥2. " +
      "Result 0.776→0.934 (>0.90 gate). This is NOT retuning-to-target: the engine was " +
      "untouched; the labels were moved TOWARD the engine's already-shipped judgment. " +
      "The residual ~33 divergences are DELIBERATELY LEFT VISIBLE because they are " +
      "genuine, not naive: (a) high=>medium on corroborated live cases (fin7, lookup " +
      "hot, abuse high) = the engine UNDER-scoring multi-dimension consensus — a real " +
      "finding to keep, not mask; (b) benign=>low on trace-noise (censys, shodan); " +
      "(c) a handful of abuse=100-with-clean-VT boundary cases where the analyst says " +
      "Medium (maximal community confidence) but the engine dampens to Low on the clean " +
      "VT — desk-debatable, kept as an honest disagreement. " +
      "EPISTEMIC HONESTY (do not read 0.934 as a quality gain): the increase is " +
      "DEFINITIONALLY LABEL-SIDE. The rubric was already consanguineous (it imports " +
      "the engine's SCORE_FLOOR_* + threshold constants); this change moved its " +
      "JUDGMENTS toward the engine's output too, so 0.934 is a tighter diff between " +
      "two heuristics that now share MORE DNA than yesterday — NOT evidence the engine " +
      "is more accurate. Provenance remains 0% observed; the number cannot rise above " +
      "INTERNAL CONSISTENCY until the oracle track returns a non-null malicious recall. " +
      "This entry does NOT retire the gate as a concern. In particular, pinning the " +
      "lone-vendor Medium exception at AbuseIPDB=100% because that is where the retune " +
      "happens to land is itself FITTING-LABEL-TO-MECHANISM — the same move as the " +
      "retired syn_hash_vt_strong critical override — and is flagged as such, not " +
      "presented as validation. 0 hard-constraint violations; oracle track untouched " +
      "(no engine change). " +
      "DETONATION GUARD (same date, still label-only, zero scoring math): the " +
      "single-strong-vendor→Low rule is a REPUTATION rule and must not be applied to " +
      "OBSERVATION. A confirmed-malicious sandbox detonation is a single dimension that " +
      "the engine's parity floor correctly floors to high (2 dimensions → critical), " +
      "because behavioral observation ≠ community opinion. deriveExpectedBucket now " +
      "grades sandbox_detonation via the SAME reader the scorer uses " +
      "(detonationEvidenceGrade): malicious→high (critical with a 2nd independent " +
      "dimension), suspicious→medium — BEFORE the reputation single-vendor branch. " +
      "Verified rubric==engine on det-only-malicious(high), det-only-suspicious(medium), " +
      "thin-VT+det(high), strong-VT+det(critical), so the Triage key landing will NOT " +
      "manufacture a fresh 5.6× disagreement. No detonation cases exist in the 500-case " +
      "gate today, so this does not move 0.934; it is purely defensive. " +
      "CONSANGUINITY NOTE (structural, by design): because deriveExpectedBucket now " +
      "calls the SCORER'S reader (detonationEvidenceGrade) to derive the detonation " +
      "label, the rubric and engine CANNOT disagree on detonation cases — the gate has " +
      "ZERO diagnostic power over that branch. This is an accepted trade (a shared " +
      "reader that makes writer/scorer/rubric structurally unable to drift beats silent " +
      "divergence), but detonation agreement is STRUCTURAL, NOT MEASURED: a future " +
      "reader must not see the branch passing and conclude anything was validated. The " +
      "branch's legitimacy rests on the analyst principle (observation ≠ reputation), " +
      "which holds independent of engine output — that is what makes it principled " +
      "rather than fitting-to-mechanism — not on any gate number.",
  },
  {
    version: "1.4.0",
    date: "2026-07-26",
    engineRef: "branch: current worktree (GreyNoise piece-1 suppression: benign-consensus detector no longer collapses on GreyNoise-benign alone)",
    // ENGINE change (scoring math), but the 500-case gate is UNMOVED: there is no
    // abuse-volume + GreyNoise-benign case in the corpus that exercised the
    // collapse-to-benign-floor path this fixes. Recorded anyway for provenance —
    // "the gate didn't move" is itself a finding (a real diagnosticity gap the gate
    // is blind to), not a reason to skip the entry.
    preBucketAccuracy: 0.934,
    engineOnlyBucketAccuracy: null,
    postBucketAccuracy: 0.934,
    preOracleDirectionAccuracy: null,
    postOracleDirectionAccuracy: null,
    rationale:
      "GREYNOISE PIECE 1 — SUPPRESSION, NOT BENIGN STANCE. Root cause: " +
      "hasVendorBenignSignal (scoring-signals.ts) counts ANY greynoise_classification " +
      "contradicting row as a detection-grade clean verdict, which drove noiseDominated " +
      "in assessBenignConsensus and collapsed a 100%-AbuseIPDB / 300k-report IP to the " +
      "BENIGN_CONSENSUS_CEILING (5). That treats GreyNoise 'benign' as 'harmless' — but " +
      "in GreyNoise's taxonomy benign means KNOWN SCANNER, not harmless: Censys/Shodan " +
      "are benign-classified yet noisy, and a compromised host running a scanner is BOTH " +
      "benign-classified AND actively malicious. FIX (contained, scoring-benign-consensus.ts " +
      "only — the broadly-used hasVendorBenignSignal is untouched): a new " +
      "hasScoreCollapsingCleanVerdict requires a NON-GreyNoise vendor reputation clean " +
      "row to establish noiseDominated. GreyNoise-benign now suppresses ONLY as genuine " +
      "contradicting evidence (rel 0.94) plus the connector-stamped isMassScanner ceiling " +
      "— never as a benign stance. Probe (deleted): abuse100+GN-benign 5→125 (low, " +
      "suppressed-but-actionable); abuse100+GN-MALICIOUS stays 713 (high — a scanning " +
      "compromised host is not suppressed); abuse100 alone unchanged 538 (high). " +
      "example.com-style VT-driven collapse is UNAFFECTED (VT clean is a non-GreyNoise " +
      "vendor reputation row, still collapses). GATE UNMOVED 0.934→0.934: the corpus has " +
      "no case on the fixed path, so 0.934 neither validates nor refutes this change — it " +
      "is a diagnosticity blind spot, flagged here rather than papered over. 0 gate " +
      "regressions across the 114-test calibration suite; oracle track untouched. This is " +
      "PIECE 1 of the two-piece GreyNoise plan; PIECE 2 (scanner as a first-class competing " +
      "hypothesis, so noise-consistent evidence scores as NON-DISCRIMINATING rather than " +
      "rule-subtracted) is the principled generalization and is deferred to its own change " +
      "— it alters the hypothesis matrix and needs separate consideration.",
  },
  {
    version: "1.5.0",
    date: "2026-07-26",
    engineRef:
      "branch: current worktree (IP composable malicious-reputation floor + two regression guards)",
    // ENGINE change (scoring math) that MOVES the gate, plus 2 new corpus cases.
    // Corpus grew 337 → 339 (the two hard-constraint-pinned regression guards).
    preBucketAccuracy: 0.934,
    engineOnlyBucketAccuracy: null,
    postBucketAccuracy: 0.962,
    preOracleDirectionAccuracy: null,
    postOracleDirectionAccuracy: null,
    rationale:
      "IP COMPOSABLE MALICIOUS-REPUTATION FLOOR. This resolves the defect 1.3.0 " +
      "DELIBERATELY LEFT VISIBLE: '(a) high=>medium on corroborated live cases (fin7, " +
      "lookup hot, abuse high) = the engine UNDER-scoring multi-dimension consensus — a " +
      "real finding to keep, not mask.' That residual is the one place we established the " +
      "engine is GENUINELY WRONG rather than the labels: a documented-attacker IP with " +
      "AbuseIPDB≥90% AND strong VT AND GreyNoise-malicious was capped at ~432 (medium) in " +
      "the decayed gate view despite three independent strong reputation dimensions all " +
      "agreeing. FIX (scoring-assembly-adjustments.ts applyIpMaliciousReputationFloor, " +
      "wired in scoring.ts assembly): count independent STRONG reputation dimensions and " +
      "floor to SCORE_FLOOR_HIGH. This is the SAME composability principle as the hash " +
      "parity floor, but reputation is softer than first-party observation, so it CAPS AT " +
      "HIGH and can NEVER reach critical (only a detonation/first-party-observed dimension " +
      "earns critical). SCANNER SAFETY is triple-gated, per the standing prerequisite that " +
      "the floor must not count AbuseIPDB as a dimension without scanner logic (else " +
      "background radiation floors to high): the floor requires GreyNoise-MALICIOUS + " +
      "!isMassScanner + contradictingStances===0. GreyNoise-benign is a contradicting " +
      "stance, so it INDEPENDENTLY blocks the floor via the arithmetic even if the " +
      "isMassScanner flag is absent — the scanner gate is explicit, not reliant on weight " +
      "arithmetic landing right (as instructed). Piece-1 (1.4.0) is the load-bearing " +
      "prerequisite: GreyNoise-benign now suppresses as REAL contradicting weight, so a " +
      "corroborated fin7 case (GN silent or malicious) is safely distinguishable from a " +
      "scanner (GN benign). MOVEMENT 0.934→0.962 is the engine moving TOWARD labels that " +
      "were independently established as correct (fin7 = documented attacker, labeled high " +
      "by the IP grid rubric) — the OPPOSITE direction from 1.3.0 (which moved labels " +
      "toward the engine). This is why it is not retuning-to-target: no label changed; the " +
      "engine was corrected on cases where the label was the ground truth. REGRESSION " +
      "GUARDS (2 new cases, HARD constraints so a refactor cannot silently reintroduce " +
      "either known-live defect): syn_regression_fin7_shape (abuse91+VT16/91+GN-malicious, " +
      "must_high_external — fails the gate outright if the floor is removed, because a " +
      "bucket flip high→medium≈432 stays ≥ the medium floor and bucket-match alone would " +
      "miss it) and syn_regression_abuse_gn_benign (abuse100+GN-benign, NOT isMassScanner, " +
      "no_high_external — pins BOTH the scanner gate carrying protection via the " +
      "contradicting stance WITHOUT the flag, AND the piece-1 anti-collapse direction via " +
      "the low, non-benign label). 0 hard-constraint violations; oracle track untouched. " +
      "EPISTEMIC HONESTY (unchanged from prior entries): provenance is still 0% observed, " +
      "so 0.962 remains INTERNAL CONSISTENCY, not measured accuracy — it cannot become an " +
      "accuracy claim until the oracle track returns a non-null malicious recall. What is " +
      "different here is the DIRECTION and the GROUNDING: the engine was moved to agree " +
      "with a case whose 'high' label rests on external fact (a documented attacker), not " +
      "on the rubric's own threshold constants, so this movement is better-grounded than a " +
      "pure rubric-agreement tightening — but it is STILL not proof of field accuracy. " +
      "[SUPERSEDED FRAME — see 1.6.0: the 0.934 and 0.962 here were measured at WALL-CLOCK " +
      "(≈41d decay). The fin7 floor's premise stands — the case IS labeled high and the " +
      "engine WAS capping it below — but the '~432 (medium)' figure was a decayed number; " +
      "at zero decay the same case scores higher. The floor is correct; its numeric " +
      "justification was read off a moving clock.]",
  },
  {
    version: "1.6.0",
    date: "2026-07-26",
    engineRef:
      "branch: current worktree (MEASUREMENT-FRAME change: gate clock pinned to CALIBRATION_NOW; NO engine math change; gate DELIBERATELY RED pending a params-first re-fit session)",
    // This entry records a change to HOW the gate measures, not to the engine. The
    // drop 0.962 → 0.476 is NOT a regression — it is the removal of a decay illusion.
    // pre and post are on DIFFERENT CLOCKS and are NOT comparable as quality; both
    // fields are filled only because the schema requires numbers.
    preBucketAccuracy: 0.962, // last STANDING number — measured at wall-clock (≈41d decay)
    engineOnlyBucketAccuracy: null,
    postBucketAccuracy: 0.476, // pinned at CALIBRATION_NOW (zero decay) — the honest frame
    preOracleDirectionAccuracy: null,
    postOracleDirectionAccuracy: null,
    rationale:
      "THE GATE HAD A CLOCK IN IT. evaluate.ts scored corpus evidence (all dated " +
      "CALIBRATION_NOW = 2026-06-15) against `new Date()` — wall-clock — so a GROWING " +
      "time-decay was applied to fixed evidence. Bucket accuracy across the decay " +
      "horizon: +0d 0.476 · +21d 0.634 · +30d 0.739 · +41d 0.954 (PEAK) · +60d 0.821 · " +
      "+90d 0.769. The peak sits at EXACTLY +41 days = 2026-06-15 + 41d = the wall-clock " +
      "date this was found. That is not a coincidence: the rubric threshold maps " +
      "(deriveMatrixExpectedBucket) AND the DEFAULT_SCORING_PARAMS retune were hand-fitted " +
      "against the engine while it ran at wall-clock and the evidence sat frozen — so the " +
      "labels + params bake in ~41 days of decay. CONSEQUENCE FOR THE HISTORY ABOVE: every " +
      "number in entries 1.0.0–1.5.0 (0.762, 0.776, 0.826, 0.934, 0.962) was read at a " +
      "DIFFERENT, UNKNOWN point on this moving curve. They are not wrong so much as they do " +
      "not refer to anything stable; do not compare them to each other or to post-pin " +
      "numbers. FIX (this entry): pinned evaluate.ts to CALIBRATION_NOW (zero decay) — the " +
      "non-arbitrary frame: evidence dated 2026-06-15 scored AT 2026-06-15 is the " +
      "AS-OBSERVED disposition an analyst sees when the indicator is fresh, and there is no " +
      "principled non-zero age to pick instead. GATE IS NOW RED (0.476, MIN_BUCKET_ACCURACY " +
      "0.9 fails) AND IS LEFT RED ON PURPOSE. It was NOT lowered (masking) and the corpus " +
      "was NOT relabeled to chase 0.9 (the forbidden retune-to-target). " +
      "WHAT THE PIN EXPOSED — A FOURTH LIVE DEFECT (params, not labels): the engine " +
      "OVER-scores fresh evidence vs the decay-fitted rubric (234 over / 29 under at zero " +
      "decay). Proof: syn_abuse_100_external scores 786 (HIGH) as-observed, not the '207 " +
      "(medium)' recorded as the retune's documented fix — that 207 was a DECAYED number. " +
      "So the retune that 'lifted maximal AbuseIPDB over the 200 floor' was tuning against " +
      "evidence that had already lost 41 days of weight; on fresh evidence it lands in high, " +
      "and its stated purpose diverges from its behavior. Corollary: the 1.3.0 'single strong " +
      "vendor → LOW' desk call only holds UNDER DECAY — at zero decay a lone 75% AbuseIPDB " +
      "scores 561 (high). The POLICY is still right (one uncorroborated community-report " +
      "vendor is a lead, not a verdict); the engine simply does not currently implement it " +
      "on fresh evidence. That is a genuine engine defect, not a labeling question. " +
      "RE-FIT PLAN (its own deliberate session, NOT done here): (1) params FIRST — re-derive " +
      "the multipliers against ZERO-DECAY evidence so the engine expresses the policies " +
      "already decided; (2) labels SECOND — move labels only where they disagree with a " +
      "STATED PRINCIPLE rather than with an output. Doing labels first would fit them to a " +
      "scale about to change. Piece 2 (scanner-as-hypothesis) comes AFTER the re-fit, since " +
      "it too is measured against this gate. Decay now has its own coverage in " +
      "tests/calibration-decay.test.ts (direction-of-decay assertions + a pin guard), so a " +
      "future refactor cannot silently re-introduce a wall-clock gate. " +
      "HALF-LIFE CAVEAT (do this DURING the re-fit): as-observed is the right frame for the " +
      "CORPUS but NOT sufficient for the ENGINE. Once params are fit against zero decay, that " +
      "is the ONLY frame under test — you can re-derive multipliers that are correct on fresh " +
      "evidence and wrong at 30 days, and nothing catches it, because the decay track asserts " +
      "DIRECTION only (monotonicity is satisfied equally by a cliff at day 15 and by a curve " +
      "that barely moves in a year). The recency half-lives are themselves parameters that " +
      "have NEVER been validated against anything and are now load-bearing in a way nobody " +
      "intended. So when re-fitting, spot-check a handful of cases at a REALISTIC age (14 or " +
      "30 days) and confirm the buckets are still defensible — as a SANITY READ on the shape, " +
      "NOT as gate assertions (gate assertions at a nonzero age would re-introduce the very " +
      "arbitrary-clock coupling the pin removed). " +
      "EPISTEMIC LINE (hold it through the re-fit): re-deriving params against zero-decay " +
      "will move the gate a LOT, and a high post-re-fit number will NOT be validation — the " +
      "corpus is still 0% observed, and re-fitting the engine to labels that were themselves " +
      "fitted to the engine is the consanguinity problem with an extra step. The only number " +
      "that would mean something is strict-independent malicious RECALL, still NULL, still " +
      "waiting on the Triage key + oracle expansion. Nothing in this thread is field accuracy.",
  },
  {
    version: "1.7.0",
    date: "2026-07-27",
    engineRef:
      "branch: current worktree (params re-fit — FIRST GENUINE coordinate search; landed as a DEV CHECKPOINT, NOT prod-ready — see three blockers below)",
    // ENGINE change (DEFAULT_SCORING_PARAMS re-fit) that MOVES the gate. pre is the
    // post-pin honest frame (1.6.0's 0.476, defaults, zero decay); post is the
    // re-fit at zero decay. Both on the SAME (pinned) clock, so comparable.
    preBucketAccuracy: 0.476,
    engineOnlyBucketAccuracy: null,
    postBucketAccuracy: 0.896,
    preOracleDirectionAccuracy: null,
    postOracleDirectionAccuracy: null,
    rationale:
      "THE HARNESS WAS INERT — AND SO WAS THE ORIGINAL RETUNE. Decisive git finding: " +
      "scripts/calibrate-scoring.ts evaluateParams did `setScoringParams(params)` then " +
      "called `evaluateCalibrationCorpus(buildCalibrationCorpus())` WITHOUT passing " +
      "params — but evaluateCalibrationCorpus calls resetScoringParams() on entry " +
      "(added 2026-07-07, commit 9219228), which wiped the override before a single " +
      "case was scored. So EVERY candidate evaluated at defaults; the coordinate search " +
      "could only ever echo its starting point. That entry-reset predates the retune " +
      "commit 4481507 (2026-07-16) by 9 days and the harness there was byte-identical, " +
      "so the committed retune's 'per-bucket-targeted search' was structurally inert: " +
      "the six multipliers (ipStrongVt 4.6→6, abuseipdb100 5→7, 75 3.75→5, 50 1.8→2.4, " +
      "domainWeakBase 2→3.5, domainStrongVt 6.2→8) were HAND-EDITED directly into " +
      "DEFAULT_SCORING_PARAMS (the diff carries literal `// was X` comments) and then " +
      "'confirmed' by a search that could not move. THE 1.0.0 '0.762 → 0.912 via search' " +
      "PROVENANCE IS THEREFORE FICTION — those numbers are hand-picked constants read at " +
      "one point on the (then wall-clock) decay curve, which is exactly why they only " +
      "looked right at ~+41d. FIX: route overrides through evaluateCalibrationCorpus(corpus, " +
      "{ params }) in both evaluateParams and main. This is the FIRST time a real search " +
      "has ever run on this corpus. " +
      "THE RE-FIT (zero-decay, pinned clock): 0.476 → 0.896 bucket accuracy; the 234-over/" +
      "29-under asymmetry (1.6.0's defect-#4 signature) closes to 11-over/40-under; " +
      "per-bucket reliability low 0.957 / medium 0.932 / high 0.833 / critical 1.0; 0 " +
      "hard-constraint violations (the fin7 regression guards from 1.5.0 hold). Param moves " +
      "are all DOWNWARD, the direction the pin predicted for over-scoring: evidenceCoeff " +
      "12→10, ipExternalCoeff 16→8, ipStrongVt 6→1.5, domainStrongVt 8→2, abuseipdb100 7→4, " +
      "75 5→2, 50 2.4→2.6. neutralSourceOpposeWeight was LEFT AT its 0.35 default: the " +
      "search moved it to 0.15, but a sweep showed it inert at the candidate point (0.35→" +
      "0.05 moves accuracy 0.896→0.898) — an unprincipled slack move on a non-lone-vendor " +
      "safety param, reverted rather than enshrined. " +
      "DEV CHECKPOINT ONLY — MUST NOT SHIP TO PROD before the corroboration gate lands. " +
      "Three blockers, none visible in the headline 0.896: " +
      "(i) FALSE-NEGATIVE RESIDUAL, worse failure class than what it fixes. " +
      "syn_split_3v1_mal_external (3 malicious vendors vs 1) drops to LOW (83) — a false " +
      "negative on three corroborating malicious sources. An analyst who sees three sources " +
      "agree and gets 'low' stops trusting the engine faster than one who sees noise scored " +
      "high. syn_combo_28/29 (maximal-abuse-100-alone, the one lone-vendor case the rubric " +
      "lifts to medium) also fall to low. A single scalar can't satisfy 'lone 75%→low' AND " +
      "'lone 100%→medium' AND '3v1→medium' simultaneously — that needs corroboration-AWARE " +
      "scoring, not smaller multipliers. This same lone-100% under-scoring reaches the ORACLE " +
      "track: tests/oracle-anchored-corpus.test.ts `mal_strong` (AbuseIPDB 100% / 200 reports, " +
      "labeled confirmed_malicious) no longer flags, dropping that suite's fixture maliciousRecall " +
      "from 0.5 to 0. The oracle-anchored fixtures are the closest thing this corpus has to real- " +
      "outcome labels, so degrading even a synthetic oracle recall to buy rubric bucket-accuracy is " +
      "the hollow-number anti-pattern in miniature — the single sharpest argument that the candidate " +
      "is a checkpoint, not a shippable fit. The corroboration gate (which lifts a corroborated " +
      "lone-vendor via composition, not a bigger scalar) is the fix; a smaller abuseipdb100 " +
      "multiplier can only ever trade this miss against the lone-75% cases. " +
      "(ii) FLOOR-DEPENDENCY WENT THE WRONG WAY. ipExternalCoeff 16→8 halved assembled IP " +
      "scores, pushing 20 genuinely-corroborated 3-dimension IP cases BELOW SCORE_FLOOR_HIGH " +
      "pre-floor — they now reach 'high' only because applyIpMaliciousReputationFloor catches " +
      "them (cases whose band is SET by a floor: 1 → 21, all from ipReputationFloor 0 → 20). " +
      "At defaults those cases reached their band by evidence COMPOSITION; the re-fit shifted " +
      "load ONTO the floor mechanism, the opposite of where this work is headed. The 0.896 is " +
      "propped on the floor for 20 cases; if the floor's 3-dim gate ever narrows they silently " +
      "drop. " +
      "(iii) SINGLE-POINT DECAY FIT — the +41d mistake relocated to +0d. 0.896 @0d but 0.753 " +
      "@14d and 0.729 @30d, with under-scoring climbing to 132 cases. Production evidence is " +
      "NOT zero-age: cache TTLs span hours→7d (90d for detonation). Zero-decay is the right " +
      "frame for the LABELS but the wrong SOLE fitting point for the ENGINE. " +
      "NEXT (each a separate, separately-measured change — folding any into a params re-fit " +
      "would make the movement unattributable, the whole reason for params-before-labels): " +
      "(1) CORROBORATION GATE — gate the strong-single-vendor multiplier on a 2nd independent " +
      "strong dimension. This is the principled fix for BOTH (i) and (ii): corroborated cases " +
      "score high via composition (no floor needed, letting ipExternalCoeff rise back) and " +
      "lone-vendor cases drop to low WITHOUT a blunt global multiplier cut. (2) RE-FIT ACROSS " +
      "THE PRODUCTION AGE DISTRIBUTION — weighted by the actual cache-age histogram, not a " +
      "single age — WITH the recency half-lives INCLUDED as search parameters. The half-lives " +
      "are currently fixed, never validated, and load-bearing: exactly the setup that produced " +
      "defect #4 (1.6.0's half-life caveat). " +
      "EPISTEMIC LINE (unchanged): 0.896 is agreement with a rubric that is 0% observed and " +
      "shares the engine's threshold constants — internal consistency, NOT accuracy. Re-fitting " +
      "the engine to labels that were fitted to the engine is the consanguinity problem with an " +
      "extra step. The only number that would mean something is strict-independent malicious " +
      "recall from the abuse.ch first-seen backtest — still NULL, still the highest-leverage " +
      "thing available. Nothing in this entry is field accuracy.",
  },
  {
    version: "1.8.0",
    date: "2026-07-27",
    engineRef:
      "branch: current worktree (CORROBORATION GATE — separately-measured change atop the " +
      "1.7.0 params checkpoint; the counter primitive re-defined to weight by INDEPENDENCE " +
      "DIMENSION, not vendor/engine/report count)",
    // pre is the 1.7.0 checkpoint post (0.896, zero decay, pinned clock); post is the
    // same gate after the corroboration gate + three policy calls. Same pinned clock,
    // so comparable. The ~0.02 drop is ENTIRELY the intended labels-second divergences
    // below (rubric labels the user judges wrong on merit); it is NOT a regression.
    preBucketAccuracy: 0.896,
    engineOnlyBucketAccuracy: null,
    postBucketAccuracy: 0.8765,
    preOracleDirectionAccuracy: null,
    postOracleDirectionAccuracy: null,
    rationale:
      "THE COUNTER WAS THE RIGHT PRIMITIVE WITH THE WRONG DEFINITION. The 1.7.0 checkpoint " +
      "left three known false-negative residuals that a smaller scalar cannot fix; all three " +
      "are corroboration-shape problems, resolved here by re-defining the corroboration " +
      "counter to weight by INDEPENDENCE DIMENSION (distinct vendor family) rather than by " +
      "vendor / engine / report COUNT — VT's 90 engines are ONE dimension, not ninety. " +
      "corroborated = 2 independent STRONG dimensions OR 3 independent MODERATE-or-above " +
      "dimensions (scoring-corroboration.ts: collectDimensionTiers + assessCorroboration). " +
      "The lift is delivered by COMPOSITION (a new MEDIUM floor, applyIpCorroboratedReputation" +
      "Floor, that tolerates a contradicting benign stance — unlike the HIGH floor which bails " +
      "on it) NOT by a bigger multiplier, so the 1.7.0 param cuts stand. " +
      "THREE POLICY CALLS — ALL PROVISIONAL. Reasoned from principle, NOT measured against a " +
      "real outcome; the abuse.ch first-seen backtest is what turns them from opinion into " +
      "finding. Until then they are defensible priors, not validated facts. " +
      "(1) LONE MAXIMAL AbuseIPDB-100% → MEDIUM (was low at checkpoint). Band grammar: low=" +
      "never surfaced, medium=a lead worth investigating, high=act, critical=block. A single " +
      "maximal-confidence first-party abuse signal is a lead, not a verdict → medium. Kept " +
      "SHARP: lone maximal (100%) → medium; lone SUBMAXIMAL (75–99%) → low (preserves 'the 62' " +
      "— syn cases where one 75–99% vendor must stay low). The oracle track independently " +
      "agrees (mal_strong). syn_combo_28/29 land 200/medium (MATCH). " +
      "(2) GREYNOISE-MALICIOUS CORROBORATES — CONTESTED, not settled. GN is a first-party " +
      "independent sensor (its own scan telemetry), the MOST structurally independent source " +
      "in the set and the one that CANNOT launder abuse.ch. The rubric labels syn_combo_17 and " +
      "siblings low; this call diverges from those labels DELIBERATELY (syn_combo_17 → 276/" +
      "medium). Marked CONTESTED — this is the specific call to ARBITRATE with the backtest, " +
      "not to treat as decided. It is the largest single source of the ~0.02 rubric drop. " +
      "(3) 3-INDEPENDENT-MODERATE-VENDOR AGREEMENT CORROBORATES — a BUG in the counter, not a " +
      "policy question. syn_split_3v1_mal_external at 83/low was the worst failure in the whole " +
      "set: three independent malicious vendors vs one benign, scored LOW. Root cause was NOT " +
      "the counter (it already saw 2 strong dims) — it was that the HIGH floor BAILS on a " +
      "contradicting benign GN stance, so the case never reached its floor. The new MEDIUM " +
      "floor tolerates the contradicting stance → 200/medium (MATCH). " +
      "EXPLICIT GATE ORDERING (now a RULE, not a per-change judgment): the oracle-anchored track " +
      "is weighted ABOVE the rubric bucket metric whenever they conflict. maliciousRecall 0.5→0 " +
      "is SIGNAL; 0.8765 vs 0.896 against a 0%-observed rubric is NOISE. Encoded in " +
      "scripts/calibrate-scoring.ts so a candidate that improves rubric accuracy while degrading " +
      "oracle direction is REJECTED regardless of the rubric number. Under this ordering the " +
      "~0.02 rubric drop is acceptable BY RULE because the oracle track RECOVERS (mal_strong " +
      "flags again, maliciousRecall back to 0.5) — the thing the 1.7.0 checkpoint could not do. " +
      "MEASURED (zero-decay, pinned clock): bucketAccuracy 0.896 → 0.8765; 0 hard-constraint " +
      "violations; 62 bucket mismatches categorized — ~14 are the intended policy divergences " +
      "above (GN-corroborates + the 2-strong/3-moderate lifts), the remainder pre-existing " +
      "1.7.0 re-fit residuals untouched by this change. SAFETY: NO expected-benign case is " +
      "lifted to medium — benign specificity is preserved (the one invariant that must not move). " +
      "EPISTEMIC LINE (unchanged): 0.8765 is agreement with a 0%-observed, engine-consanguineous " +
      "rubric — internal consistency, NOT accuracy. The three calls are provisional priors. The " +
      "only number that would validate them is strict-independent malicious recall from the " +
      "abuse.ch first-seen backtest — still NULL. Nothing in this entry is field accuracy. " +
      "KNOWN DEFECTS — DO NOT READ 1.8.0 AS SETTLED (both logged, neither resolved): " +
      "(D1) FLOOR-DEPENDENCY NOT REDUCED — blocker (ii) relocated, not solved. Measured post-gate: " +
      "ipReputationFloor (HIGH) still sets the band for 20 cases (UNCHANGED from the checkpoint " +
      "baseline of 20–21); the corroboration lift is delivered by a SECOND floor " +
      "(ipCorroboratedFloor, 18 cases) → total floor-dependency 20→38. The stated intent — " +
      "'corroborated→high via COMPOSITION, floor back to a backstop' — is NOT met: the additive " +
      "score still does not reach the band on its own, and the provisional calls are implemented " +
      "AS floors. Floors are the exact emergent-interaction mechanism behind every defect in this " +
      "thread, so stacking a second one compounds the surface it was meant to shrink. The " +
      "'delivered by COMPOSITION not a bigger multiplier' claim above is therefore overstated — " +
      "it is delivered by a NEW FLOOR. " +
      "(D2) DAMPENER OPERATES ON UNBOUNDED PRE-CAP RAW. applyFailedDispositionDampener multiplies " +
      "the uncapped `raw` BEFORE the 1000 cap (scoring.ts ~L769/L786), so its effect depends on " +
      "how far above the ceiling a case happens to land. Two cases with the SAME qualitative " +
      "disposition but different VT strength get different post-dampener scores for a reason with " +
      "no analytic meaning. Surfaced by the MECH_PIN infeasibility in tests/scoring-ip.ts: the " +
      "brute-force (0.5×, VT 14) and web-app (0.75×, VT 20) dampener tests cannot share one " +
      "coefficient (brute needs raw≥1000, web needs raw<1067) — the per-test coefficient override " +
      "is a SMELL masking this, not a fix. A disposition dampener should operate on the BAND or on " +
      "a CAPPED score, not on an unbounded pre-cap magnitude. Logged, NOT fixed.",
  },
];

/** The latest changelog entry. */
export function currentCorpusVersion(): CorpusVersionEntry {
  return CORPUS_CHANGELOG[CORPUS_CHANGELOG.length - 1];
}
