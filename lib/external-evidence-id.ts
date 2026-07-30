import { stableHexDigest } from "./stable-digest";

/**
 * Stable, collision-free evidence id for an externally-sourced claim.
 *
 * Idempotency contract is `(tenantId, sourceId, externalId)`: re-pulling the
 * same externalId must yield the same evidence id so the upsert updates in
 * place instead of duplicating. The readable slug alone can't carry that,
 * because collapsing every run of non-alphanumerics to `_` is many-to-one —
 * distinct externalIds that differ only in punctuation collapse together. The
 * canonical case is two genuinely different domains, `foo.bar.com` and
 * `foo-bar.com`, whose telemetry/RDAP/crt.sh externalIds both sanitize to
 * `..._foo_bar_com...`; the second claim's evidence then silently loses its id
 * to the first and gets dropped by dedup. Appending a digest of the *raw*
 * externalId keeps the id human-readable while making it injective.
 */
export function externalEvidenceId(externalId: string): string {
  const slug = externalId.replace(/[^a-z0-9]+/gi, "_");
  return `ev_ext_${slug}_${stableHexDigest(externalId, 8)}`;
}
