import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { AppFooter } from "@/components/shell/app-footer";
import { BrandMarkLink } from "@/components/shell/brand-mark";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { cn } from "@/lib/utils";

/** Shared Lookup/platform auth chrome — WDSGN-inspired: open canvas, large title, switch panel. */
export function AuthPageShell({
  wordmark: _wordmark,
  homeHref = "/",
  children,
  footerNote,
}: {
  wordmark: string;
  homeHref?: string;
  children: ReactNode;
  footerNote?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-transparent text-foreground">
      {/* Ambient brand wash — the same identity as the landing & lookup surfaces. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[560px]"
        style={{
          background:
            "radial-gradient(58% 100% at 50% 0%, hsl(var(--brand-magenta) / 0.14), hsl(var(--brand-cyan) / 0.07) 46%, transparent 72%)",
        }}
      />
      <header className="relative z-10 border-b border-foreground/10">
        <div className="flex h-16 w-full items-center justify-between gap-4 px-6 md:h-20 md:px-10">
          <BrandMarkLink href={homeHref} />
          <ThemeToggle compact />
        </div>
      </header>

      <main className="relative z-10 flex flex-1 flex-col items-center px-6 pb-16 pt-6 md:pt-10">
        <div className="w-full max-w-md space-y-8 rounded-2xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-6 shadow-[0_28px_80px_-36px_hsl(var(--brand-magenta)/0.5)] backdrop-blur-[2px] md:p-8">
          {children}
        </div>
        {footerNote ? (
          <div className="mt-10 w-full max-w-md text-center text-[13px] leading-relaxed text-foreground/55">
            {footerNote}
          </div>
        ) : null}
      </main>

      <div className="relative z-10 px-6 pb-8 md:px-10">
        <AppFooter />
      </div>
    </div>
  );
}

export function AuthFormHeader({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <header className="space-y-3">
      <h1 className="text-balance text-[40px] font-medium leading-[1.05] tracking-[-0.03em] text-foreground md:text-[48px]">
        {title}
      </h1>
      {description ? (
        <p className="max-w-[34ch] text-[15px] leading-relaxed text-foreground/65">
          {description}
        </p>
      ) : null}
    </header>
  );
}

export function AuthOrDivider() {
  return (
    <div className="flex items-center gap-4 py-1">
      <span className="h-px flex-1 bg-foreground/10" />
      <span className="text-[12px] uppercase tracking-[0.16em] text-foreground/45">or</span>
      <span className="h-px flex-1 bg-foreground/10" />
    </div>
  );
}

export function AuthField({
  label,
  htmlFor,
  required,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-[13px] text-foreground/75">
        {label}
        {required ? (
          <abbr
            title="Required"
            className="ml-1 no-underline text-sky-700 dark:text-[hsl(var(--brand-cyan))]"
          >
            ✻
          </abbr>
        ) : null}
      </label>
      {children}
      {hint ? <p className="text-[12px] leading-relaxed text-foreground/50">{hint}</p> : null}
    </div>
  );
}

export const AUTH_INPUT_CLASS =
  "w-full rounded-xl border border-foreground/12 bg-foreground/[0.03] px-3.5 py-3 text-[15px] text-foreground outline-none transition-colors placeholder:text-foreground/35 focus:border-[hsl(var(--brand-cyan))]/45 focus:bg-foreground/[0.05] dark:bg-black/30";

export function AuthPrimaryButton({
  children,
  className,
  type = "submit",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-[15px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function AuthSecondaryButton({
  children,
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-foreground/14 bg-foreground/[0.04] dark:bg-black/20 px-4 py-2.5 text-[15px] font-medium text-foreground transition-colors hover:border-foreground/25 hover:bg-foreground/[0.07] disabled:opacity-60 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function AuthNote({
  children,
  tone = "default",
}: {
  children: ReactNode;
  tone?: "default" | "warning" | "error" | "success";
}) {
  const toneClass =
    tone === "warning"
      ? "border-amber-600/35 bg-amber-500/[0.12] text-amber-950 dark:border-amber-400/25 dark:bg-amber-400/[0.07] dark:text-amber-50/90"
      : tone === "error"
        ? "border-red-600/40 bg-red-500/[0.12] text-red-900 dark:border-red-400/30 dark:bg-red-500/[0.08] dark:text-red-100/90"
        : tone === "success"
          ? "border-emerald-600/35 bg-emerald-500/[0.12] text-emerald-950 dark:border-emerald-400/25 dark:bg-emerald-500/[0.08] dark:text-emerald-100/90"
          : "border-foreground/10 bg-foreground/[0.03] text-foreground/70";
  return (
    <p role="alert" className={cn("rounded-xl border px-3.5 py-3 text-[13px] leading-relaxed", toneClass)}>
      {children}
    </p>
  );
}

export function AuthSwitchPanel({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-foreground/10 bg-foreground/[0.02] px-5 py-8 text-center">
      <h2 className="text-[22px] font-medium tracking-[-0.02em] text-foreground">{title}</h2>
      <p className="mx-auto mt-2 max-w-[32ch] text-[14px] leading-relaxed text-foreground/60">
        {description}
      </p>
      <div className="mt-5 flex justify-center">{action}</div>
    </section>
  );
}
