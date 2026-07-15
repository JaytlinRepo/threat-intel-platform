import Link from "next/link";
import { PageBrandHeader } from "@/components/shell/brand-mark";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { BRAND_NAME } from "@/lib/brand";

export function NewsChrome({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-transparent text-foreground">
      <PageBrandHeader
        end={
          <div className="flex flex-wrap items-center gap-4 text-[15px]">
            <ThemeToggle compact />
            <Link href="/news" className="text-foreground/75 hover:text-foreground">
              News
            </Link>
            <Link href="/docs" className="text-foreground/75 hover:text-foreground">
              Docs
            </Link>
            <Link href="/" className="text-foreground/75 hover:text-foreground">
              Home
            </Link>
          </div>
        }
      />
      {children}
      <footer className="border-t border-foreground/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-6 py-8 text-[13px] text-foreground/65">
          <span className="font-medium text-foreground/80">{BRAND_NAME}</span>
          <span className="text-foreground/55">·</span>
          <Link href="/docs/releases" className="hover:text-foreground">
            Releases changelog
          </Link>
          <Link href="/contact" className="hover:text-foreground">
            Contact
          </Link>
        </div>
      </footer>
    </div>
  );
}
