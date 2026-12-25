import type { DocsRelease } from "@/lib/docs/releases";

export type ReleaseChapter = {
  id: string;
  text: string;
};

/** Jump targets for a release preview — one chapter per named section. */
export function listReleaseChapters(release: DocsRelease): ReleaseChapter[] {
  const used = new Map<string, number>();
  return release.sections.map((section) => ({
    id: nextChapterId(section.title, used),
    text: section.title,
  }));
}

function nextChapterId(raw: string, used: Map<string, number>): string {
  const stem = chapterStem(raw);
  const count = (used.get(stem) ?? 0) + 1;
  used.set(stem, count);
  return count === 1 ? stem : `${stem}-${count}`;
}

function chapterStem(plain: string): string {
  const slug = plain
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || "section";
}
