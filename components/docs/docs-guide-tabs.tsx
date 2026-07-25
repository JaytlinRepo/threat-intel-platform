"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SOFT_TAB_STRIP_CLASS, softTabItemClass } from "@/components/design-system";

const DOC_GUIDES = [
  {
    href: "/docs",
    label: "Lookup guide",
    match: (path: string) => path === "/docs" || path === "/docs/",
  },
  {
    href: "/docs/releases",
    label: "Releases",
    match: (path: string) => path.startsWith("/docs/releases"),
  },
  {
    href: "/news?from=docs",
    label: "News",
    match: (path: string) => path === "/news" || path.startsWith("/news/"),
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

/**
 * Documentation guide tabs — soft tabs, not liquid glass.
 * Kept mounted via app/docs/layout.tsx.
 */
export function DocsGuideTabs() {
  const pathname = usePathname() || "/docs";

  return (
    <nav aria-label="Documentation guides" className={SOFT_TAB_STRIP_CLASS}>
      {DOC_GUIDES.map((guide) => {
        const active = guide.match(pathname);
        return (
          <Link
            key={guide.href}
            href={guide.href}
            aria-current={active ? "page" : undefined}
            className={softTabItemClass(active)}
          >
            {guide.label}
          </Link>
        );
      })}
    </nav>
  );
}
