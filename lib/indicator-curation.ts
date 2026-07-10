// Analyst curation — editable description and tags on indicator records.
// See CLAUDE.md § Agent notes for future AI-assisted drafting.

export function normalizeIndicatorTag(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/:/g, "-")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function parseIndicatorTagsInput(raw: string): string[] {
  const parts = raw.split(/[,;\n]+/).map(normalizeIndicatorTag).filter(Boolean);
  return [...new Set(parts)];
}
