import Link from "next/link";
import { DocsSearchBar } from "@/components/docs/docs-search-bar";
import { PageBrandHeader } from "@/components/shell/brand-mark";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { CopyValueButton } from "@/components/ui/copy-value-button";
import { BRAND_NAME } from "@/lib/brand";
import { buildLookupLoginUrl } from "@/lib/lookup-product";
import { cn } from "@/lib/utils";

const DOC_GUIDES = [
  { href: "/docs", label: "Lookup guide", match: (path: string) => path === "/docs" },
  {
    href: "/docs/releases",
    label: "Releases",
    match: (path: string) => path.startsWith("/docs/releases"),
  },
  {
    href: "/news",
    label: "News",
    match: (_path: string) => false,
  },
  {
    href: "/docs/skills",
    label: "Skills",
    match: (path: string) => path.startsWith("/docs/skills"),
  },
  {
    href: "/docs/mcp",
    label: "Remote MCP",
    match: (path: string) => path.startsWith("/docs/mcp"),
  },
  {
    href: "/docs/api",
    label: "API v1",
    match: (path: string) => path.startsWith("/docs/api"),
  },
] as const;

export type DocsActivePath =
  | "/docs"
  | "/docs/releases"
  | "/docs/skills"
  | "/docs/mcp"
  | "/docs/api";

export function DocsChrome({
  activePath,
  children,
}: {
  activePath: DocsActivePath;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-transparent text-foreground">
      <PageBrandHeader
        end={
          <div className="flex flex-wrap items-center gap-4 text-[15px]">
            <ThemeToggle compact />
            <Link href="/" className="text-foreground/75 hover:text-foreground">
              Home
            </Link>
            <Link
              href={buildLookupLoginUrl()}
              className="text-foreground/75 hover:text-foreground"
            >
              Sign In
            </Link>
          </div>
        }
      />
      <div className="border-b border-foreground/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            <span className="mr-3 self-center text-[12px] uppercase tracking-[0.18em] text-foreground/55">
              {BRAND_NAME} docs
            </span>
            {DOC_GUIDES.map((guide) => {
              const active = guide.match(activePath);
              return (
                <Link
                  key={guide.href}
                  href={guide.href}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-[14px] transition-colors",
                    active
                      ? "bg-foreground/[0.06] dark:bg-black/40 text-foreground"
                      : "text-foreground/65 hover:bg-foreground/[0.04] hover:text-foreground"
                  )}
                  aria-current={active ? "page" : undefined}
                >
                  {guide.label}
                </Link>
              );
            })}
          </div>
          <DocsSearchBar className="sm:ml-4" />
        </div>
      </div>
      {children}
    </div>
  );
}

export function DocsCodeBlock({
  label,
  children,
}: {
  label?: string;
  children: string;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 shadow-sm">
      {label ? (
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-900/80 px-4 py-2">
          <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-400">
            {label}
          </span>
          <CopyValueButton
            value={children}
            label="Copy"
            size="sm"
            variant="ghost"
            className="text-zinc-400 hover:text-zinc-100"
          />
        </div>
      ) : (
        <div className="flex justify-end border-b border-zinc-800 px-3 py-1.5">
          <CopyValueButton
            value={children}
            label="Copy"
            size="sm"
            variant="ghost"
            className="text-zinc-400 hover:text-zinc-100"
          />
        </div>
      )}
      <pre className="overflow-x-auto px-4 py-4 font-mono text-[13px] leading-relaxed text-zinc-200">
        <code>{children}</code>
      </pre>
    </div>
  );
}

export function DocsMethodBadge({ method }: { method: string }) {
  return (
    <span className="inline-flex min-w-[3.25rem] justify-center rounded border border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 px-1.5 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wide text-foreground/80">
      {method}
    </span>
  );
}
