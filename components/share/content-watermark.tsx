import Image from "next/image";
import { BRAND_WORDMARK } from "@/lib/brand-constants";

/** Small brand mark at the end of a document or post — not page chrome. */
export function ContentWatermark() {
  return (
    <p
      aria-hidden
      className="flex items-center justify-center gap-1.5 px-6 pb-8 pt-4 text-[11px] font-medium tracking-[0.16em] text-foreground/55"
    >
      <Image
        src="/brand/globe-mark.png"
        alt=""
        width={14}
        height={14}
        className="h-3.5 w-3.5 brightness-0 dark:brightness-100"
      />
      <span>{BRAND_WORDMARK}</span>
    </p>
  );
}
