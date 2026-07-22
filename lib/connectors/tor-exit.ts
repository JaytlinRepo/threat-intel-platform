// Tor Project bulk exit list — Class A corpus membership only (decisions.md §37).
// Live pull falls through when the Postgres snapshot is stale; otherwise
// enrichFromSource resolves from the local index without disclosing lookups.

import type { Adapter, AdapterContext, AdapterResult } from "./types";
import { AdapterError } from "./types";
import { downloadCorpusMembers } from "@/lib/platform-corpus/download";
import { replaceCorpusSnapshot } from "@/lib/platform-corpus/repository";
import { CORPUS_SOURCE_URL } from "@/lib/platform-corpus/types";
import { normalizeIndicatorValue } from "@/lib/indicator-normalize";
import type { IndicatorType } from "@/lib/types";

interface TorExitConfig {
  lookupValue?: string;
  lookupType?: IndicatorType;
}

export const torExitAdapter: Adapter = {
  descriptor: {
    kind: "tor_exit",
    vendor: "Tor Project",
    displayName: "Tor exit list",
    pullOutput: "claims",
    authFields: [],
    defaultPollIntervalMinutes: 720,
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const config = ctx.config as TorExitConfig;
    const raw = config.lookupValue?.trim();
    if (!raw || config.lookupType !== "ip") {
      return { claims: [] };
    }
    const value = normalizeIndicatorValue("ip", raw);

    // Live fallback: refresh the corpus then answer membership.
    try {
      const members = await downloadCorpusMembers("tor_exit", ctx.signal);
      const snapshottedAt = new Date();
      await replaceCorpusSnapshot({
        corpusId: "tor_exit",
        sourceUrl: CORPUS_SOURCE_URL.tor_exit,
        snapshottedAt,
        members,
      });
      const present = members.some((m) => m.valueKind === "ip" && m.value === value);
      const asOf = snapshottedAt.toISOString();
      if (!present) {
        return {
          claims: [
            {
              externalId: `corpus:tor_exit:miss:ip:${value}`,
              indicatorType: "ip",
              indicatorValue: value,
              claimType: "corpus_absence",
              claimSummary: `Not present in Tor Project exit list as of ${asOf} (${members.length.toLocaleString()} exits).`,
              sourceConfidence: 0.85,
              observedAt: asOf,
              assertedAt: asOf,
              signal: "neutral",
              hints: { tags: ["tor_exit", "corpus-miss"] },
            },
          ],
        };
      }
      return {
        claims: [
          {
            externalId: `corpus:tor_exit:hit:ip:${value}`,
            indicatorType: "ip",
            indicatorValue: value,
            claimType: "corpus_membership",
            claimSummary: `Present in Tor Project exit list as of ${asOf}.`,
            sourceConfidence: 0.95,
            observedAt: asOf,
            assertedAt: asOf,
            signal: "neutral",
            hints: { tags: ["tor_exit", "corpus-hit", "tor-exit"] },
          },
        ],
      };
    } catch (err) {
      throw new AdapterError(
        "transient",
        err instanceof Error ? err.message : "Tor exit list refresh failed"
      );
    }
  },
};
