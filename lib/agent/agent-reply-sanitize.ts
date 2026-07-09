/**
 * Strip agent replies that push manual UI work the assistant can perform instead.
 */

const MANUAL_TASK_LINE_RE =
  /^(?:\*\*)?(?:Open the Intelligence tab|Compare this group|Compare with any related|open the \*\*Intelligence\*\* tab|open \*\*Intelligence\*\*|Run \*\*refresh enrichment\*\* so I can|worth reading individual vendor claims in \*\*Intelligence\*\*|open \*\*Source agreement\*\*|The citation links below open broader public searches — validate anything useful against vendor claims in \*\*Intelligence\*\*)[^\n]*$/gim;

const MANUAL_TASK_SENTENCE_RE = [
  /[^.!?\n]*\bfull vendor breakdown across your configured feeds\b[^.!?\n]*[.!?]?/gi,
  /[^.!?\n]*\bCompare this group's infrastructure\b[^.!?\n]*[.!?]?/gi,
  /[^.!?\n]*\bCompare (?:this|with) (?:group|any related indicators)[^.!?\n]*[.!?]?/gi,
  /[^.!?\n]*\balready in your platform\b[^.!?\n]*[.!?]?/gi,
];

export function sanitizeAgentReplyProse(content: string): string {
  let next = content.replace(MANUAL_TASK_LINE_RE, "").trim();
  for (const pattern of MANUAL_TASK_SENTENCE_RE) {
    next = next.replace(pattern, "").trim();
  }
  return next.replace(/\n{3,}/g, "\n\n").trim();
}
