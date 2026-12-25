import Link from "next/link";
import { ReleaseInline } from "@/components/docs/release-inline";
import type { ReleaseChapter } from "@/lib/docs/release-chapters";
import {
  docsReleasePath,
  formatReleaseDate,
  type DocsRelease,
  type DocsReleaseSection,
} from "@/lib/docs/releases";
import { cn } from "@/lib/utils";

export function ReleaseNote({
  release,
  permalink = false,
  compact = false,
  chapters,
}: {
  release: DocsRelease;
  /** When true, the title is a shareable /docs/releases/[id] link. */
  permalink?: boolean;
  /** List row: date, title, summary — full sections wait for the preview. */
  compact?: boolean;
  /** Preview-only jump targets, one per section. */
  chapters?: readonly ReleaseChapter[];
}) {
  const path = docsReleasePath(release);
  const title = permalink ? (
    <Link href={path} scroll={false} className="text-foreground hover:underline">
      {release.title}
    </Link>
  ) : (
    release.title
  );
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <time
          dateTime={release.date}
          className="font-mono text-[12px] tabular-nums text-foreground/55"
        >
          {formatReleaseDate(release.date)}
        </time>
        {permalink || compact ? (
          <h3 className="text-[20px] font-medium tracking-tight">{title}</h3>
        ) : (
          <h1 className="text-[28px] font-medium tracking-tight md:text-[32px]">{title}</h1>
        )}
      </div>
      <p className="text-[15px] leading-relaxed text-foreground/75">{release.summary}</p>
      {compact ? null : (
        <>
          {chapters && chapters.length >= 2 ? (
            <ReleaseChapterNav chapters={chapters} />
          ) : null}
          <div className="space-y-6">
            {release.sections.map((section, index) => (
              <ReleaseSection
                key={section.title}
                section={section}
                chapterId={chapters?.[index]?.id}
                permalink={permalink}
              />
            ))}
          </div>
          {release.links && release.links.length > 0 ? (
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
              {release.links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="text-foreground/80 underline hover:text-foreground"
                >
                  {link.label}
                </Link>
              ))}
            </p>
          ) : null}
        </>
      )}
    </>
  );
}

function ReleaseSection({
  section,
  chapterId,
  permalink,
}: {
  section: DocsReleaseSection;
  chapterId?: string;
  permalink: boolean;
}) {
  const isInstruction = section.kind === "instruction";
  const Heading = permalink ? "h4" : "h2";
  return (
    <section id={chapterId} className={cn(chapterId && "scroll-mt-3", "space-y-2")}>
      <p className="text-[12px] uppercase tracking-[0.18em] text-foreground/55">
        {isInstruction ? "Do this" : "Concept"}
      </p>
      <Heading className="text-[17px] font-medium tracking-tight text-foreground">
        {section.title}
      </Heading>
      {section.body ? (
        <p className="text-[14px] leading-relaxed text-foreground/75">
          <ReleaseInline text={section.body} />
        </p>
      ) : null}
      {isInstruction ? (
        <ol className="list-decimal space-y-2 pl-5 text-[14px] leading-relaxed text-foreground/75 marker:text-blue-600 dark:marker:text-blue-400">
          {section.items.map((item) => (
            <li key={item}>
              <ReleaseInline text={item} />
            </li>
          ))}
        </ol>
      ) : section.items.length === 1 ? (
        <p className="text-[14px] leading-relaxed text-foreground/75">
          <ReleaseInline text={section.items[0]!} />
        </p>
      ) : (
        <ul className="space-y-2">
          {section.items.map((item) => (
            <li
              key={item}
              className="flex gap-2 text-[14px] leading-relaxed text-foreground/75"
            >
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary/45" />
              <span>
                <ReleaseInline text={item} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ReleaseChapterNav({ chapters }: { chapters: readonly ReleaseChapter[] }) {
  return (
    <nav
      aria-label="On this page"
      className="rounded-2xl border border-foreground/15 px-6 py-6"
    >
      <p className="text-[16px] font-semibold tracking-[-0.01em] text-foreground">
        On this page
      </p>
      <ol className="mt-4 list-decimal space-y-3 pl-5 marker:text-blue-600 dark:marker:text-blue-400">
        {chapters.map((chapter) => (
          <li key={chapter.id}>
            <a
              href={`#${chapter.id}`}
              className="text-[15px] leading-snug text-blue-600 transition-colors hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-200"
            >
              {chapter.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
