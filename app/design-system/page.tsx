// /design-system — storybook surface for the four primitives.
// Every variant in isolation, no surface context, so the visual contract is
// inspectable without opening the platform pages that consume them.

"use client";

import {
  CompletenessGauge,
  ScoreChip,
  SourcePill,
  RelationshipLine,
} from "@/components/design-system";
import { REF } from "@/lib/reference-iocs";
import { BRAND_WORDMARK } from "@/lib/brand";

export default function DesignSystemPage() {
  return (
    <div className="min-h-screen bg-card text-[#D6D8D8]">
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-6">
          <div>
            <div className="text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              Design system
            </div>
            <div className="text-[14px] font-semibold tracking-[0.04em] text-[#D6D8D8]">
              {BRAND_WORDMARK} · primitives
            </div>
          </div>
          <a
            href="/"
            className="text-[15px] text-[#D6D8D8]/70 hover:text-[#D6D8D8] hover:underline underline-offset-2"
          >
            ← back to platform
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-20 px-6 py-16">
        <Intro />
        <CompletenessGaugeSection />
        <ScoreChipSection />
        <SourcePillSection />
        <RelationshipLineSection />
      </main>
    </div>
  );
}

function Intro() {
  return (
    <section className="max-w-3xl">
      <h1 className="text-[32px] leading-[1.1] font-medium tracking-[-0.02em] text-[#D6D8D8]">
        Four primitives. One vocabulary.
      </h1>
      <p className="mt-4 text-[14px] leading-relaxed text-[#D6D8D8]/70">
        Every screen in the platform composes from these. They live in{" "}
        <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-[14px]">
          components/design-system/
        </code>
        . Surface-specific compositions belong with their pages or in shared composition
        directories — never here.
      </p>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-6">
      <div>
        <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">{title}</div>
        <h2 className="mt-2 text-[24px] font-medium tracking-tight text-[#D6D8D8]">
          {subtitle}
        </h2>
      </div>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[160px_1fr] items-start gap-6 border-t border-white/[0.06] py-5 first:border-t-0">
      <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">{label}</div>
      <div className="flex flex-wrap items-center gap-6">{children}</div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function CompletenessGaugeSection() {
  return (
    <Section
      title="1 · Completeness gauge"
      subtitle="Arc fill. Amber under 0.5 is the low-confidence signal."
    >
      <div className="rounded-xl border border-white/10 bg-card px-6">
        <Row label="Sizes">
          <CompletenessGauge value={0.84} size="xs" />
          <CompletenessGauge value={0.84} size="sm" />
          <CompletenessGauge value={0.84} size="md" />
          <CompletenessGauge value={0.84} size="lg" />
        </Row>
        <Row label="Fill range">
          <CompletenessGauge value={0.1} size="lg" />
          <CompletenessGauge value={0.31} size="lg" />
          <CompletenessGauge value={0.55} size="lg" />
          <CompletenessGauge value={0.84} size="lg" />
          <CompletenessGauge value={1} size="lg" />
        </Row>
        <Row label="Low-confidence">
          <CompletenessGauge value={0.45} size="md" />
          <span className="text-[14px] text-[#D6D8D8]/70">
            ↑ under 0.5 fills amber, also tints the numeral
          </span>
        </Row>
      </div>
    </Section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function ScoreChipSection() {
  return (
    <Section
      title="2 · Score chip"
      subtitle="Score · uncertainty band · completeness as one unit."
    >
      <div className="rounded-xl border border-white/10 bg-card px-6">
        <Row label="Compact / severity">
          <ScoreChip score={920} uncertaintyLow={860} uncertaintyHigh={960} completeness={0.84} />
          <ScoreChip score={760} uncertaintyLow={680} uncertaintyHigh={840} completeness={0.62} />
          <ScoreChip score={540} uncertaintyLow={420} uncertaintyHigh={660} completeness={0.5} />
          <ScoreChip score={320} uncertaintyLow={240} uncertaintyHigh={400} completeness={0.41} />
          <ScoreChip score={160} uncertaintyLow={100} uncertaintyHigh={220} completeness={0.7} />
          <ScoreChip score={60} uncertaintyLow={20} uncertaintyHigh={140} completeness={0.2} />
        </Row>
        <Row label="Inline">
          <span className="text-[15px] text-[#D6D8D8]/70">
            See indicator{" "}
            <ScoreChip
              score={870}
              uncertaintyLow={810}
              uncertaintyHigh={930}
              completeness={0.84}
              variant="inline"
            />{" "}
            for context.
          </span>
        </Row>
        <Row label="Full (header)">
          <ScoreChip
            score={870}
            uncertaintyLow={810}
            uncertaintyHigh={930}
            completeness={0.84}
            variant="full"
          />
        </Row>
        <Row label="Full · low completeness">
          <ScoreChip
            score={540}
            uncertaintyLow={360}
            uncertaintyHigh={720}
            completeness={0.31}
            variant="full"
          />
        </Row>
      </div>
    </Section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function SourcePillSection() {
  return (
    <Section
      title="3 · Source pill"
      subtitle="Name · category · reliability. Internal sources take the primary tint."
    >
      <div className="rounded-xl border border-white/10 bg-card px-6">
        <Row label="Compact">
          <SourcePill
            name="Internal SIEM"
            category="internal"
            reliability={0.95}
            variant="compact"
          />
          <SourcePill name="Mandiant" category="feed" reliability={0.86} variant="compact" />
          <SourcePill
            name="AlienVault OTX"
            category="open_source"
            reliability={0.55}
            variant="compact"
          />
          <SourcePill
            name="Long Vendor Name Here Past Truncation"
            category="vendor"
            reliability={0.4}
            variant="compact"
          />
        </Row>
        <Row label="With reliability">
          <SourcePill name="Internal EDR" category="internal" reliability={0.95} />
          <SourcePill name="Recorded Future" category="feed" reliability={0.81} />
          <SourcePill name="Sector ISAC" category="partner" reliability={0.82} />
          <SourcePill name="Priya Iyer (analyst)" category="human" reliability={0.9} />
          <SourcePill name="VirusTotal" category="vendor" reliability={0.7} />
        </Row>
        <Row label="Expanded">
          <div className="w-full max-w-md space-y-2">
            <SourcePill
              name="Internal SIEM"
              category="internal"
              reliability={0.95}
              variant="expanded"
            />
            <SourcePill
              name="Mandiant"
              category="feed"
              reliability={0.86}
              variant="expanded"
            />
            <SourcePill
              name="AlienVault OTX"
              category="open_source"
              reliability={0.55}
              variant="expanded"
            />
            <SourcePill
              name="Stale Feed Pro"
              category="feed"
              reliability={0.31}
              variant="expanded"
            />
          </div>
        </Row>
      </div>
    </Section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function RelationshipLineSection() {
  return (
    <Section
      title="4 · Relationship line"
      subtitle="Typed, directional. Communicates kind and strength, not just existence."
    >
      <div className="rounded-xl border border-white/10 bg-card px-6">
        <Row label="Inline / kinds">
          <div className="space-y-3">
            <RelationshipLine
              source={{ label: "185.220.101.42", kind: "indicator", href: "#" }}
              target={{ label: "APT29", kind: "threat_group", href: "#" }}
              kind="attributed_to"
              confidence={0.92}
            />
            <RelationshipLine
              source={{ label: REF.nobeliumPhishDomain, kind: "indicator", href: "#" }}
              target={{ label: "Q4 NOBELIUM phish wave", kind: "campaign", href: "#" }}
              kind="part_of_campaign"
              confidence={0.84}
            />
            <RelationshipLine
              source={{ label: "edb6991d…5e81f3", kind: "indicator", href: "#" }}
              target={{ label: "TA505 cluster A", kind: "infrastructure", href: "#" }}
              kind="infrastructure_overlap"
              confidence={0.6}
            />
            <RelationshipLine
              source={{ label: "FIN7", kind: "threat_group", href: "#" }}
              target={{ label: "Financial services", kind: "ir", href: "#" }}
              kind="targets"
              confidence={0.55}
            />
          </div>
        </Row>
        <Row label="Stacked panel">
          <div className="w-full max-w-2xl space-y-2">
            <RelationshipLine
              variant="stacked"
              source={{ label: "185.220.101.42", kind: "indicator", href: "#" }}
              target={{ label: "APT29 (Cozy Bear)", kind: "threat_group", href: "#" }}
              kind="attributed_to"
              confidence={0.92}
            />
            <RelationshipLine
              variant="stacked"
              source={{ label: "185.220.101.42", kind: "indicator", href: "#" }}
              target={{ label: "case_001 finance dept", kind: "case", href: "#" }}
              kind="references"
              confidence={1}
            />
            <RelationshipLine
              variant="stacked"
              source={{ label: "185.220.101.42", kind: "indicator", href: "#" }}
              target={{ label: "PIR-1 APT targeting our sector", kind: "ir", href: "#" }}
              kind="references"
              confidence={0.8}
            />
            <RelationshipLine
              variant="stacked"
              source={{ label: "185.220.101.42", kind: "indicator", href: "#" }}
              target={{ label: "TA505 cluster A", kind: "infrastructure", href: "#" }}
              kind="infrastructure_overlap"
              confidence={0.45}
            />
          </div>
        </Row>
        <Row label="Confidence range">
          <div className="space-y-3">
            <RelationshipLine
              source={{ label: "A", kind: "indicator" }}
              target={{ label: "B", kind: "threat_group" }}
              kind="attributed_to"
              confidence={1}
            />
            <RelationshipLine
              source={{ label: "A", kind: "indicator" }}
              target={{ label: "B", kind: "threat_group" }}
              kind="attributed_to"
              confidence={0.65}
            />
            <RelationshipLine
              source={{ label: "A", kind: "indicator" }}
              target={{ label: "B", kind: "threat_group" }}
              kind="attributed_to"
              confidence={0.25}
            />
            <span className="text-[13px] text-[#D6D8D8]/70">
              ↑ line weight + opacity encode confidence
            </span>
          </div>
        </Row>
      </div>
    </Section>
  );
}
