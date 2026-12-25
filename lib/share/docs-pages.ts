import { docsReleasePath, getDocsRelease } from "@/lib/docs/releases";
import { BRAND_NAME } from "@/lib/brand-constants";

const LOOKUP_PRODUCT_NAME = "Lookup";

export type DocsSharePage = {
  path: string;
  title: string;
  dek: string;
};

export const DOCS_SHARE_PAGES: readonly DocsSharePage[] = [
  {
    path: "/docs",
    title: `Documentation · ${LOOKUP_PRODUCT_NAME}`,
    dek: `How to use ${BRAND_NAME} ${LOOKUP_PRODUCT_NAME} end to end — sign up, research indicators, reports, and account settings.`,
  },
  {
    path: "/docs/releases",
    title: `Releases · ${LOOKUP_PRODUCT_NAME}`,
    dek: `What's new in ${BRAND_NAME} ${LOOKUP_PRODUCT_NAME} — shipped features and product changes.`,
  },
  {
    path: "/docs/skills",
    title: `Skills · ${LOOKUP_PRODUCT_NAME}`,
    dek: `Install and use ${LOOKUP_PRODUCT_NAME} Skills — recommend-only playbooks for the Investigation assistant.`,
  },
  {
    path: "/docs/mcp",
    title: `Remote MCP · ${LOOKUP_PRODUCT_NAME}`,
    dek: `Connect remote MCP clients to ${LOOKUP_PRODUCT_NAME} — authorization, tools, quotas, and setup.`,
  },
  {
    path: "/docs/api",
    title: `API v1 · Developer docs`,
    dek: `REST API v1 reference for ${BRAND_NAME} — authentication, endpoints, and examples.`,
  },
  {
    path: "/docs/api/deprecation",
    title: "API deprecation policy",
    dek: `How ${BRAND_NAME} versions and sunsets /api/v1 endpoints.`,
  },
];

export function getDocsSharePage(path: string): DocsSharePage | undefined {
  const normalized = normalizeSharePath(path);
  const exact = DOCS_SHARE_PAGES.find((page) => page.path === normalized);
  if (exact) return exact;
  const releaseId = normalized.startsWith("/docs/releases/")
    ? normalized.slice("/docs/releases/".length)
    : "";
  if (!releaseId || releaseId.includes("/")) return undefined;
  const release = getDocsRelease(releaseId);
  if (!release) return undefined;
  return {
    path: docsReleasePath(release),
    title: release.title,
    dek: release.summary,
  };
}

export function normalizeSharePath(path: string): string {
  const stripped = path.split("?")[0].split("#")[0].trim();
  if (stripped.length > 1 && stripped.endsWith("/")) {
    return stripped.slice(0, -1);
  }
  return stripped || "/";
}
