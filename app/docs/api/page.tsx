import type { Metadata } from "next";
import Link from "next/link";
import {
  DocsCodeBlock,
  DocsMethodBadge,
} from "@/components/docs/docs-chrome";
import {
  DEVELOPER_API_ERROR_EXAMPLES,
  DEVELOPER_API_EXAMPLES,
} from "@/lib/api/developer-api-examples";
import {
  DEVELOPER_API_ENDPOINTS,
  type DeveloperApiEndpoint,
} from "@/lib/api/developer-catalog";
import { BRAND_NAME } from "@/lib/brand";
import { publicPageShareMetadata, shareMetadataBase } from "@/lib/share/metadata";
import { BRAND_CARD_WASH_BG_CLASS } from "@/components/design-system/brand-surface";
import {
  OEM_FEATURES,
  OEM_PLAN_LABEL,
  type OemPlan,
} from "@/lib/oem/plans";

const OEM_PLAN_ORDER: OemPlan[] = ["developer", "build", "volume", "oem"];

const API_DESCRIPTION = `REST API v1 reference for ${BRAND_NAME} — authentication, endpoints, and Python requests mock examples.`;

export const metadata: Metadata = {
  metadataBase: shareMetadataBase(),
  title: `API v1 · Developer docs · ${BRAND_NAME}`,
  description: API_DESCRIPTION,
  ...publicPageShareMetadata("/docs/api", {
    title: `API v1 · Developer docs`,
    description: API_DESCRIPTION,
  }),
};

const TOC = [
  { id: "overview", label: "Overview" },
  { id: "auth", label: "Authentication" },
  { id: "conventions", label: "Conventions" },
  { id: "licensing", label: "Licensing & attribution" },
  { id: "errors", label: "Errors" },
  { id: "endpoints", label: "Endpoint catalog" },
  { id: "examples", label: "Mock requests & responses" },
] as const;

function permissionLabel(endpoint: DeveloperApiEndpoint): string {
  return Array.isArray(endpoint.permission)
    ? endpoint.permission.join(" · ")
    : endpoint.permission;
}

