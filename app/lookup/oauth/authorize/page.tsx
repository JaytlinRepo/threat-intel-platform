import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { BRAND_NAME } from "@/lib/brand-constants";
import { requireIdeSession } from "@/lib/ide/require-session";
import { planAllowsLookupApiAccess } from "@/lib/ide/plans";
import {
  LOOKUP_ACCOUNT_API_PATH,
  LOOKUP_ACCOUNT_USAGE_PATH,
  LOOKUP_VERIFY_ACCOUNT_PATH,
} from "@/lib/lookup-product";
import {
  extractAuthorizeParams,
  validateAuthorizeRequest,
  buildClientRedirect,
} from "@/lib/lookup/oauth/authorize-request";
import { approveAuthorizationAction, denyAuthorizationAction } from "./actions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function ConsentShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-transparent px-4 py-10 text-foreground">
      <div className="w-full max-w-md rounded-2xl border border-foreground/10 bg-foreground/[0.02] p-6 shadow-sm">
        {children}
      </div>
    </div>
  );
}

function friendlyHost(uri: string): string {
  try {
    return new URL(uri).host;
  } catch {
    return uri;
  }
}

export default async function OAuthAuthorizePage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  // Middleware guarantees a session here; still guard for non-Lookup accounts.
  let session: Awaited<ReturnType<typeof requireIdeSession>>;
  try {
    session = await requireIdeSession();
  } catch {
    return (
      <ConsentShell>
        <h1 className="text-lg font-semibold">Lookup account required</h1>
        <p className="mt-2 text-[13px] text-foreground/60">
          Connecting an app to {BRAND_NAME} requires a Lookup account. Sign in
          with your Lookup account and try again.
        </p>
      </ConsentShell>
    );
  }

  const params = extractAuthorizeParams(searchParams);
  const validation = await validateAuthorizeRequest(params);

  if (validation.kind === "fatal") {
    return (
      <ConsentShell>
        <h1 className="text-lg font-semibold">Can’t connect this app</h1>
        <p className="mt-2 text-[13px] text-foreground/60">
          {validation.message}. This request didn’t come from a registered
          application, so we’re not redirecting anywhere. Close this window and
          retry the connection from your app.
        </p>
      </ConsentShell>
    );
  }

  if (validation.kind === "redirect_error") {
    redirect(
      buildClientRedirect(validation.redirectUri, {
        error: validation.error,
        state: validation.state,
      })
    );
  }

  const { ctx } = session;

  if (!ctx.accountVerified) {
    return (
      <ConsentShell>
        <h1 className="text-lg font-semibold">Verify your account first</h1>
        <p className="mt-2 text-[13px] text-foreground/60">
          Verify your email or phone before connecting an app to your {BRAND_NAME}{" "}
          account.
        </p>
        <a
          href={LOOKUP_VERIFY_ACCOUNT_PATH}
          className="mt-4 inline-flex rounded-md bg-foreground px-3.5 py-2 text-[13px] font-medium text-background"
        >
          Verify account
        </a>
      </ConsentShell>
    );
  }

  if (!planAllowsLookupApiAccess(ctx.plan)) {
    return (
      <ConsentShell>
        <h1 className="text-lg font-semibold">Upgrade to connect apps</h1>
        <p className="mt-2 text-[13px] text-foreground/60">
          Connecting {BRAND_NAME} to an app over MCP is available on the Pro and
          Max plans. Upgrade, then retry the connection.
        </p>
        <a
          href={LOOKUP_ACCOUNT_USAGE_PATH}
          className="mt-4 inline-flex rounded-md bg-foreground px-3.5 py-2 text-[13px] font-medium text-background"
        >
          View plans
        </a>
      </ConsentShell>
    );
  }

  const ok = validation;
  const appLabel = ok.clientName?.trim() || friendlyHost(ok.params.redirectUri);

  return (
    <ConsentShell>
      <div className="flex items-center gap-2 text-foreground/70">
        <ShieldCheck className="h-4 w-4" />
        <span className="text-[11px] uppercase tracking-[0.14em]">
          Authorize access
        </span>
      </div>
      <h1 className="mt-3 text-lg font-semibold">
        Connect {appLabel} to your {BRAND_NAME} account?
      </h1>
      <p className="mt-2 text-[13px] leading-relaxed text-foreground/60">
        <span className="font-medium text-foreground/80">{appLabel}</span> is
        asking to run {BRAND_NAME} lookups as{" "}
        <span className="font-medium text-foreground/80">you</span>. It will use
        your plan’s limits and daily usage — nothing more. You can revoke this
        anytime under Account → Connections → API &amp; MCP.
      </p>
      <p className="mt-3 rounded-md bg-foreground/[0.04] px-3 py-2 text-[12px] text-foreground/55">
        Redirecting to <span className="font-mono">{friendlyHost(ok.params.redirectUri)}</span>{" "}
        after you approve.
      </p>

      <div className="mt-5 flex gap-2">
        <form action={approveAuthorizationAction} className="flex-1">
          <input type="hidden" name="client_id" value={ok.params.clientId} />
          <input type="hidden" name="redirect_uri" value={ok.params.redirectUri} />
          <input type="hidden" name="code_challenge" value={ok.params.codeChallenge} />
          <input
            type="hidden"
            name="code_challenge_method"
            value={ok.params.codeChallengeMethod}
          />
          {ok.params.state ? (
            <input type="hidden" name="state" value={ok.params.state} />
          ) : null}
          <button
            type="submit"
            className="w-full rounded-md bg-foreground px-3.5 py-2 text-[13px] font-medium text-background transition-opacity hover:opacity-90"
          >
            Approve
          </button>
        </form>
        <form action={denyAuthorizationAction} className="flex-1">
          <input type="hidden" name="client_id" value={ok.params.clientId} />
          <input type="hidden" name="redirect_uri" value={ok.params.redirectUri} />
          {ok.params.state ? (
            <input type="hidden" name="state" value={ok.params.state} />
          ) : null}
          <button
            type="submit"
            className="w-full rounded-md border border-foreground/15 px-3.5 py-2 text-[13px] font-medium text-foreground/80 transition-colors hover:bg-foreground/[0.04]"
          >
            Deny
          </button>
        </form>
      </div>
      <p className="mt-4 text-center text-[11px] text-foreground/40">
        Manage connected apps in{" "}
        <a href={LOOKUP_ACCOUNT_API_PATH} className="underline underline-offset-2">
          API &amp; MCP settings
        </a>
        .
      </p>
    </ConsentShell>
  );
}
