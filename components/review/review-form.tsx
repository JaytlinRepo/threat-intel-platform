"use client";

import { useState } from "react";
import { Check, Star } from "lucide-react";
import { cn } from "@/lib/utils";

const RATING_LABELS = ["", "Poor", "Fair", "Good", "Great", "Excellent"] as const;

/**
 * Minimal "leave a review" form — a 5-star rating and an optional note. On
 * submit it opens a prefilled email to the team (no backend, matching /contact)
 * and fades to a quiet thank-you.
 */
export function ReviewForm({ supportEmail, brandName }: { supportEmail: string; brandName: string }) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [note, setNote] = useState("");
  const [name, setName] = useState("");
  const [sent, setSent] = useState(false);

  const active = hover || rating;

  function submit() {
    if (rating === 0) return;
    const subject = `${brandName} review — ${rating}/5`;
    const body = [
      `Rating: ${rating}/5 (${RATING_LABELS[rating]})`,
      name.trim() ? `From: ${name.trim()}` : null,
      "",
      note.trim() || "(no additional comments)",
    ]
      .filter((line) => line !== null)
      .join("\n");
    window.location.href = `mailto:${supportEmail}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`;
    setSent(true);
  }

  if (sent) {
    return (
      <div className="mt-14 flex flex-col items-center text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-full border border-foreground/10 bg-foreground/[0.03]">
          <Check className="h-5 w-5 text-foreground/70" />
        </div>
        <p className="mt-5 text-[15px] text-foreground/80">Thank you for the feedback.</p>
        <p className="mt-1.5 text-[13px] text-foreground/50">
          It helps us make {brandName} better.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-14">
      {/* Rating */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              aria-label={`${value} star${value > 1 ? "s" : ""}`}
              onMouseEnter={() => setHover(value)}
              onMouseLeave={() => setHover(0)}
              onClick={() => setRating(value)}
              className="rounded p-0.5 transition-transform hover:scale-110 focus:outline-none focus-visible:ring-1 focus-visible:ring-foreground/25"
            >
              <Star
                className={cn(
                  "h-6 w-6 transition-colors",
                  value <= active
                    ? "fill-amber-400/90 text-amber-400/90"
                    : "text-foreground/20"
                )}
              />
            </button>
          ))}
        </div>
        <span
          className={cn(
            "text-[13px] transition-opacity",
            active ? "text-foreground/55 opacity-100" : "opacity-0"
          )}
        >
          {RATING_LABELS[active] || ""}
        </span>
      </div>

      {/* Note */}
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={4}
        placeholder="What worked, what didn't — anything you'd like us to know. (optional)"
        className="mt-6 w-full resize-none rounded-xl border border-foreground/10 bg-foreground/[0.02] px-4 py-3 text-[14px] leading-relaxed text-foreground outline-none transition-colors placeholder:text-foreground/40 focus:border-foreground/25 focus:bg-foreground/[0.03]"
      />

      {/* Name (optional) */}
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Name (optional)"
        className="mt-3 w-full rounded-xl border border-foreground/10 bg-foreground/[0.02] px-4 py-2.5 text-[14px] text-foreground outline-none transition-colors placeholder:text-foreground/40 focus:border-foreground/25 focus:bg-foreground/[0.03]"
      />

      <div className="mt-6 flex items-center gap-4">
        <button
          type="button"
          onClick={submit}
          disabled={rating === 0}
          className="inline-flex items-center rounded-full bg-foreground px-6 py-2.5 text-[13px] font-medium text-background transition-opacity disabled:cursor-not-allowed disabled:opacity-30"
        >
          Send review
        </button>
        {rating === 0 && (
          <span className="text-[12px] text-foreground/40">Pick a rating to continue</span>
        )}
      </div>
    </div>
  );
}
