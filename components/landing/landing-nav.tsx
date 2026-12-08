"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { IdeAvatarMenu } from "@/components/ide/ide-avatar-menu";
import { BrandMarkLink } from "@/components/shell/brand-mark";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { buildLookupLoginUrl } from "@/lib/lookup-product";
import { cn } from "@/lib/utils";

const SCROLL_FLOAT_THRESHOLD_PX = 24;

export function LandingNav() {
  const pathname = usePathname();
  const [isFloating, setIsFloating] = useState(false);
  const isDocs = pathname === "/docs" || pathname.startsWith("/docs/");
  const isNews = pathname === "/news" || pathname.startsWith("/news/");
  const isAcademy = pathname === "/academy" || pathname.startsWith("/academy/");
  const isContact = pathname === "/contact" || pathname.startsWith("/contact/");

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
            className={cn(
              "inline-flex items-center transition-colors",
              isDocs
                ? "font-medium text-foreground"
                : "text-foreground/75 hover:text-foreground"
            )}
            aria-current={isDocs ? "page" : undefined}
          >
            Documentation
          </Link>
          <Link
            href="/news"
            className={cn(
              "inline-flex items-center transition-colors",
              isNews
                ? "font-medium text-foreground"
                : "text-foreground/75 hover:text-foreground"
            )}
            aria-current={isNews ? "page" : undefined}
          >
            News
          </Link>
          <Link
            href="/academy"
            className={cn(
              "inline-flex items-center transition-colors",
              isAcademy
                ? "font-medium text-foreground"
                : "text-foreground/75 hover:text-foreground"
            )}
            aria-current={isAcademy ? "page" : undefined}
          >
            Academy
          </Link>
        </nav>
        <ThemeToggle compact className="hidden md:inline-flex" />
        <Link
          href="/contact"
          className={cn(
            "hidden items-center text-[15px] font-medium transition-colors md:inline-flex",
            isContact
              ? "text-foreground"
              : "text-foreground/75 hover:text-foreground"
          )}
          aria-current={isContact ? "page" : undefined}
        >
          Contact
        </Link>
        <LandingSignInLink />
        <a
          href="/#demo"
          className="inline-flex items-center gap-2 rounded-full border border-foreground/35 bg-transparent px-4 py-2 text-[14px] font-medium text-foreground transition-colors hover:border-foreground/70"
        >
          <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
          Get Demo
        </a>
        <LandingAccountMenu />
      </div>
    </header>
  );
}

function LandingSignInLink() {
  const { status } = useSession();
  if (status !== "unauthenticated") return null;
  return (
    <Link
      href={buildLookupLoginUrl()}
      className="hidden items-center text-[15px] font-medium text-foreground/75 transition-colors hover:text-foreground md:inline-flex"
    >
      Sign In
    </Link>
  );
}

function LandingAccountMenu() {
  const { status } = useSession();
  if (status !== "authenticated") return null;
  return <IdeAvatarMenu />;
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
