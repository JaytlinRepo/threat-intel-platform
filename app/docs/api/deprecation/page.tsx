import Link from "next/link";
import type { Metadata } from "next";
import { OEM_API_VERSION, OEM_DEPRECATION_POLICY_URL } from "@/lib/oem/plans";
import { publicPageShareMetadata, shareMetadataBase } from "@/lib/share/metadata";

const DEPRECATION_DESCRIPTION =
  "How Intellescope versions and sunsets /api/v1 endpoints.";

export const metadata: Metadata = {
  metadataBase: shareMetadataBase(),
  title: "API deprecation policy",
  description: DEPRECATION_DESCRIPTION,
  ...publicPageShareMetadata("/docs/api/deprecation", {
    title: "API deprecation policy",
    description: DEPRECATION_DESCRIPTION,
  }),
};

export default function ApiDeprecationPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16 text-foreground">
      <p className="text-[13px] uppercase tracking-[0.18em] text-foreground/60">Developers</p>
      <h1 className="mt-3 text-3xl font-medium tracking-tight">API deprecation policy</h1>
      <p className="mt-4 text-[15px] leading-relaxed text-foreground/70">
        Integrators — especially OEM embeds — need a contract that does not break on a Tuesday.
        This page is the written policy for <code className="text-foreground">/api/v1</code>.
      </p>

      <section className="mt-10 space-y-4 text-[15px] leading-relaxed text-foreground/80">
        <h2 className="text-lg font-medium text-foreground">Versioning</h2>
        <p>
          The current API calendar version is <strong>{OEM_API_VERSION}</strong>, also advertised
          on <Link href="/api/v1/openapi" className="underline">/api/v1/openapi</Link> and the{" "}
          <code className="text-foreground">X-Intellescope-Api-Version</code> response header on
          the OpenAPI document.
        </p>
        <h2 className="text-lg font-medium text-foreground">Breaking changes</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>Breaking changes require a new major path prefix (e.g. <code>/api/v2</code>) or an explicit sunset.</li>
          <li>
            Deprecated fields and routes remain available for <strong>at least 180 days</strong> after
            announcement, with <code>Deprecation</code> and <code>Sunset</code> HTTP headers where applicable.
          </li>
          <li>Additive fields and new endpoints are not breaking and may ship without notice.</li>
        </ul>
        <h2 className="text-lg font-medium text-foreground">Announcement</h2>
        <p>
          Deprecations are announced in product updates, the OpenAPI description, and this page
          ({OEM_DEPRECATION_POLICY_URL}).
        </p>
        <h2 className="text-lg font-medium text-foreground">Soft usage</h2>
        <p>
          Unique-observable overage never hard-blocks serving. Alerts fire at 80% and 100% of the
          soft pool; the difference is invoiced.
        </p>
      </section>

      <p className="mt-12 text-[14px] text-foreground/55">
        <Link href="/docs/api" className="underline">
          ← API catalog
        </Link>
      </p>
    </main>
  );
}
