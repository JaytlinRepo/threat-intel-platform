// Supervised autonomy — the agent does the work and brings you the next move;
// you give direction. This is the delegation gate: given a proposed action and
// how much an operator has chosen to delegate, decide whether to just notify,
// bring it for approval, or handle it. Guide, don't fear — so the operator can
// delegate freely, but consequential moves (irreversible or high blast radius)
// always come back to a human. Not out of distrust: that's where human
// judgment, context, and accountability are worth the most.
//
// Pure and deterministic. No I/O.

export type Reversibility = "reversible" | "irreversible";
export type BlastRadius = "low" | "medium" | "high";

/** How much the operator has delegated for a class of action.
 *  notify = tell me, don't act · propose = bring me the move to approve ·
 *  auto = handle it. */
export type DelegationLevel = "notify" | "propose" | "auto";

export type ActionKind =
  | "enrich"
  | "tag"
  | "add_watchlist"
  | "open_case"
  | "create_ticket"
  | "push_indicator"
  | "block_network"
  | "isolate_host"
  | "takedown_request";

export interface ActionTraits {
  label: string;
  reversibility: Reversibility;
  blastRadius: BlastRadius;
}

export const ACTION_TRAITS: Record<ActionKind, ActionTraits> = {
  enrich: { label: "Enrich with more sources", reversibility: "reversible", blastRadius: "low" },
  tag: { label: "Tag the indicator", reversibility: "reversible", blastRadius: "low" },
  add_watchlist: { label: "Add to watchlist", reversibility: "reversible", blastRadius: "low" },
  open_case: { label: "Open a case", reversibility: "reversible", blastRadius: "low" },
  create_ticket: { label: "Create a ticket", reversibility: "reversible", blastRadius: "low" },
  push_indicator: { label: "Push indicator to controls", reversibility: "reversible", blastRadius: "medium" },
  block_network: { label: "Block at the firewall", reversibility: "reversible", blastRadius: "high" },
  isolate_host: { label: "Isolate the host", reversibility: "reversible", blastRadius: "high" },
  takedown_request: { label: "Request a takedown", reversibility: "irreversible", blastRadius: "high" },
};

/** The next move the agent brings you: what, why, and how sure. */
export interface ActionProposal {
  id: string;
  indicatorId: string;
  kind: ActionKind;
  summary: string;
  rationale: string;
  /** 0..1 — confidence in the recommendation (e.g. from the verdict). */
  confidence: number;
  recommendedAt: string;
}

export interface DelegationPolicy {
  /** Level for kinds the operator hasn't set explicitly. Start conservative. */
  default: DelegationLevel;
  /** Per-action-kind delegation the operator has chosen. */
  levels: Partial<Record<ActionKind, DelegationLevel>>;
}

export interface AutonomyParams {
  /** Auto fires only at or above this confidence; below it, we bring it to you. */
  autoConfidenceThreshold: number;
}

export const DEFAULT_AUTONOMY_PARAMS: AutonomyParams = { autoConfidenceThreshold: 0.75 };

/** Conservative starting point: bring everything to the operator to approve. */
export const DEFAULT_DELEGATION_POLICY: DelegationPolicy = { default: "propose", levels: {} };

export interface DelegationDecision {
  /** What actually happens now. */
  disposition: DelegationLevel;
  /** What the operator configured (may differ from disposition when capped). */
  configuredLevel: DelegationLevel;
  /** True when a human needs to act (an approval is waiting). */
  awaitingApproval: boolean;
  reason: string;
}

/** Consequential = irreversible or high blast radius. These never auto-run. */
export function isConsequential(traits: ActionTraits): boolean {
  return traits.reversibility === "irreversible" || traits.blastRadius === "high";
}

export function actionTraits(kind: ActionKind): ActionTraits {
  return ACTION_TRAITS[kind];
}

function reasonForLevel(level: DelegationLevel): string {
  switch (level) {
    case "notify":
      return "You've asked to be kept informed, not to act — nothing was done.";
    case "propose":
      return "The next move is ready for your approval.";
    case "auto":
      return "You've delegated this action; handling it.";
  }
}

/**
 * Resolve what happens with a proposed action given the operator's delegation
 * policy. The safety spine is unconditional: a consequential move never runs on
 * its own, and an auto action below the confidence threshold is brought to you.
 */
