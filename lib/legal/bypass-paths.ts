import { LOOKUP_SHARED_PATH, LOOKUP_VERIFY_ACCOUNT_PATH } from "@/lib/lookup-product";

/** Paths that must remain reachable without accepting current legal docs. */
export function isLegalAcceptanceBypassPath(pathname: string): boolean {
  if (pathname.startsWith("/legal")) return true;
  if (pathname.startsWith("/login") || pathname.startsWith("/signup")) return true;
  if (pathname.startsWith("/auth/")) return true;
  if (pathname.startsWith("/api/")) return true;
  if (pathname.startsWith(LOOKUP_VERIFY_ACCOUNT_PATH)) return true;
  if (pathname.startsWith("/lookup/verify-email")) return true;
  if (pathname.startsWith(LOOKUP_SHARED_PATH)) return true;
  if (pathname.startsWith("/contact")) return true;
  if (pathname.startsWith("/docs")) return true;
  if (pathname.startsWith("/news")) return true;
  if (pathname.startsWith("/academy")) return true;
  return false;
}
