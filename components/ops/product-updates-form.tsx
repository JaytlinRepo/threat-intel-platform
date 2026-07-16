"use client";

import { useEffect, useState } from "react";
import { Loader2, Mail } from "lucide-react";
import { useCurrentUser } from "@/components/ops/use-current-user";
import { OpsErrorBanner, OpsPageHeader, OpsStatCard } from "@/components/ops/ops-detail-shared";
import {
  opsCountProductUpdateRecipientsAction,
  opsSendProductUpdateAction,
  type ProductUpdateAudience,
} from "@/lib/ops/product-update-actions";
import {
  ENTERPRISE_PRODUCT_UPDATE_CONFIRM_PHRASE,
  PRODUCT_UPDATE_CONFIRM_PHRASE,
} from "@/lib/ops/product-update-confirm";
import { LOOKUP_PRODUCT_NAME } from "@/lib/lookup-product";
import { BRAND_NAME } from "@/lib/brand-constants";
import { cn } from "@/lib/utils";

export function ProductUpdatesForm() {
  const user = useCurrentUser();
  const [audience, setAudience] = useState<ProductUpdateAudience>("lookup");
  const [recipientCount, setRecipientCount] = useState<number | null>(null);
  const [subject, setSubject] = useState("");
  const [headline, setHeadline] = useState("");
  const [bodyPlain, setBodyPlain] = useState("");
  const [ctaUrl, setCtaUrl] = useState("/docs/releases");
  const [ctaLabel, setCtaLabel] = useState("See what's new");
  const [campaignId, setCampaignId] = useState("");
  const [confirmPhrase, setConfirmPhrase] = useState("");
  const [busy, setBusy] = useState<"count" | "dry" | "send" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<string | null>(null);

  const confirmRequired =
    audience === "enterprise"
      ? ENTERPRISE_PRODUCT_UPDATE_CONFIRM_PHRASE
      : PRODUCT_UPDATE_CONFIRM_PHRASE;
  const audienceLabel = audience === "enterprise" ? "Enterprise" : LOOKUP_PRODUCT_NAME;

  useEffect(() => {
    if (audience === "enterprise") {
      setCtaUrl((current) =>
        current === "/lookup" || current === "/docs/releases" ? "/home" : current
      );
      setCtaLabel((current) =>
        current === `Open ${LOOKUP_PRODUCT_NAME}` || current === "See what's new"
          ? `Open ${BRAND_NAME}`
          : current
      );
    } else {
      setCtaUrl((current) =>
        current === "/home" || current === "/lookup" ? "/docs/releases" : current
      );
      setCtaLabel((current) =>
        current === `Open ${BRAND_NAME}` || current === `Open ${LOOKUP_PRODUCT_NAME}`
          ? "See what's new"
          : current
      );
    }
  }, [audience]);

  useEffect(() => {
    if (!user) return;
    setBusy("count");
    setError(null);
    setLastResult(null);
    setRecipientCount(null);
    void opsCountProductUpdateRecipientsAction({ userId: user.id, audience })
      .then((result) => setRecipientCount(result.count))
      .catch((err) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setBusy(null));
  }, [user, audience]);

  async function run(dryRun: boolean) {
    if (!user) return;
    setError(null);
    setLastResult(null);
    setBusy(dryRun ? "dry" : "send");
    try {
      const result = await opsSendProductUpdateAction({
        userId: user.id,
        audience,
        dryRun,
        confirmPhrase: dryRun ? undefined : confirmPhrase,
        content: {
          subject,
          headline,
          bodyPlain,
          ctaUrl,
          ctaLabel,
          campaignId: campaignId.trim() || undefined,
        },
      });
      if (dryRun) {
        setRecipientCount(result.recipientCount);
        setLastResult(
          `Dry run (${audienceLabel}): ${result.recipientCount} opted-in recipient${
            result.recipientCount === 1 ? "" : "s"
          }. No emails sent.`
        );
      } else {
        setLastResult(
          `${audienceLabel}: sent ${result.sent} · skipped ${result.skipped} · failed ${result.failed} (of ${result.recipientCount} opted-in).`
        );
        setConfirmPhrase("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  if (!user) {
    return (
      <div className="flex min-h-[30vh] items-center justify-center text-[14px] text-foreground/70">
        Loading…
      </div>
    );
  }

  const canCompose = subject.trim() && headline.trim() && bodyPlain.trim();

  return (
    <div className="space-y-6">
      <OpsPageHeader
        title="Product updates"
        description={`Email users who opted in under Notifications → Product updates. Default is off. Choose Lookup or Enterprise — each audience uses a separate confirm phrase.`}
      />

      {error ? <OpsErrorBanner message={error} /> : null}

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "lookup", label: LOOKUP_PRODUCT_NAME },
            { id: "enterprise", label: "Enterprise" },
          ] as const
        ).map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => {
              setAudience(option.id);
              setConfirmPhrase("");
            }}
            className={cn(
              "rounded-full border px-3 py-1 text-[13px] transition-colors",
              audience === option.id
                ? "border-[hsl(var(--brand-cyan))]/40 bg-[hsl(var(--brand-cyan))]/10 text-foreground"
                : "border-foreground/10 text-foreground/70 hover:border-foreground/20"
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <OpsStatCard
          icon={Mail}
          label={`${audienceLabel} opted-in`}
          value={recipientCount === null ? "…" : String(recipientCount)}
          detail={
            audience === "enterprise"
              ? "Enterprise tenants with product_updates email enabled"
              : "Lookup accounts with product_updates email enabled"
          }
        />
      </div>

      <div className="space-y-4 rounded-lg border border-foreground/10 bg-foreground/[0.02] p-4">
        <label className="block space-y-1.5">
          <span className="text-[12px] uppercase tracking-[0.12em] text-foreground/55">Subject</span>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            maxLength={120}
            placeholder={
              audience === "enterprise" ? "What's new on the platform" : "What's new in Lookup"
            }
            className="w-full rounded-md border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-3 py-2 text-[14px] text-foreground outline-none placeholder:text-foreground/35 focus:border-foreground/20"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-[12px] uppercase tracking-[0.12em] text-foreground/55">Headline</span>
          <input
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            maxLength={160}
            placeholder="Connectors and workflow improvements"
            className="w-full rounded-md border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-3 py-2 text-[14px] text-foreground outline-none placeholder:text-foreground/35 focus:border-foreground/20"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-[12px] uppercase tracking-[0.12em] text-foreground/55">
            Body (plain text)
          </span>
          <textarea
            value={bodyPlain}
            onChange={(e) => setBodyPlain(e.target.value)}
            maxLength={8000}
            rows={8}
            placeholder={"Blank lines start a new paragraph.\n\n- Bullet lists work too"}
            className="w-full resize-y rounded-md border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-3 py-2 text-[14px] leading-relaxed text-foreground outline-none placeholder:text-foreground/35 focus:border-foreground/20"
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-[12px] uppercase tracking-[0.12em] text-foreground/55">
              CTA path or https URL
            </span>
            <input
              value={ctaUrl}
              onChange={(e) => setCtaUrl(e.target.value)}
              placeholder={audience === "enterprise" ? "/home" : "/lookup"}
              className="w-full rounded-md border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-3 py-2 text-[14px] text-foreground outline-none placeholder:text-foreground/35 focus:border-foreground/20"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-[12px] uppercase tracking-[0.12em] text-foreground/55">CTA label</span>
            <input
              value={ctaLabel}
              onChange={(e) => setCtaLabel(e.target.value)}
              maxLength={40}
              className="w-full rounded-md border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-3 py-2 text-[14px] text-foreground outline-none focus:border-foreground/20"
            />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="text-[12px] uppercase tracking-[0.12em] text-foreground/55">
            Campaign id (optional)
          </span>
          <input
            value={campaignId}
            onChange={(e) => setCampaignId(e.target.value)}
            placeholder="2026-07-platform-update"
            className="w-full rounded-md border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-3 py-2 text-[14px] text-foreground outline-none placeholder:text-foreground/35 focus:border-foreground/20"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-[12px] uppercase tracking-[0.12em] text-foreground/55">
            Confirm live send — type {confirmRequired}
          </span>
          <input
            value={confirmPhrase}
            onChange={(e) => setConfirmPhrase(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-md border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-3 py-2 font-mono text-[13px] text-foreground outline-none placeholder:text-foreground/35 focus:border-foreground/20"
          />
        </label>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            disabled={Boolean(busy) || !canCompose}
            onClick={() => void run(true)}
            className="inline-flex items-center gap-2 rounded-md border border-foreground/15 bg-foreground/[0.05] dark:bg-black/30 px-3 py-2 text-[13px] text-foreground/90 hover:bg-foreground/[0.08] disabled:opacity-50"
          >
            {busy === "dry" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Dry run
          </button>
          <button
            type="button"
            disabled={Boolean(busy) || !canCompose || confirmPhrase.trim() !== confirmRequired}
            onClick={() => void run(false)}
            className="inline-flex items-center gap-2 rounded-md border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[13px] text-amber-100 hover:bg-amber-500/15 disabled:opacity-50"
          >
            {busy === "send" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Send to {audienceLabel} opted-in
          </button>
        </div>

        {lastResult ? (
          <p className="text-[13px] text-foreground/70">{lastResult}</p>
        ) : null}
      </div>
    </div>
  );
}
