"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { dismissTeaching, type TeachingKey } from "@/lib/teaching-state";

interface TeachingCardProps {
  teachingKey: TeachingKey;
  title: string;
  children: React.ReactNode;
  className?: string;
}

/** First-run orientation card — dismiss persists in localStorage. */
export function TeachingCard({ teachingKey, title, children, className }: TeachingCardProps) {
  const { show, dismiss } = useTeachingDismissed(teachingKey);
  if (!show) return null;

  return (
    <div
      className={
        "relative rounded-xl border border-[hsl(var(--brand-cyan)/0.35)] bg-[hsl(var(--brand-cyan)/0.06)] p-4 " +
        (className ?? "")
      }
      role="note"
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss guide"
        className="absolute right-3 top-3 rounded-md p-1 text-foreground/55 hover:bg-foreground/[0.06] hover:text-foreground"
      >
        <X className="h-3.5 w-3.5" />
      </button>
      <div className="pr-8">
        <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
          Tool Tips
        </div>
        <h3 className="mt-1 text-[15px] font-medium text-foreground">{title}</h3>
        <div className="mt-2 space-y-2 text-[14px] leading-relaxed text-foreground/80">
          {children}
        </div>
      </div>
    </div>
  );
}

export function TeachingStep({
  n,
  children,
}: {
  n: number;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-2.5">
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-foreground/15 bg-foreground/[0.04] dark:bg-black/20 font-mono text-[11px] text-foreground/80">
        {n}
      </span>
      <div className="min-w-0 pt-px">{children}</div>
    </div>
  );
}

export function TeachingLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="font-medium text-foreground underline underline-offset-2 hover:text-foreground"
    >
      {children}
    </Link>
  );
}

export function useTeachingDismissed(key: TeachingKey) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      setShow(window.localStorage.getItem(key) !== "dismissed");
    } catch {
      setShow(false);
    }
  }, [key]);

  function dismiss() {
    dismissTeaching(key);
    setShow(false);
  }

  return { show, dismiss };
}