function exampleAnchor(method: string, path: string): string {
  return `ex-${method.toLowerCase()}-${path.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
}

export default function DeveloperApiDocsPage() {
  return (
      <main className="mx-auto grid w-full max-w-6xl gap-10 px-6 py-12 lg:grid-cols-[240px_1fr] lg:py-16">
        <aside className="lg:sticky lg:top-32 lg:self-start">
          <div className={`rounded-2xl border border-foreground/[0.08] ${BRAND_CARD_WASH_BG_CLASS} p-4 shadow-[0_10px_28px_-22px_hsl(var(--brand-magenta)/0.18)]`}>
          <p className="text-[12px] uppercase tracking-[0.18em] text-foreground/65">
            Developer
          </p>
          <h1 className="mt-2 text-[22px] font-medium tracking-tight text-foreground">
            API v1
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-foreground/65">
            Tenant-scoped REST for indicators, evidence, cases, and reference data.
          </p>
          <nav className="mt-6 space-y-1" aria-label="On this page">
            {TOC.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="block rounded-md px-2 py-1.5 text-[14px] text-foreground/70 transition-colors hover:bg-foreground/[0.04] hover:text-foreground"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <p className="mt-8 space-y-1 text-[13px] text-foreground/60">
            <span className="block">
              Looking for Lookup?{" "}
              <Link href="/docs" className="text-foreground/80 underline hover:text-foreground">
                User guide
              </Link>
            </span>
            <span className="block">
              <Link href="/docs/mcp" className="text-foreground/80 underline hover:text-foreground">
                Remote MCP
              </Link>
            </span>
          </p>
          </div>
        </aside>

        <article className="min-w-0 space-y-16">
          <header id="overview" className="scroll-mt-28 space-y-4 border-b border-foreground/10 pb-10">
            <p className="text-[13px] uppercase tracking-[0.18em] text-foreground/70">
              Reference
            </p>
            <h2 className="text-3xl font-medium tracking-[-0.02em] text-foreground md:text-4xl">
              How to call API v1
            </h2>
            <p className="max-w-2xl text-[15px] leading-relaxed text-foreground/75">
              Base path is <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[13px]">/api/v1</code>.
              Replace <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[13px]">YOUR_TENANT_HOST</code>{" "}
              with your tenant hostname. Every mutation is audit-logged. Submissions still require
              analytical context — bare indicators are rejected.
            </p>
          </header>

          <section id="auth" className="scroll-mt-28 space-y-4">
            <h3 className="text-[20px] font-medium text-foreground">Authentication</h3>
            <ol className="list-decimal space-y-2 pl-5 text-[14px] leading-relaxed text-foreground/75">
              <li>
                Sign in to your tenant and open{" "}
                <strong className="font-medium text-foreground/90">My account → Personal API tokens</strong>.
              </li>
              <li>Create a token. Copy the secret once — it is shown only at creation.</li>
              <li>
                Send it on every request:{" "}
                <code className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[12px]">
                  Authorization: Bearer pk_live_…
                </code>
              </li>
            </ol>
            <p className="text-[14px] leading-relaxed text-foreground/70">
              Tokens inherit the caller’s role permissions (User, Admin, or Developer). Service
              principal secrets use the same header shape when configured by an admin.
            </p>
            <DocsCodeBlock label="Python">
              {`import requests

TOKEN = "pk_live_••••••••••••"
headers = {
    "Authorization": f"Bearer {TOKEN}",
    "Content-Type": "application/json",
}`}
            </DocsCodeBlock>
          </section>

          <section id="conventions" className="scroll-mt-28 space-y-4">
            <h3 className="text-[20px] font-medium text-foreground">Conventions</h3>
            <ul className="space-y-3 text-[14px] leading-relaxed text-foreground/75">
              <li>
                <strong className="font-medium text-foreground/90">Pagination</strong> — list routes
                accept <code className="font-mono text-[12px]">limit</code> (1–100, default 50) and an
                optional page token in the{" "}
                <code className="font-mono text-[12px]">cursor</code> query parameter. Responses wrap
                rows in <code className="font-mono text-[12px]">{"{ data, pagination }"}</code>. Pass{" "}
                <code className="font-mono text-[12px]">pagination.nextCursor</code> as the next page
                token.
              </li>
              <li>
                <strong className="font-medium text-foreground/90">Soft delete</strong> — deleting an
                indicator deprecates it; deleting a case moves it to{" "}
                <code className="font-mono text-[12px]">cold</code>. Evidence and audit are append-only
                (no PATCH/DELETE).
              </li>
              <li>
                <strong className="font-medium text-foreground/90">No bare indicators</strong> —{" "}
                <code className="font-mono text-[12px]">POST /api/v1/indicators</code> requires{" "}
                <code className="font-mono text-[12px]">type</code>,{" "}
                <code className="font-mono text-[12px]">value</code>,{" "}
                <code className="font-mono text-[12px]">activityClass</code>,{" "}
                <code className="font-mono text-[12px]">sensitivity</code>, and non-empty{" "}
                <code className="font-mono text-[12px]">context</code>.
              </li>
            </ul>
          </section>

          <section id="licensing" className="scroll-mt-28 space-y-4">
            <h3 className="text-[20px] font-medium text-foreground">
              Licensing &amp; attribution
            </h3>
            <p className="max-w-2xl text-[14px] leading-relaxed text-foreground/75">
              Verdicts returned by the API are licensed for use inside your own product or
              workflow (an OEM embed — you surface our verdicts in your app). Two obligations
              apply and vary by plan — the verdict payload carries{" "}
              <code className="font-mono text-[12px]">attributionRequired</code> and{" "}
              <code className="font-mono text-[12px]">attributionText</code> so you can enforce
              them programmatically.
            </p>
            <ul className="space-y-3 text-[14px] leading-relaxed text-foreground/75">
              <li>
                <strong className="font-medium text-foreground/90">Attribution required</strong>{" "}
                — wherever you surface a verdict to an end user, display the accompanying{" "}
                <code className="font-mono text-[12px]">attributionText</code> (default{" "}
                <em>&ldquo;Verdict by {BRAND_NAME}&rdquo;</em>) visibly next to it. The{" "}
                <code className="font-mono text-[12px]">permalink</code> field should remain
                reachable. Applies to Developer and Build embeds; waived on Volume and OEM.
              </li>
              <li>
                <strong className="font-medium text-foreground/90">No redistribution rights</strong>{" "}
                — you may embed verdicts in your product, but reselling, syndicating, or
                white-labeling them as a standalone data feed to third parties is not permitted
                below the OEM tier. The OEM tier — for resellers such as MSSPs (managed security
                service providers) that surface verdicts under their own brand — grants
                redistribution and white-label rights under a negotiated agreement.
              </li>
            </ul>
            <div className="overflow-x-auto rounded-xl border border-foreground/10 bg-foreground/[0.02]">
              <table className="w-full min-w-[420px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-foreground/10 text-foreground/60">
                    <th className="px-4 py-3 font-medium">Plan</th>
                    <th className="px-4 py-3 font-medium">Attribution required</th>
                    <th className="px-4 py-3 font-medium">Redistribution rights</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-foreground/[0.06]">
                  {OEM_PLAN_ORDER.map((plan) => (
                    <tr key={plan} className="text-foreground/80">
                      <td className="px-4 py-3 font-medium text-foreground">
                        {OEM_PLAN_LABEL[plan]}
                      </td>
                      <td className="px-4 py-3">
                        {OEM_FEATURES[plan].attributionRequired ? "Required" : "Waived"}
                      </td>
                      <td className="px-4 py-3">
                        {OEM_FEATURES[plan].redistributionRights ? "Granted" : "Not permitted"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[13px] leading-relaxed text-foreground/60">
              These terms summarize the licensing tiers; the binding terms are in your service
              agreement.
            </p>
          </section>

          <section id="errors" className="scroll-mt-28 space-y-4">
            <h3 className="text-[20px] font-medium text-foreground">Errors</h3>
            <p className="text-[14px] leading-relaxed text-foreground/75">
              Failures return JSON with an <code className="font-mono text-[12px]">error</code> object.
              Validation failures may include a <code className="font-mono text-[12px]">details</code>{" "}
              array.
            </p>
            <div className="space-y-3">
              {DEVELOPER_API_ERROR_EXAMPLES.map((example) => (
                <DocsCodeBlock key={example.status} label={`HTTP ${example.status}`}>
                  {JSON.stringify(example.body, null, 2)}
                </DocsCodeBlock>
              ))}
            </div>
          </section>

          <section id="endpoints" className="scroll-mt-28 space-y-4">
            <h3 className="text-[20px] font-medium text-foreground">Endpoint catalog</h3>
            <ul className="divide-y divide-foreground/[0.06] rounded-xl border border-foreground/10 bg-foreground/[0.02]">
              {DEVELOPER_API_ENDPOINTS.map((endpoint) => {
                const href = `#${exampleAnchor(endpoint.method, endpoint.path)}`;
                return (
                  <li
                    key={`${endpoint.method}:${endpoint.path}`}
                    className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <DocsMethodBadge method={endpoint.method} />
                        <code className="font-mono text-[13px] text-foreground">{endpoint.path}</code>
                      </div>
                      <p className="text-[14px] text-foreground/75">{endpoint.summary}</p>
                      {endpoint.notes ? (
                        <p className="text-[13px] text-foreground/60">{endpoint.notes}</p>
                      ) : null}
                      <a
                        href={href}
                        className="inline-block text-[13px] text-foreground/65 underline hover:text-foreground"
                      >
                        Mock request & response
                      </a>
                    </div>
                    <div className="shrink-0 text-[12px] uppercase tracking-[0.14em] text-foreground/55">
                      {permissionLabel(endpoint)}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section id="examples" className="scroll-mt-28 space-y-10">
            <div className="space-y-3">
              <h3 className="text-[20px] font-medium text-foreground">Mock requests & responses</h3>
              <p className="max-w-2xl text-[14px] leading-relaxed text-foreground/75">
                Examples use the Python{" "}
                <code className="font-mono text-[12px]">requests</code> library. IDs and timestamps
                are illustrative — use values from your tenant. Secrets are never returned by the API.
              </p>
            </div>

            {DEVELOPER_API_EXAMPLES.map((example) => (
              <div
                key={`${example.method}:${example.path}`}
                id={exampleAnchor(example.method, example.path)}
                className="scroll-mt-28 space-y-4 border-t border-foreground/10 pt-10"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <DocsMethodBadge method={example.method} />
                  <code className="font-mono text-[14px] text-foreground">{example.path}</code>
                </div>
                <h4 className="text-[17px] font-medium text-foreground">{example.title}</h4>
                <p className="text-[14px] leading-relaxed text-foreground/75">{example.description}</p>
                <DocsCodeBlock label="Python request">{example.python}</DocsCodeBlock>
                <DocsCodeBlock label={`Response ${example.responseStatus}`}>
                  {JSON.stringify(example.responseBody, null, 2)}
                </DocsCodeBlock>
              </div>
            ))}
          </section>
        </article>
      </main>
);
}
