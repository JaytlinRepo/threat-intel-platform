/**
 * Sync hex digests for stable ids in code that also runs in the browser.
 * Avoids `node:crypto`, which webpack cannot bundle into client graphs
 * (e.g. Zustand store → provisional indicator auto-create).
 */

/** FNV-1a 32-bit. */
function fnv1a32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministic hex digest of `input`, truncated to `hexLength` chars.
 * Not a cryptographic hash — collision-resistant enough for stable entity ids
 * (type+value → provisional indicator id) across SSR and client.
 */
export function stableHexDigest(input: string, hexLength = 24): string {
  const parts: string[] = [];
  let seed = 0x811c9dc5;
  while (parts.join("").length < hexLength) {
    const chunk = fnv1a32(input, seed).toString(16).padStart(8, "0");
    parts.push(chunk);
    seed = (seed + 0x9e3779b9 + fnv1a32(chunk, seed)) >>> 0;
  }
  return parts.join("").slice(0, hexLength);
}
