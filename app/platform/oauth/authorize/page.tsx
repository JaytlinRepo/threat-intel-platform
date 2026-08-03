import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { BRAND_NAME } from "@/lib/brand-constants";
import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { getIdeTenantContext } from "@/lib/ide/usage";
import {
  extractPlatformAuthorizeParams,
  validatePlatformAuthorizeRequest,
  buildClientRedirect,
} from "@/lib/platform/oauth/authorize-request";
import {
  approvePlatformAuthorizationAction,
  denyPlatformAuthorizationAction,
} from "./actions";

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

export default async function PlatformOAuthAuthorizePage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  // Enterprise-only: the Platform MCP is not available to analyst_ide accounts.
  const session = await getSessionAuth();
  const ctx = session ? await getIdeTenantContext(session.userId) : null;
  if (!session || !ctx || ctx.productKind !== "enterprise") {
    return (
      <ConsentShell>
        <h1 className="text-lg font-semibold">Enterprise account required</h1>
        <p className="mt-2 text-[13px] text-foreground/60">
          Connecting an app to the {BRAND_NAME} Platform MCP requires an
          enterprise platform account. Sign in with your platform workspace and
          try again.
        </p>
      </ConsentShell>
    );
  }

  const params = extractPlatformAuthorizeParams(searchParams);
  const validation = await validatePlatformAuthorizeRequest(params);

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
        Connect {appLabel} to your {BRAND_NAME} Platform MCP?
      </h1>
      <p className="mt-2 text-[13px] leading-relaxed text-foreground/60">
        <span className="font-medium text-foreground/80">{appLabel}</span> is
        asking to run {BRAND_NAME} Platform MCP tools as{" "}
        <span className="font-medium text-foreground/80">you</span>, scoped to
        your tenant’s inventory. It will use your account’s permissions and
        limits — nothing more. Every action it takes is audited as agent-initiated.
      </p>
      <p className="mt-3 rounded-md bg-foreground/[0.04] px-3 py-2 text-[12px] text-foreground/55">
        Redirecting to{" "}
        <span className="font-mono">{friendlyHost(ok.params.redirectUri)}</span>{" "}
        after you approve.
      </p>

      <div className="mt-5 flex gap-2">
        <form action={approvePlatformAuthorizationAction} className="flex-1">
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
        <form action={denyPlatformAuthorizationAction} className="flex-1">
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
    </ConsentShell>
  );
}
