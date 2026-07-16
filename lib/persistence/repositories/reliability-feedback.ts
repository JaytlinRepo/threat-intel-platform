/**
 * Apply approved reliability proposals from disposition feedback. Each write
 * goes through updateSourceWithHistory, so it appends an audited SourceHistory
 * snapshot (reason "disposition_feedback") and keeps point-in-time replay honest.
 * Suggest-mode by design: proposals are reviewed/approved upstream, never
 * applied automatically.
 */

import { updateSourceWithHistory } from "@/lib/persistence/repositories/source-history";
import type { ReliabilityProposal } from "@/lib/reliability-calibration";
import type { Source } from "@/lib/types";

export async function applyReliabilityProposals(input: {
  tenantId: string;
  sources: Record<string, Source>;
  proposals: readonly ReliabilityProposal[];
  changedBy?: string;
}): Promise<number> {
  let applied = 0;
  for (const proposal of input.proposals) {
    const source = input.sources[proposal.sourceId];
    if (!source) continue;
    if (proposal.proposedReliability === source.reliability) continue;

    await updateSourceWithHistory({
      tenantId: input.tenantId,
      source: { ...source, reliability: proposal.proposedReliability },
      reason: "disposition_feedback",
      changedBy: input.changedBy,
    });
    applied += 1;
  }
  return applied;
}
