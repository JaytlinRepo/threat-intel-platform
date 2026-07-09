/** Display labels for open-web citation chips — prefer source name over IOC value. */

const IP_LIKE_RE = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const HASH_LIKE_RE = /^[a-f0-9]{12,64}$/i;
const DOMAIN_LIKE_RE =
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;

const GENERIC_SEGMENTS = new Set([
  "open web",
  "threat reports",
  "analyst reports",
  "group search",
  "pulses",
  "community verdicts",
]);

function isIocLikeSegment(segment: string): boolean {
  const trimmed = segment.trim();
  return (
    IP_LIKE_RE.test(trimmed) ||
    HASH_LIKE_RE.test(trimmed) ||
    DOMAIN_LIKE_RE.test(trimmed) ||
    /^[a-f0-9]{8,16}…$/i.test(trimmed)
  );
}

function truncateCitationLabel(label: string, max = 42): string {
  return label.length > max ? `${label.slice(0, max - 1)}…` : label;
}

export function citationBubbleLabel(title: string, maxLength = 42): string {
  if (title.includes("·")) {
    const [left, right] = title.split("·").map((part) => part.trim());
    const leftLower = left?.toLowerCase() ?? "";

    // Prefer source / collection name over the IOC value (e.g. "VT relations" not the IP).
    if (left && isIocLikeSegment(left) && right) {
      const withoutParen = right.replace(/\s*\([^)]*\)\s*$/, "").trim();
      return truncateCitationLabel(withoutParen || right, maxLength);
    }

    if (left && left.length <= 28 && !GENERIC_SEGMENTS.has(leftLower) && !isIocLikeSegment(left)) {
      return truncateCitationLabel(left, maxLength);
    }
    const segment = right ?? left ?? title;
    const withoutParen = segment.replace(/\s*\([^)]*\)\s*$/, "").trim();
    const label = withoutParen || segment || title;
    return truncateCitationLabel(label, maxLength);
  }

  const withoutParen = title.replace(/\s*\([^)]*\)\s*$/, "").trim();
  const label = withoutParen || title;
  return truncateCitationLabel(label, maxLength);
}