export function resolveDelegation(input: {
  proposal: ActionProposal;
  policy: DelegationPolicy;
  params?: Partial<AutonomyParams>;
}): DelegationDecision {
  const traits = ACTION_TRAITS[input.proposal.kind];
  const params = { ...DEFAULT_AUTONOMY_PARAMS, ...input.params };
  const configured = input.policy.levels[input.proposal.kind] ?? input.policy.default;

  if (configured === "auto" && isConsequential(traits)) {
    return {
      disposition: "propose",
      configuredLevel: configured,
      awaitingApproval: true,
      reason:
        "Held for your call — this move carries weight, so it always comes to you.",
    };
  }

  if (configured === "auto" && input.proposal.confidence < params.autoConfidenceThreshold) {
    const pct = Math.round(input.proposal.confidence * 100);
    const threshold = Math.round(params.autoConfidenceThreshold * 100);
    return {
      disposition: "propose",
      configuredLevel: configured,
      awaitingApproval: true,
      reason: `Confidence ${pct}% is below your auto threshold of ${threshold}% — bringing it to you.`,
    };
  }

  return {
    disposition: configured,
    configuredLevel: configured,
    awaitingApproval: configured === "propose",
    reason: reasonForLevel(configured),
  };
}

// --- Transparency: say plainly what the automation will do, before it does it.

export type ActionStatus = "for-awareness" | "awaiting-approval" | "handled";

export interface ProposedActionDescription {
  /** Plain action + target: "Block 45.155.205.233 at the firewall". */
  action: string;
  /** What actually happens + reversibility: "Pushes a block rule to your
   *  firewall. Reversible, high impact." No jargon, no surprises. */
  effect: string;
  status: ActionStatus;
  statusLabel: string;
}

function actionPhrase(kind: ActionKind, target: string): string {
  switch (kind) {
    case "enrich":
      return `Enrich ${target} with more sources`;
    case "tag":
      return `Tag ${target}`;
    case "add_watchlist":
      return `Add ${target} to the watchlist`;
    case "open_case":
      return `Open a case for ${target}`;
    case "create_ticket":
      return `Create a ticket for ${target}`;
    case "push_indicator":
      return `Push ${target} to your controls`;
    case "block_network":
      return `Block ${target} at the firewall`;
    case "isolate_host":
      return `Isolate the host affected by ${target}`;
    case "takedown_request":
      return `Request a takedown for ${target}`;
  }
}

function effectVerb(kind: ActionKind, destination?: string): string {
  switch (kind) {
    case "enrich":
      return "Runs another enrichment pass.";
    case "tag":
      return "Adds a label.";
    case "add_watchlist":
      return "Adds it to your watchlist.";
    case "open_case":
      return "Opens a case.";
    case "create_ticket":
      return `Opens a ticket in ${destination ?? "your ticketing system"}.`;
    case "push_indicator":
      return `Pushes the indicator to ${destination ?? "your connected controls"}.`;
    case "block_network":
      return `Pushes a block rule to ${destination ?? "your firewall"}.`;
    case "isolate_host":
      return `Tells ${destination ?? "your EDR"} to isolate the host.`;
    case "takedown_request":
      return "Files a takedown request.";
  }
}

function reversibilitySuffix(traits: ActionTraits): string {
  if (traits.reversibility === "irreversible") return "Not reversible.";
  return traits.blastRadius === "high" ? "Reversible, high impact." : "Reversible.";
}

function statusFrom(decision: DelegationDecision): { status: ActionStatus; label: string } {
  if (decision.disposition === "notify") {
    return { status: "for-awareness", label: "For your awareness — no action taken" };
  }
  if (decision.disposition === "auto") {
    return { status: "handled", label: "Handled automatically" };
  }
  return { status: "awaiting-approval", label: "Ready to run — needs your approval" };
}

/**
 * Plain-language description of exactly what a proposed action will do and its
 * current status. This is the transparency contract: nothing runs (or is
 * offered to run) without the operator seeing the action and its effect first.
 */
export function describeProposedAction(input: {
  proposal: ActionProposal;
  decision: DelegationDecision;
  /** Indicator display value, e.g. "45.155.205.233". Falls back to the id. */
  targetLabel?: string;
  /** Where it goes, e.g. "ServiceNow" or "Palo Alto". Falls back to a generic phrase. */
  destination?: string;
}): ProposedActionDescription {
  const traits = ACTION_TRAITS[input.proposal.kind];
  const target = input.targetLabel ?? input.proposal.indicatorId;
  const { status, label } = statusFrom(input.decision);
  return {
    action: actionPhrase(input.proposal.kind, target),
    effect: `${effectVerb(input.proposal.kind, input.destination)} ${reversibilitySuffix(traits)}`,
    status,
    statusLabel: label,
  };
}
