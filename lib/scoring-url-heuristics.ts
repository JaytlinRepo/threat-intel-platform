/**
 * Structural malware-dropper URL detection. Catches Mirai/botnet multi-arch
 * dropper URLs from their SHAPE alone — a raw-IP host serving an architecture-
 * named binary or a dropper script (e.g. http://45.135.194.50/arm7,
 * http://x.x.x.x:46786/bin.sh). Purely structural: no vendor feed, so it works
 * even when VirusTotal hasn't caught up and it never touches the held-out oracle
 * (abuse.ch/URLhaus). Surfaced by the outcome ledger — these were low-scored
 * blind spots the ledger's oracle-join confirmed malicious.
 */

const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function isRawIpHost(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, "");
  if (h.includes(":")) return /^[0-9a-f:]+$/i.test(h); // IPv6 literal
  const m = h.match(IPV4_RE);
  if (!m) return false;
  return m.slice(1).every((o) => Number(o) <= 255);
}

// Last path segment is a CPU architecture name (with optional extension).
const ARCH_RE =
  /^(x86|x86_64|i[3-6]86|amd64|arm|armv[0-9]|arm[0-9]l?|aarch64|mips|mipsel|mpsl|sparc|ppc|powerpc|m68k|sh4|arc|riscv|spc)(\.[a-z0-9]+)?$/i;

// Last path segment is a known dropper script/binary or single-letter stub.
const DROPPER_RE =
  /^(bin\.sh|[a-z0-9._-]*\.(sh|x86|arm[0-9]?|mips|mpsl|elf|bin))|^(i|w|s|wget|tftp|jaws|bins?|nz|ok|sora|kill)(\.[a-z0-9]+)?$/i;

/** True for raw-IP-host URLs serving an arch-named binary or dropper script. */
export function isMalwareDropperUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (!isRawIpHost(url.hostname)) return false;
  const segments = url.pathname.split("/").filter(Boolean);
  const last = segments[segments.length - 1] ?? "";
  if (!last) return false;
  return ARCH_RE.test(last) || DROPPER_RE.test(last);
}

/** Score floor applied to a structurally-confirmed dropper URL — lands it in the
 *  "high" band even before any vendor corroboration. */
export const MALWARE_DROPPER_URL_FLOOR = 550;
