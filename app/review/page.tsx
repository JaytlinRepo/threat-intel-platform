import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BRAND_LEGAL_NAME, BRAND_NAME, brandSupportEmail } from "@/lib/brand";
import { PageBrandHeader } from "@/components/shell/brand-mark";
import { BrandXFollowLink } from "@/components/shell/brand-x-link";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { ReviewForm } from "@/components/review/review-form";

export const metadata = {
  title: `Leave a review · ${BRAND_NAME}`,
  description: `Share your experience with ${BRAND_NAME}.`,
};

export default function ReviewPage() {
  return (
    <div className="flex min-h-screen flex-col bg-transparent text-foreground">
      <PageBrandHeader
        end={
          <div className="flex items-center gap-4">
            <ThemeToggle compact />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-[15px] font-medium text-foreground/75 hover:text-foreground"
            >
              <ArrowRight className="h-3.5 w-3.5 rotate-180" />
              Back to home
            </Link>
          </div>
        }
      />

      <main className="mx-auto w-full max-w-xl flex-1 px-6 py-20 md:py-28">
        <p className="text-[13px] uppercase tracking-[0.18em] text-foreground/60">Feedback</p>
        <h1 className="mt-3 text-3xl md:text-4xl font-medium tracking-[-0.025em] text-foreground">
          Leave a review
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-foreground/65">
          A quick note on how {BRAND_NAME} is working for you. It goes straight to the team.
        </p>

        <ReviewForm supportEmail={brandSupportEmail()} brandName={BRAND_NAME} />
      </main>

      <footer className="mt-auto border-t border-foreground/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-12 text-[13px] text-foreground/60">
          <span>{BRAND_LEGAL_NAME} · evidence-first · per-tenant by default</span>
          <BrandXFollowLink />
        </div>
      </footer>
    </div>
  );
}
