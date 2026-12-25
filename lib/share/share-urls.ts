import { BRAND_APP_URL } from "@/lib/brand-constants";
import { normalizeSharePath } from "@/lib/share/docs-pages";

export const SHARE_OG_SIZE = { width: 1200, height: 630 } as const;

export function canonicalShareUrl(path: string): string {
  const normalized = normalizeSharePath(path);
  return `${BRAND_APP_URL}${normalized}`;
}

export function shareOgImagePath(path: string): string {
  const params = new URLSearchParams({ path: normalizeSharePath(path) });
  return `/api/share/og?${params.toString()}`;
}

export function shareOgImageUrl(path: string): string {
  return `${BRAND_APP_URL}${shareOgImagePath(path)}`;
}

/** Public images crawlers embed in unfurls — must be loadable cross-origin. */
export function isPublicShareImagePath(pathname: string): boolean {
  return (
    pathname === "/api/share/og" ||
    pathname.startsWith("/api/news/blog/assets/")
  );
}

export function twitterShareUrl(url: string, text: string): string {
  const params = new URLSearchParams({ url, text });
  return `https://twitter.com/intent/tweet?${params.toString()}`;
}

export function linkedInShareUrl(url: string): string {
  const params = new URLSearchParams({ url });
  return `https://www.linkedin.com/sharing/share-offsite/?${params.toString()}`;
}

export function facebookShareUrl(url: string): string {
  const params = new URLSearchParams({ u: url });
  return `https://www.facebook.com/sharer/sharer.php?${params.toString()}`;
}
