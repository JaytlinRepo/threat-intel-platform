"use client";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useStore, useSourcesMap } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { computeVerdict } from "@/lib/scoring";
import { VerdictBar } from "@/components/verdict/verdict-bar";
import { ArrowLeft } from "lucide-react";
import { relativeTime } from "@/lib/utils";

export default function CaseDetailPage() {
  const params = useParams<{ id: string }>();
  const c = useStore((s) => s.cases.find((x) => x.id === params.id));
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useSourcesMap();
  const users = useStore((s) => s.users);
  const irs = useStore((s) => s.intelligenceRequirements);

  if (!c) {
    return (
      <div className="mx-auto max-w-7xl">
        <Link href="/cases" className="inline-flex items-center gap-1 text-[13px] text-neutral-500 hover:text-neutral-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Cases
        </Link>
        <div className="mt-6 text-[14px] text-neutral-500">Case not found.</div>
      </div>
    );
  }

  const owner = users.find((u) => u.id === c.assignedTo);
  const caseIndicators = indicators.filter((i) => c.indicatorIds.includes(i.id));

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <section>
        <Link
          href="/cases"
          className="inline-flex items-center gap-1 text-[13px] text-neutral-500 hover:text-neutral-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Cases
        </Link>
        <div className="mt-4 text-[11px] uppercase tracking-[0.18em] text-neutral-500">
          Case · {c.id}
        </div>
        <h1 className="mt-3 text-[28px] md:text-[36px] leading-[1.05] font-semibold tracking-[-0.015em] text-neutral-900">
          {c.title}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-neutral-500">
          <span>
            Assignee <span className="text-neutral-900">{owner?.fullName ?? "—"}</span>
          </span>
          <span className="text-neutral-300">·</span>
          <span>{relativeTime(c.createdAt)}</span>
          <span className="text-neutral-300">·</span>
          <Badge variant="outline" className="text-[10px] uppercase tracking-widest">
            {c.status.replace(/_/g, " ")}
          </Badge>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-10">
        <div className="space-y-10">
          <div>
            <div className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">Summary</div>
            <p className="mt-3 text-[15px] leading-relaxed text-neutral-700">{c.summary}</p>
            {c.intelligenceRequirementIds.length > 0 && (
              <div className="mt-5">
                <div className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">
                  Mapped to requirements
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {c.intelligenceRequirementIds.map((id) => {
                    const ir = irs.find((x) => x.id === id);
                    return ir ? (
                      <Badge key={id} variant="outline" className="text-[10px]">
                        {ir.pir}
                      </Badge>
                    ) : null;
                  })}
                </div>
              </div>
            )}
          </div>

          <div>
            <div className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">
              Indicators · {caseIndicators.length}
            </div>
            <div className="mt-4 space-y-2.5">
              {caseIndicators.map((i) => {
                const ev = evidence.filter((e) => e.subjectId === i.id);
                const v = computeVerdict(i, ev, sources);
                return (
                  <Link
                    key={i.id}
                    href={`/indicators/${i.id}`}
                    className="block rounded-xl border border-neutral-200 bg-white px-5 py-4 hover:border-neutral-300 hover:bg-neutral-50/40 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="ind-value font-medium text-neutral-900">{i.value}</div>
                        <div className="mt-1 text-[11px] text-neutral-500 capitalize">
                          {i.activityClass.replace(/_/g, " ")} · {relativeTime(i.createdAt)}
                        </div>
                      </div>
                      <VerdictBar verdict={v} compact />
                    </div>
                  </Link>
                );
              })}
              {caseIndicators.length === 0 && (
                <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50/60 p-10 text-center text-[13px] text-neutral-500">
                  No indicators attached to this case yet.
                </div>
              )}
            </div>
          </div>
        </div>

        <aside>
          <div className="rounded-xl border border-neutral-200 bg-white p-6">
            <div className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">Case details</div>
            <dl className="mt-4 space-y-3 text-[13px]">
              <Row label="ID" value={<span className="font-mono text-[12px]">{c.id}</span>} />
              <Row label="Status" value={<span className="capitalize">{c.status.replace(/_/g, " ")}</span>} />
              <Row label="Assignee" value={owner?.fullName ?? "—"} />
              <Row label="Created" value={relativeTime(c.createdAt)} />
              <Row label="Indicators" value={caseIndicators.length.toString()} />
            </dl>
          </div>
        </aside>
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[100px_1fr] items-baseline gap-3">
      <dt className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">{label}</dt>
      <dd className="text-neutral-900">{value}</dd>
    </div>
  );
}
