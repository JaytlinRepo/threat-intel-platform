import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { DocsSearchBar } from "@/components/docs/docs-search-bar";
import { PageBrandHeader } from "@/components/shell/brand-mark";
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
    <div className="min-h-screen bg-transparent text-[#D6D8D8]">
      <PageBrandHeader
        end={
          <div className="flex flex-wrap items-center gap-4 text-[15px]">
            <Link href="/" className="text-[#D6D8D8]/75 hover:text-[#D6D8D8]">
              Home
            </Link>
            <Link
              href={buildLookupLoginUrl()}
              className="inline-flex items-center gap-1.5 font-medium text-[#D6D8D8]/75 hover:text-[#D6D8D8]"
            >
              Open Lookup <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        }
      />
      <div className="border-b border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            <span className="mr-3 self-center text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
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
                      ? "bg-white/[0.06] text-[#D6D8D8]"
                      : "text-[#D6D8D8]/65 hover:bg-white/[0.04] hover:text-[#D6D8D8]"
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
    <div className="overflow-hidden rounded-lg border border-white/10 bg-black/40">
      {label ? (
        <div className="border-b border-white/10 px-3 py-1.5 text-[11px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">
          {label}
        </div>
      ) : null}
      <pre className="overflow-x-auto p-4 font-mono text-[12px] leading-relaxed text-[#D6D8D8]/85">
        <code>{children}</code>
      </pre>
    </div>
  );
}

export function DocsMethodBadge({ method }: { method: string }) {
  return (
    <span className="inline-flex min-w-[3.25rem] justify-center rounded border border-white/15 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wide text-[#D6D8D8]/80">
      {method}
    </span>
  );
}
