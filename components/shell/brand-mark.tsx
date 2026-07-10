import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { BRAND_WORDMARK } from "@/lib/brand";
import { cn } from "@/lib/utils";

function BrandMarkGlyph({ className }: { className?: string }) {
  return (
    <>
      <Image
        src="/brand/globe-mark.png"
        alt=""
        width={48}
        height={48}
        className={cn("h-12 w-12 shrink-0", className)}
        priority
      />
      <span className="text-[15px] font-semibold tracking-[0.04em] text-[#D6D8D8]">
        {BRAND_WORDMARK}
      </span>
    </>
  );
}

/** Intellescope mark + wordmark — always used at the far-left of page headers. */
export function BrandMarkLink({
  href = "/",
  className,
  markClassName,
}: {
  href?: string;
  className?: string;
  /** @deprecated Kept for call-site compatibility; the globe mark ignores fill overrides. */
  markClassName?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={BRAND_WORDMARK}
      className={cn("flex shrink-0 items-center gap-1.25", className)}
    >
      <BrandMarkGlyph className={markClassName} />
    </Link>
  );
}

/** Same mark as a button (e.g. Lookup app shell “go home”). */
export function BrandMarkButton({
  onClick,
  className,
  markClassName,
  "aria-label": ariaLabel = BRAND_WORDMARK,
}: {
  onClick: () => void;
  className?: string;
  /** @deprecated Kept for call-site compatibility; the globe mark ignores fill overrides. */
  markClassName?: string;
  "aria-label"?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={cn("flex shrink-0 items-center gap-1.25 hover:opacity-90", className)}
    >
      <BrandMarkGlyph className={markClassName} />
    </button>
  );
}

/** Full-bleed top bar: logo pinned to the far-left viewport edge (with page padding). */
export function PageBrandHeader({
  href = "/",
  end,
  className,
  barClassName,
}: {
  href?: string;
  end?: ReactNode;
  className?: string;
  barClassName?: string;
}) {
  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-white/10 bg-background/85 backdrop-blur",
        className
      )}
    >
      <div
        className={cn(
          "flex h-[72px] w-full items-center justify-between gap-6 px-6 md:px-10",
          barClassName
        )}
      >
        <BrandMarkLink href={href} />
        {end ? <div className="flex items-center gap-3">{end}</div> : null}
      </div>
    </header>
  );
}
