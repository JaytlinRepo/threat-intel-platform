"use client";

// Add connector — catalog-first flow.
// Two columns: left = list of available integrations grouped by category;
// right = configuration drawer for the selected kind. The form is intentionally
// minimal because this is a prototype — production would dispatch to a
// vendor-specific OAuth or HEC handshake here.
//
// We don't actually persist the new integration to the store on submit (no
// real secret vault to write to in the prototype) — clicking "Connect" routes
// the user back to the hub with a toast-style notice surfaced inline.

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import type {
  IntegrationCategory,
  IntegrationKind,
} from "@/lib/types";
import { ArrowLeft, CheckCircle2, Plug } from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Catalog — the universe of supported connectors. Mirrors the IntegrationKind
// enum in lib/types.ts; entries flagged `configured: true` (computed at
// render-time from store state) are visually muted because they already exist.

interface CatalogEntry {
  kind: IntegrationKind;
  category: IntegrationCategory;
  displayName: string;
  vendor: string;
  blurb: string;
  envVars: string[];
}

const CATALOG: CatalogEntry[] = [
  // Detection & response
  {
    kind: "splunk_es",
    category: "detection_response",
    displayName: "Splunk Enterprise Security",
    vendor: "Splunk",
    blurb: "HEC for pushing indicators; Search API for pulling block telemetry.",
    envVars: ["SPLUNK_HEC_URL", "SPLUNK_HEC_TOKEN", "SPLUNK_SEARCH_API_URL"],
  },
  {
    kind: "defender_xdr",
    category: "detection_response",
    displayName: "Microsoft Defender XDR",
    vendor: "Microsoft",
    blurb: "Push custom indicators; pull SecurityAlert telemetry via Graph.",
    envVars: ["DEFENDER_TENANT_ID", "DEFENDER_CLIENT_ID", "DEFENDER_CLIENT_SECRET"],
  },
  {
    kind: "panorama",
    category: "detection_response",
    displayName: "Palo Alto Panorama",
    vendor: "Palo Alto Networks",
    blurb: "Push to an External Dynamic List; pull block events via syslog.",
    envVars: ["PANORAMA_API_URL", "PANORAMA_API_KEY", "PANORAMA_EDL_NAME"],
  },
  {
    kind: "proofpoint_tap",
    category: "detection_response",
    displayName: "Proofpoint TAP",
    vendor: "Proofpoint",
    blurb: "Email indicator push + threat insight pulls.",
    envVars: ["PROOFPOINT_API_BASE_URL", "PROOFPOINT_API_USER", "PROOFPOINT_API_KEY"],
  },
  {
    kind: "zscaler_zia",
    category: "detection_response",
    displayName: "Zscaler Internet Access",
    vendor: "Zscaler",
    blurb: "URL/IP block list push; encounter logs via NSS.",
    envVars: ["ZSCALER_API_URL", "ZSCALER_API_USER", "ZSCALER_API_KEY"],
  },
  {
    kind: "cisco_umbrella",
    category: "detection_response",
    displayName: "Cisco Umbrella",
    vendor: "Cisco",
    blurb: "Destination list push; Investigate API enrichment pulls.",
    envVars: ["UMBRELLA_MGMT_KEY", "UMBRELLA_MGMT_SECRET", "UMBRELLA_INVESTIGATE_TOKEN"],
  },
  {
    kind: "crowdstrike_falcon",
    category: "detection_response",
    displayName: "CrowdStrike Falcon",
    vendor: "CrowdStrike",
    blurb: "IOC indicator push to Falcon Intelligence; detection pulls.",
    envVars: ["CROWDSTRIKE_FALCON_CLIENT_ID", "CROWDSTRIKE_FALCON_CLIENT_SECRET"],
  },
  {
    kind: "sentinelone",
    category: "detection_response",
    displayName: "SentinelOne",
    vendor: "SentinelOne",
    blurb: "Blocklist push; threat event pull.",
    envVars: ["SENTINELONE_API_URL", "SENTINELONE_API_TOKEN"],
  },
  {
    kind: "qradar",
    category: "detection_response",
    displayName: "IBM QRadar",
    vendor: "IBM",
    blurb: "Reference set push; offense telemetry pull.",
    envVars: ["QRADAR_API_URL", "QRADAR_API_TOKEN"],
  },
  {
    kind: "elastic_security",
    category: "detection_response",
    displayName: "Elastic Security",
    vendor: "Elastic",
    blurb: "Indicator index push; alert pull.",
    envVars: ["ELASTIC_SECURITY_URL", "ELASTIC_SECURITY_API_KEY"],
  },

  // Threat intel feeds
  {
    kind: "mandiant",
    category: "threat_intel",
    displayName: "Mandiant Advantage",
    vendor: "Mandiant (Google)",
    blurb: "Commercial finished intel + indicator/actor feeds.",
    envVars: ["MANDIANT_API_KEY", "MANDIANT_API_SECRET"],
  },
  {
    kind: "recorded_future",
    category: "threat_intel",
    displayName: "Recorded Future",
    vendor: "Recorded Future",
    blurb: "Risk-list claim ingestion + actor / vuln context.",
    envVars: ["RECORDED_FUTURE_API_TOKEN"],
  },
  {
    kind: "alienvault_otx",
    category: "threat_intel",
    displayName: "AlienVault OTX",
    vendor: "AT&T Cybersecurity",
    blurb: "Community pulses, OSINT claim ingestion.",
    envVars: ["ALIENVAULT_OTX_API_KEY"],
  },
  {
    kind: "virustotal",
    category: "threat_intel",
    displayName: "VirusTotal",
    vendor: "Google",
    blurb: "File/URL/IP reputation; public tier has hard daily quota.",
    envVars: ["VIRUSTOTAL_API_KEY"],
  },
  {
    kind: "greynoise",
    category: "threat_intel",
    displayName: "GreyNoise",
    vendor: "GreyNoise Intelligence",
    blurb: "Direct-observation classification — heavy mass-scanner suppression (§4.6).",
    envVars: ["GREYNOISE_API_KEY"],
  },
  {
    kind: "hatching_triage",
    category: "threat_intel",
    displayName: "Hatching Triage",
    vendor: "Hatching",
    blurb: "Automated sandbox detonation — claim_type=sandbox_detonation.",
    envVars: ["HATCHING_TRIAGE_API_KEY"],
  },
  {
    kind: "sector_isac",
    category: "threat_intel",
    displayName: "Sector ISAC",
    vendor: "FS-ISAC / similar",
    blurb: "TLP:AMBER+STRICT partner share for your sector.",
    envVars: ["SECTOR_ISAC_TOKEN", "SECTOR_ISAC_BASE_URL"],
  },
  {
    kind: "abuse_ch",
    category: "threat_intel",
    displayName: "Abuse.ch",
    vendor: "Abuse.ch",
    blurb: "URLhaus / ThreatFox / MalwareBazaar feeds.",
    envVars: ["ABUSE_CH_API_KEY"],
  },
  {
    kind: "misp",
    category: "threat_intel",
    displayName: "MISP",
    vendor: "MISP Project",
    blurb: "Open-source threat sharing platform; STIX/MISP attribute pull.",
    envVars: ["MISP_BASE_URL", "MISP_API_KEY"],
  },
];

