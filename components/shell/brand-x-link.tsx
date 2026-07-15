import { BRAND_X_HANDLE, BRAND_X_URL } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** Inline X (Twitter) mark — lucide has no stable X brand icon. */
function XMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={cn("h-3.5 w-3.5 fill-current", className)}
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.727-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77z" />
    </svg>
  );
}

/** “Follow us” + X account link for marketing footers. */
export function BrandXFollowLink({ className }: { className?: string }) {
  return (
    <a
      href={BRAND_X_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex items-center gap-2 text-foreground/70 transition-colors hover:text-foreground",
        className
      )}
    >
      <span>Follow us</span>
      <span className="inline-flex items-center gap-1.5 text-foreground/85">
        <XMark />
        <span className="font-medium">@{BRAND_X_HANDLE}</span>
      </span>
    </a>
  );
}
