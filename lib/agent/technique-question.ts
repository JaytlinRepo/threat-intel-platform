/** MITRE ATT&CK technique detection in analyst questions. */

export const TECHNIQUE_ID_RE = /\bT\d{4}(?:\.\d+)?\b/i;

export function extractTechniqueIdFromQuestion(question: string): string | null {
  const match = question.match(TECHNIQUE_ID_RE);
  return match ? match[0].toUpperCase() : null;
}

export function isBareTechniqueIdQuestion(question: string): boolean {
  return /^t\d{4}(?:\.\d+)?$/i.test(question.trim());
}