export default function AddConnectorPage() {
  const router = useRouter();
  const existing = useStore((s) => s.integrations);
  const existingKinds = useMemo(() => new Set(existing.map((i) => i.kind)), [existing]);

  const [selected, setSelected] = useState<CatalogEntry | null>(null);
  const [submitted, setSubmitted] = useState(false);

  return (
    <div className="space-y-6">
      <Link
        href="/profile/integrations"
        className="inline-flex items-center gap-1.5 text-[14px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
      >
        <ArrowLeft className="h-3 w-3" />
        Connectors
      </Link>

      <header>
        <h2 className="text-[18px] font-medium tracking-tight text-[#D6D8D8]">
          Add connector
        </h2>
        <p className="mt-1 max-w-2xl text-[15px] text-[#D6D8D8]/70">
          Pick from the catalog of supported integrations. Credentials are stored in the
          tenant's secret store and never exposed to other tenants.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
        {/* Catalog */}
        <div className="space-y-6">
          <CatalogSection
            title="Detection & response"
            entries={CATALOG.filter((c) => c.category === "detection_response")}
            existingKinds={existingKinds}
            selected={selected}
            onSelect={setSelected}
          />
          <CatalogSection
            title="Threat intel feeds"
            entries={CATALOG.filter((c) => c.category === "threat_intel")}
            existingKinds={existingKinds}
            selected={selected}
            onSelect={setSelected}
          />
        </div>

        {/* Configuration drawer */}
        <aside className="lg:sticky lg:top-6 self-start rounded-xl border border-white/10 bg-card p-5">
          {!selected ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <Plug className="h-5 w-5 text-[#D6D8D8]/65" />
              <p className="mt-3 text-[14px] text-[#D6D8D8]/70">
                Pick a connector to configure it.
              </p>
            </div>
          ) : submitted ? (
            <div className="flex flex-col items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-300" />
              <div>
                <p className="text-[15px] font-medium text-[#D6D8D8]">
                  Credentials submitted for {selected.displayName}
                </p>
                <p className="mt-1 text-[14px] text-[#D6D8D8]/70">
                  In production the secret vault would verify and the integration would
                  appear in the hub. For this prototype, we'll route you back.
                </p>
              </div>
              <button
                onClick={() => router.push("/profile/integrations")}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.03] px-3 py-1.5 text-[14px] text-[#D6D8D8] hover:bg-white/[0.06]"
              >
                Back to connectors
              </button>
            </div>
          ) : (
            <ConfigDrawer
              entry={selected}
              alreadyConfigured={existingKinds.has(selected.kind)}
              onSubmit={() => setSubmitted(true)}
            />
          )}
        </aside>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function CatalogSection({
  title,
  entries,
  existingKinds,
  selected,
  onSelect,
}: {
  title: string;
  entries: CatalogEntry[];
  existingKinds: Set<IntegrationKind>;
  selected: CatalogEntry | null;
  onSelect: (e: CatalogEntry) => void;
}) {
  return (
    <section>
      <h3 className="text-[15px] font-medium text-[#D6D8D8]">{title}</h3>
      <ul className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
        {entries.map((e) => {
          const isExisting = existingKinds.has(e.kind);
          const isSelected = selected?.kind === e.kind;
          return (
            <li key={e.kind}>
              <button
                onClick={() => onSelect(e)}
                className={
                  "w-full text-left rounded-lg border p-3 transition-colors " +
                  (isSelected
                    ? "border-[#D6D8D8]/40 bg-white/[0.04]"
                    : isExisting
                    ? "border-white/5 bg-card/40 text-[#D6D8D8]/70 hover:border-white/15"
                    : "border-white/10 bg-card hover:border-white/20 hover:bg-white/[0.03]")
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[15px] font-medium text-[#D6D8D8]">
                    {e.displayName}
                  </span>
                  {isExisting && (
                    <span className="rounded-full border border-emerald-400/20 bg-emerald-400/5 px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-emerald-300/80">
                      Configured
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">{e.vendor}</p>
                <p className="mt-1.5 text-[13px] leading-snug text-[#D6D8D8]/70">{e.blurb}</p>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ConfigDrawer({
  entry,
  alreadyConfigured,
  onSubmit,
}: {
  entry: CatalogEntry;
  alreadyConfigured: boolean;
  onSubmit: () => void;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="space-y-4"
    >
      <div>
        <h3 className="text-[14px] font-medium text-[#D6D8D8]">{entry.displayName}</h3>
        <p className="mt-0.5 text-[13px] text-[#D6D8D8]/70">{entry.vendor}</p>
        {alreadyConfigured && (
          <p className="mt-2 rounded-md border border-amber-400/20 bg-amber-400/5 px-2 py-1.5 text-[13px] text-amber-300">
            A {entry.displayName} connector is already configured. Submitting again will
            create a second instance.
          </p>
        )}
      </div>

      <div className="space-y-3">
        {entry.envVars.map((v) => (
          <div key={v}>
            <label className="text-[12px] font-mono uppercase tracking-widest text-[#D6D8D8]/70">
              {v}
            </label>
            <input
              type={v.toLowerCase().includes("secret") || v.toLowerCase().includes("key") || v.toLowerCase().includes("token") || v.toLowerCase().includes("password") ? "password" : "text"}
              placeholder="•••••••••••••••"
              className="mt-1 block w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-1.5 text-[14px] font-mono text-[#D6D8D8] placeholder:text-[#D6D8D8]/55 focus:border-white/30 focus:outline-none"
            />
          </div>
        ))}
      </div>

      <div className="rounded-md border border-white/5 bg-black/20 p-3 text-[13px] text-[#D6D8D8]/70">
        Secrets are written to the tenant's secret store. The platform reads them per call;
        analyst accounts never see them in cleartext.
      </div>

      <div className="flex items-center justify-end gap-2 pt-2">
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#D6D8D8]/30 bg-white/[0.03] px-4 py-1.5 text-[14px] font-medium text-[#D6D8D8] hover:border-[#D6D8D8]/60"
        >
          <Plug className="h-3 w-3" />
          Connect
        </button>
      </div>
    </form>
  );
}
