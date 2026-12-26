"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Menu, Moon, Sun } from "lucide-react";
import { IdeAvatarMenu } from "@/components/ide/ide-avatar-menu";
import { BrandMarkLink } from "@/components/shell/brand-mark";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { useTheme } from "@/components/shell/theme-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { buildLookupLoginUrl } from "@/lib/lookup-product";
import { cn } from "@/lib/utils";

const SCROLL_FLOAT_THRESHOLD_PX = 24;

export function LandingNav() {
  const pathname = usePathname();
  const [isFloating, setIsFloating] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const isDocs = pathname === "/docs" || pathname.startsWith("/docs/");
  const isNews = pathname === "/news" || pathname.startsWith("/news/");
  const isAcademy = pathname === "/academy" || pathname.startsWith("/academy/");
  const isContact = pathname === "/contact" || pathname.startsWith("/contact/");
  const signInHref = buildLookupLoginUrl();

  useEffect(() => {
    const updateFloating = () => {
      setIsFloating(window.scrollY > SCROLL_FLOAT_THRESHOLD_PX);
    };
    updateFloating();
    window.addEventListener("scroll", updateFloating, { passive: true });
    return () => window.removeEventListener("scroll", updateFloating);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  return (
    <header
      className={cn(
        "sticky z-40 transition-[top,padding] duration-300 ease-out",
        isFloating ? "top-3 px-3 md:top-4 md:px-6" : "top-0 px-0"
      )}
    >
      <div
        className={cn(
          "flex h-[72px] w-full items-center gap-3 px-4 transition-[border-radius,box-shadow,border-color,background-color] duration-300 ease-out sm:gap-6 sm:px-6 md:px-10",
          isFloating
            ? "rounded-2xl border border-foreground/12 bg-background shadow-[0_12px_40px_-16px_rgba(0,0,0,0.45)]"
            : "rounded-none border-b border-foreground/10 bg-background shadow-none"
        )}
      >
        <BrandMarkLink href="/" className="max-[379px]:[&>span]:hidden" />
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
        <LandingSignInLink href={signInHref} />
        <a
          href="/#demo"
          className="ml-auto inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-foreground/35 bg-transparent px-3 py-2 text-[14px] font-medium text-foreground transition-colors hover:border-foreground/70 sm:px-4 md:ml-0"
        >
          <span className="inline-block h-2 w-2 rounded-full bg-gradient-to-br from-[#C66EE0] to-[#7DD3E0]" />
          Get Demo
        </a>
        <LandingMobileMenu
          open={menuOpen}
          onOpenChange={setMenuOpen}
          isDocs={isDocs}
          isNews={isNews}
          isAcademy={isAcademy}
          isContact={isContact}
          signInHref={signInHref}
        />
        <LandingAccountMenu />
      </div>
    </header>
  );
}

function LandingMobileMenu({
  open,
  onOpenChange,
  isDocs,
  isNews,
  isAcademy,
  isContact,
  signInHref,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isDocs: boolean;
  isNews: boolean;
  isAcademy: boolean;
  isContact: boolean;
  signInHref: string;
}) {
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-foreground/70 transition-colors hover:bg-foreground/[0.06] hover:text-foreground md:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-64 max-h-[min(85vh,32rem)] overflow-y-auto"
      >
        <DropdownMenuItem asChild>
          <a
            href="/#threat-intel"
            className="flex items-center text-[15px] text-foreground/85"
            onClick={() => onOpenChange(false)}
          >
            Threat Intel
          </a>
        </DropdownMenuItem>
        <MobileNavLink href="/pricing">Pricing</MobileNavLink>
        <MobileNavLink href="/docs" current={isDocs}>
          Documentation
        </MobileNavLink>
        <MobileNavLink href="/news" current={isNews}>
          News
        </MobileNavLink>
        <MobileNavLink href="/academy" current={isAcademy}>
          Academy
        </MobileNavLink>
        <MobileNavLink href="/contact" current={isContact}>
          Contact
        </MobileNavLink>
        <MobileSignInLink href={signInHref} />
        <DropdownMenuSeparator />
        <ThemeMenuRow />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function MobileNavLink({
  href,
  current,
  children,
}: {
  href: string;
  current?: boolean;
  children: string;
}) {
  const router = useRouter();
  return (
    <DropdownMenuItem
      onSelect={() => router.push(href)}
      className={cn(
        "flex items-center text-[15px]",
        current ? "font-semibold text-foreground" : "text-foreground/85"
      )}
      aria-current={current ? "page" : undefined}
    >
      {children}
    </DropdownMenuItem>
  );
}

function MobileSignInLink({ href }: { href: string }) {
  const { status } = useSession();
  const router = useRouter();
  if (status !== "unauthenticated") return null;
  return (
    <DropdownMenuItem
      onSelect={() => router.push(href)}
      className="flex items-center text-[15px] text-foreground/85"
    >
      Sign In
    </DropdownMenuItem>
  );
}

function ThemeMenuRow() {
  const { theme, toggleTheme } = useTheme();
  const nextLabel =
    theme === "light" ? "Switch to dark mode" : "Switch to light mode";

  return (
    <DropdownMenuItem
      onSelect={(event) => {
        event.preventDefault();
        toggleTheme();
      }}
      className="flex items-center justify-between text-[15px] text-foreground/85"
      title={nextLabel}
    >
      Theme
      <span className="relative inline-flex h-4 w-4" aria-hidden>
        <Moon className="absolute inset-0 h-4 w-4 opacity-100 dark:opacity-0" />
        <Sun className="absolute inset-0 h-4 w-4 opacity-0 dark:opacity-100" />
      </span>
    </DropdownMenuItem>
  );
}

function LandingSignInLink({ href }: { href: string }) {
  const { status } = useSession();
  if (status !== "unauthenticated") return null;
  return (
    <Link
      href={href}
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
