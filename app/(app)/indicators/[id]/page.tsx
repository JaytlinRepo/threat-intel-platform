"use client";
import { useState } from "react";
import { useStore, useSourcesMap, useEvidenceFor } from "@/lib/store";
import { useParams } from "next/navigation";
import { computeVerdict } from "@/lib/scoring";
import { VerdictBar, MassScannerBadge } from "@/components/verdict/verdict-bar";
import { VerdictDecomposition } from "@/components/verdict/verdict-decomposition";
import { EvidenceList } from "@/components/verdict/evidence-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn, relativeTime, pct } from "@/lib/utils";
import { can } from "@/lib/rbac";
import { ArrowLeft, CheckCircle2, ShieldOff, Workflow, History, ShieldAlert } from "lucide-react";
import Link from "next/link";

type SideTab = "context" | "audit" | "orchestration";

export default function IndicatorDetailPage() {
  const params = useParams<{ id: string }>();
  const indicator = useStore((s) => s.indicators.find((i) => i.id === params.id));
  const evidence = useEvidenceFor(params.id);
  const sources = useSourcesMap();
  const dispositions = useStore((s) => s.dispositions.filter((d) => d.indicatorId === params.id));
  const cases = useStore((s) => s.cases.filter((c) => c.indicatorIds.includes(params.id)));
  const groups = useStore((s) => s.threatGroups);
  const campaigns = useStore((s) => s.campaigns);
  const audit = useStore((s) => s.audit.filter((a) => a.resourceId === params.id));
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);
  const promoteIndicator = useStore((s) => s.promoteIndicator);
  const appendAudit = useStore((s) => s.appendAudit);
  const [sideTab, setSideTab] = useState<SideTab>("context");

  if (!indicator) {
    return (
      <div className="mx-auto max-w-7xl">
        <Link href="/indicators" className="inline-flex items-center gap-1 text-[13px] text-neutral-500 hover:text-neutral-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Indicators
        </Link>
        <div className="mt-6 text-[14px] text-neutral-500">Indicator not found.</div>
      </div>
    );
  }

  const verdict = computeVerdict(indicator, evidence, sources);

  return (
    <div className="mx-auto max-w-7xl space-y-10">
      <section className="flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0 max-w-3xl">
          <Link
            href="/indicators"
            className="inline-flex items-center gap-1 text-[13px] text-neutral-500 hover:text-neutral-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Indicators
          </Link>
          <div className="mt-4 text-[11px] uppercase tracking-[0.18em] text-neutral-500">
            Indicator · {indicator.type.toUpperCase()}
          </div>
          <h1 className="mt-3 font-mono text-[28px] md:text-[44px] leading-[1.05] font-semibold tracking-[-0.01em] break-all text-neutral-900">
            {indicator.value}
          </h1>
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <Badge
              variant={indicator.state === "published" ? "secondary" : "outline"}
              className="text-[10px] uppercase tracking-widest"
            >
              {indicator.state}
            </Badge>
            <Badge variant="outline" className={cn("text-[10px]", tlpClass(indicator.sensitivity))}>
              {indicator.sensitivity}
            </Badge>
            {indicator.isMassScanner && <MassScannerBadge />}
            {indicator.internalObservation && (
              <Badge
                variant="outline"
                className="border-neutral-900 bg-neutral-900 text-white text-[10px] uppercase tracking-widest"
              >
                Internal obs · {indicator.internalObservationCount ?? "—"}
              </Badge>
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-neutral-500">
            <span>Created {relativeTime(indicator.createdAt)}</span>
            <span className="text-neutral-300">·</span>
            <span className="capitalize text-neutral-700">
              {indicator.activityClass.replace(/_/g, " ")}
            </span>
            {indicator.tags.length > 0 && (
              <>
                <span className="text-neutral-300">·</span>
                <span>{indicator.tags.join(" · ")}</span>
              </>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {indicator.state === "provisional" && can(user.role, "indicator.promote") && (
            <Button
              size="sm"
              className="bg-neutral-900 hover:bg-neutral-800 text-white"
              onClick={() => {
                promoteIndicator(indicator.id);
                appendAudit({
                  actorId: user.id,
                  actorKind: "user",
                  action: "indicator.promote",
                  resourceKind: "indicator",
                  resourceId: indicator.id,
                  justification: "Peer review — promoted to published.",
                });
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Promote to published
            </Button>
          )}
          {indicator.state !== "deprecated" && can(user.role, "indicator.deprecate") && (
            <Button variant="outline" size="sm">
              <ShieldOff className="h-3.5 w-3.5" />
              Deprecate
            </Button>
          )}
        </div>
      </section>

      <div className="h-px bg-neutral-200" />

      <section className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-10">
        <div className="space-y-10">
          <SectionPanel eyebrow="Verdict">
            <VerdictBar verdict={verdict} />
            <div className="my-6 h-px bg-neutral-200" />
            <VerdictDecomposition verdict={verdict} />
          </SectionPanel>

          <SectionPanel eyebrow={`Evidence · ${evidence.length}`}>
            <EvidenceList evidence={evidence} />
          </SectionPanel>

          <SectionPanel eyebrow={`Disposition · ${dispositions.length}`}>
            {dispositions.length === 0 ? (
              <div className="text-[13px] text-neutral-500">No disposition recorded.</div>
            ) : (
              <ul className="space-y-3">
                {dispositions.map((d) => (
                  <li
                    key={d.id}
                    className="rounded-md border border-neutral-200 bg-neutral-50/60 p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="text-[10px] uppercase tracking-widest">
                        {d.controlKind}
                      </Badge>
                      <Badge
                        variant={
                          d.outcome === "blocked"
                            ? "secondary"
                            : d.outcome === "bypassed"
                            ? "destructive"
                            : "outline"
                        }
                        className="text-[10px] uppercase tracking-widest"
                      >
                        {d.outcome.replace(/_/g, " ")}
                      </Badge>
                      {d.bypassCause && (
                        <Badge
                          variant="outline"
                          className="border-amber-200 bg-amber-50 text-amber-700 text-[10px]"
                        >
                          {d.bypassCause.replace(/_/g, " ")}
                        </Badge>
                      )}
                      {d.analystConfirmed && (
                        <Badge
                          variant="outline"
                          className="border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px]"
                        >
                          analyst-confirmed
                        </Badge>
                      )}
                      <span className="ml-auto text-[10px] text-neutral-500">
                        deployed {relativeTime(d.deployedAt)}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center gap-5 text-[12px] text-neutral-500">
                      <span>
                        encounters <span className="font-mono text-neutral-900">{d.encounterCount}</span>
                      </span>
                      <span>
                        blocks <span className="font-mono text-neutral-900">{d.blockCount}</span>
                      </span>
                      {d.lastEncounterAt && (
                        <span>last encounter {relativeTime(d.lastEncounterAt)}</span>
                      )}
                    </div>
                    {d.notes && (
                      <p className="mt-2 text-[12px] leading-relaxed text-neutral-700">{d.notes}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </SectionPanel>
        </div>

        <aside className="space-y-6">
          {/* State warning sits above the tabs — never hidden behind a click */}
          {verdict.completeness < 0.5 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50/60 p-4">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-amber-800">
                <ShieldAlert className="h-4 w-4" />
                Low completeness · {pct(verdict.completeness)}
              </div>
            </div>
          )}

          {/* §2.7 — tabbed instead of stacked. Context is the default tab —
              everything the analyst needs to dispose. Audit + orchestration are
              one click away, not in the default eyeline. */}
          <div className="rounded-xl border border-neutral-200 bg-white">
            <div role="tablist" className="flex border-b border-neutral-200 px-2 pt-2">
              <SideTabButton
                active={sideTab === "context"}
                onClick={() => setSideTab("context")}
                label="Context"
              />
              <SideTabButton
                active={sideTab === "audit"}
                onClick={() => setSideTab("audit")}
                label={`Audit · ${audit.length}`}
                icon={History}
              />
              <SideTabButton
                active={sideTab === "orchestration"}
                onClick={() => setSideTab("orchestration")}
                label="Events"
                icon={Workflow}
              />
            </div>

            <div className="p-5">
              {sideTab === "context" && (
                <dl className="space-y-3 text-[13px]">
                  <Row label="Threat groups">
                    {indicator.threatGroupIds.length === 0 ? (
                      <span className="text-neutral-500">—</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {indicator.threatGroupIds.map((gid) => {
                          const g = groups.find((x) => x.id === gid);
                          return (
                            <Badge key={gid} variant="outline" className="text-[10px]">
                              {g?.canonicalName}
                              {g && <span className="ml-1 opacity-60">({g.aliases.join(", ")})</span>}
                            </Badge>
                          );
                        })}
                      </div>
                    )}
                  </Row>
                  <Row label="Campaigns">
                    {indicator.campaignIds.length === 0 ? (
                      <span className="text-neutral-500">—</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {indicator.campaignIds.map((cid) => {
                          const c = campaigns.find((x) => x.id === cid);
                          return (
                            <Badge key={cid} variant="outline" className="text-[10px]">
                              {c?.name}
                            </Badge>
                          );
                        })}
                      </div>
                    )}
                  </Row>
                  <Row label="Cases">
                    {cases.length === 0 ? (
                      <span className="text-neutral-500">—</span>
                    ) : (
                      <div className="space-y-1.5">
                        {cases.map((c) => (
                          <Link
                            key={c.id}
                            href={`/cases/${c.id}`}
                            className="block rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 hover:border-neutral-300"
                          >
                            <div className="text-[12px] font-medium text-neutral-900">{c.title}</div>
                            <div className="text-[10px] text-neutral-500 capitalize">
                              {c.status.replace(/_/g, " ")}
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </Row>
                  <Row label="Internal obs">
                    {indicator.internalObservation ? (
                      <span className="font-medium text-neutral-900">
                        Yes · {indicator.internalObservationCount ?? "—"} sightings
                      </span>
                    ) : (
                      <span className="text-neutral-500">None</span>
                    )}
                  </Row>
                  <Row label="Mass scanner">
                    {indicator.isMassScanner ? (
                      <span className="text-amber-700">Confirmed (§4.6)</span>
                    ) : (
                      <span className="text-neutral-500">No</span>
                    )}
                  </Row>
                </dl>
              )}

              {sideTab === "audit" && (
                audit.length === 0 ? (
                  <div className="text-[12px] text-neutral-500">No audit entries.</div>
                ) : (
                  <ul className="space-y-2.5">
                    {audit.slice(0, 10).map((a) => (
                      <li key={a.id} className="text-[12px]">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-neutral-900">{a.action}</span>
                          <span className="text-neutral-500">by {a.actorId}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-neutral-500">
                          {relativeTime(a.at)}
                          {a.justification && ` — ${a.justification}`}
                        </div>
                      </li>
                    ))}
                  </ul>
                )
              )}

              {sideTab === "orchestration" && (
                <>
                  <p className="text-[12px] leading-relaxed text-neutral-600">
                    Typed events emitted to subscribers (built-in plus customer code via webhooks).
                  </p>
                  <ul className="mt-3 space-y-1 font-mono text-[12px] text-neutral-700">
                    <li>indicator.created → push.edr, push.ngfw</li>
                    <li>evidence.added × {evidence.length} → recompute.verdict</li>
                    <li>verdict.computed → notify.watchers</li>
                    {indicator.threatGroupIds.length > 0 && (
                      <li>campaign.associated → case.linker</li>
                    )}
                  </ul>
                </>
              )}
            </div>
          </div>
        </aside>
      </section>
    </div>
  );
}

function SectionPanel({
  eyebrow,
  icon: Icon,
  children,
  pad = "default",
}: {
  eyebrow: string;
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  pad?: "default" | "small";
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-neutral-200 bg-white",
        pad === "small" ? "p-5" : "p-6 md:p-8"
      )}
    >
      <div className="flex items-center gap-2">
        {Icon && <Icon className="h-3.5 w-3.5 text-neutral-500" />}
        <div className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">{eyebrow}</div>
      </div>
      <div className={pad === "small" ? "mt-4" : "mt-5"}>{children}</div>
    </div>
  );
}

function SideTabButton({
  active,
  onClick,
  label,
  icon: Icon,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <button
      role="tab"
      type="button"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-[12px] transition-colors -mb-px",
        active
          ? "border-neutral-900 text-neutral-900"
          : "border-transparent text-neutral-500 hover:text-neutral-900"
      )}
    >
      {Icon && <Icon className="h-3 w-3" />}
      <span>{label}</span>
    </button>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[100px_1fr] items-baseline gap-3">
      <dt className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function tlpClass(s: string): string {
  if (s.startsWith("TLP:CLEAR")) return "tlp-clear";
  if (s.startsWith("TLP:GREEN")) return "tlp-green";
  if (s.startsWith("TLP:AMBER")) return "tlp-amber";
  if (s.startsWith("TLP:RED")) return "tlp-red";
  return "";
}
