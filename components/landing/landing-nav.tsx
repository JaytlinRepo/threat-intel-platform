"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BrandMarkLink } from "@/components/shell/brand-mark";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { buildLookupLoginUrl } from "@/lib/lookup-product";
import { cn } from "@/lib/utils";

const SCROLL_FLOAT_THRESHOLD_PX = 24;

export function LandingNav() {
  const [isFloating, setIsFloating] = useState(false);

  useEffect(() => {
    const updateFloating = () => {
      setIsFloating(window.scrollY > SCROLL_FLOAT_THRESHOLD_PX);
    };
    updateFloating();
    window.addEventListener("scroll", updateFloating, { passive: true });
    return () => window.removeEventListener("scroll", updateFloating);
  }, []);

  return (
    <header
      className={cn(
        "sticky z-40 transition-[top,padding] duration-300 ease-out",
        isFloating ? "top-3 px-3 md:top-4 md:px-6" : "top-0 px-0"
      )}
    >
      <div
        className={cn(
          "flex h-[72px] w-full items-center gap-6 px-6 transition-[border-radius,box-shadow,border-color,background-color] duration-300 ease-out md:px-10",
          isFloating
            ? "rounded-2xl border border-foreground/12 bg-background shadow-[0_12px_40px_-16px_rgba(0,0,0,0.45)]"
            : "rounded-none border-b border-foreground/10 bg-background shadow-none"
        )}
      >
        <BrandMarkLink href="/" />
        <nav className="ml-auto hidden items-center gap-9 text-[15px] text-foreground/75 md:flex">
          <NavItem label="Threat Intel" href="/#threat-intel" />
          <Link
            href="/pricing"
            className="inline-flex items-center text-foreground/75 transition-colors hover:text-foreground"
          >
            Pricing
          </Link>
          <Link
            href="/docs"
            className="inline-flex items-center text-foreground/75 transition-colors hover:text-foreground"
          >
            Documentation
          </Link>
          <Link
            href="/news"
            className="inline-flex items-center text-foreground/75 transition-colors hover:text-foreground"
          >
            News
          </Link>
        </nav>
        <ThemeToggle compact className="hidden md:inline-flex" />
        <Link
          href="/contact"
          className="hidden items-center text-[15px] font-medium text-foreground/75 transition-colors hover:text-foreground md:inline-flex"
        >
          Contact
        </Link>
        <Link
          href={buildLookupLoginUrl()}
          className="hidden items-center text-[15px] font-medium text-foreground/75 transition-colors hover:text-foreground md:inline-flex"
        >
          Sign In
        </Link>
        <a
          href="#demo"
          className="inline-flex items-center gap-2 rounded-full border border-foreground/35 bg-transparent px-4 py-2 text-[14px] font-medium text-foreground transition-colors hover:border-foreground/70"
        >
          <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
          Get Demo
        </a>
      </div>
    </header>
  );
}

function NavItem({ label, href }: { label: string; href: string }) {
  return (
    <a
      href={href}
      className="inline-flex items-center text-foreground/75 transition-colors hover:text-foreground"
    >
      {label}
    </a>
  );
}
