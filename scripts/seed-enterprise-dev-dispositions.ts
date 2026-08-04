/**
 * Close the disposition loop on enterprise-dev: record human-confirmed
 * dispositions (and one open case) so calibration_get / indicator_get have
 * real signal — not agent provenance.
 *
 * Writes via repositories inside withTenantContext (no Next.js server-action
 * headers()), matching scripts/seed-enterprise-dev-from-vendor-cache.ts.
 *
 * Usage:
 *   CONFIRM_PRODUCTION=I_UNDERSTAND set -a && \
 *     eval "$(CONFIRM_PRODUCTION=I_UNDERSTAND node scripts/load-env-file.mjs .env.company.production.local)" && set +a && \
 *     npx tsx scripts/seed-enterprise-dev-dispositions.ts
 */
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/db/client";
import { withAuthEmailContext, withTenantContext } from "../lib/db/tenant-context";
import { getDb } from "../lib/db/transaction-context";
import { appendEvent } from "../lib/events";
import {
  computeIndicatorVerdict,
  verdictPresentation,
} from "../lib/indicator-verdict";
import {
  auditCreateData,
  caseCreateData,
  dispositionCreateData,
  platformEventCreateData,
  toEvidence,
  toIndicator,
  toSource,
} from "../lib/persistence/mappers";
import type {
  AuditEntry,
  BypassCause,
  Case,
  ControlKind,
  Disposition,
  DispositionOutcome,
  PlatformEvent,
} from "../lib/types";

const EMAIL = "enterprise-dev@intellescope.io";

type Planned = {
  value: string;
  controlKind: ControlKind;
  outcome: DispositionOutcome;
  bypassCause?: BypassCause;
  notes: string;
};

const PLAN: Planned[] = [
  {
    value: "185.220.101.42",
    controlKind: "ngfw",
    outcome: "blocked",
    notes: "Tor exit — monitor posture; edge blocked outbound after review.",
  },
  {
    value: "185.220.101.42",
    controlKind: "edr",
    outcome: "no_encounter",
    notes: "No host process telemetry to this exit in the lookback.",
  },
  {
    value: "64.62.156.169",
    controlKind: "ngfw",
    outcome: "blocked",
    notes: "Mass scanner — allow posture; still blocked at perimeter as noise.",
  },
  {
    value: "195.96.139.9",
    controlKind: "siem",
    outcome: "bypassed",
    bypassCause: "coverage_gap",
    notes: "Scanning IP reached an uncovered segment before rule deploy.",
  },
  {
    value: "8.8.8.8",
    controlKind: "ngfw",
    outcome: "false_positive",
    notes: "Public resolver — whitelisted; abuse reports are collateral.",
  },
  {
    value: "8.8.8.8",
    controlKind: "proxy",
    outcome: "false_positive",
    notes: "Second control also marks FP — trust the allowlist.",
  },
  {
    value: "198.54.117.242",
    controlKind: "email_gateway",
    outcome: "blocked",
    notes: "Phish-tagged domain infra blocked at mail gateway.",
  },
  {
    value: "193.161.193.99",
    controlKind: "edr",
    outcome: "blocked",
    notes: "Malware-distribution class — endpoint blocked download.",
  },
  {
    value: "56.125.42.136",
    controlKind: "ngfw",
    outcome: "no_encounter",
    notes: "Thin evidence / unknown class — no encounter in window.",
  },
  {
    value: "104.131.10.5",
    controlKind: "ngfw",
    outcome: "no_encounter",
    notes: "Thin evidence / unknown class — no encounter in window.",
  },
];

async function main() {
  const user = await withAuthEmailContext(EMAIL, () =>
    prisma.user.findFirst({
      where: { email: { equals: EMAIL, mode: "insensitive" } },
      select: { id: true, tenantId: true },
    })
  );
  if (!user) throw new Error(`No user for ${EMAIL}`);

  await withTenantContext(user.tenantId, async () => {
    const db = getDb();
    const indicators = await db.indicator.findMany({
      where: { tenantId: user.tenantId },
    });
    const evidence = await db.evidence.findMany({
      where: { tenantId: user.tenantId },
    });
    const sources = Object.fromEntries(
      (await db.source.findMany({ where: { tenantId: user.tenantId } })).map((s) => [
        s.id,
        toSource(s),
      ])
    );
    const bySubject = new Map<string, ReturnType<typeof toEvidence>[]>();
    for (const row of evidence) {
      const ev = toEvidence(row);
      const list = bySubject.get(ev.subjectId) ?? [];
      list.push(ev);
      bySubject.set(ev.subjectId, list);
    }
    const scores = new Map<string, { id: string; score: number }>();
    for (const row of indicators) {
      const indicator = toIndicator(row);
      const ev = bySubject.get(indicator.id) ?? [];
      const verdict = computeIndicatorVerdict(indicator, ev, sources);
      const presentation = verdictPresentation(indicator, verdict, ev);
      scores.set(indicator.value, {
        id: indicator.id,
        score: Math.round(presentation.score),
      });
    }

    const existing = await db.disposition.count({ where: { tenantId: user.tenantId } });
    console.log(`Existing dispositions: ${existing}`);

    let recorded = 0;
    for (const plan of PLAN) {
      const hit = scores.get(plan.value);
      if (!hit) {
        console.warn(`  skip ${plan.value} — not in inventory`);
        continue;
      }
      const nowIso = new Date().toISOString();
      const disposition: Disposition = {
        id: `disp_${randomUUID().slice(0, 12)}`,
        indicatorId: hit.id,
        controlId: `ctrl_human_${randomUUID().slice(0, 6)}`,
        controlKind: plan.controlKind,
        deployedAt: nowIso,
        outcome: plan.outcome,
        bypassCause: plan.bypassCause,
        analystConfirmed: true,
        recordedByKind: "user",
        encounterCount: plan.outcome === "no_encounter" ? 0 : 1,
        blockCount: plan.outcome === "blocked" ? 1 : 0,
        lastEncounterAt: plan.outcome === "no_encounter" ? undefined : nowIso,
        notes: plan.notes,
      };
      const auditEntry: AuditEntry = {
        id: `a_${randomUUID().slice(0, 12)}`,
        at: nowIso,
        actorId: user.id,
        actorKind: "user",
        action: "disposition.update",
        resourceKind: "indicator",
        resourceId: hit.id,
        justification: `seed:human ${plan.controlKind}:${plan.outcome}`,
      };
      const platformEvent = appendEvent([], {
        kind: "disposition.received",
        actorId: user.id,
        scope: { kind: "indicator", id: hit.id },
        payload: {
          indicatorId: hit.id,
          outcome: plan.outcome,
          bypassCause: plan.bypassCause,
          verdictScoreAtTime: hit.score,
          recordedByKind: "user",
        },
      })[0] as PlatformEvent;

      await db.disposition.create({
        data: dispositionCreateData(user.tenantId, disposition),
      });
      await db.auditEntry.create({
        data: auditCreateData(user.tenantId, auditEntry),
      });
      await db.platformEvent.create({
        data: platformEventCreateData(user.tenantId, platformEvent),
      });
      recorded += 1;
      console.log(
        `  + ${plan.value} ${plan.controlKind}:${plan.outcome} scoreAt=${hit.score}`
      );
    }

    const tor = scores.get("185.220.101.42");
    if (tor) {
      const nowIso = new Date().toISOString();
      const caseRow: Case = {
        id: `case_ent_${randomUUID().slice(0, 8)}`,
        title: "Tor exit monitoring — 185.220.101.42",
        status: "open",
        severity: "elevated",
        assignedTo: user.id,
        templateKind: "nation_state_activity",
        createdAt: nowIso,
        intelligenceRequirementIds: [],
        indicatorIds: [tor.id],
        summary:
          "Shared Tor exit under monitor posture. Disposition loop seed — edge blocked, no EDR encounter.",
        notes: [
          {
            id: `cn_${randomUUID().slice(0, 8)}`,
            at: nowIso,
            authorId: user.id,
            body: "Opened from disposition-loop seed so indicator_get can return case linkage.",
            mentions: [],
          },
        ],
      };
      const auditEntry: AuditEntry = {
        id: `a_${randomUUID().slice(0, 12)}`,
        at: nowIso,
        actorId: user.id,
        actorKind: "user",
        action: "case.create",
        resourceKind: "case",
        resourceId: caseRow.id,
        justification: "seed:disposition-loop case linkage",
      };
      const platformEvent = appendEvent([], {
        kind: "case.created",
        actorId: user.id,
        scope: { kind: "case", id: caseRow.id },
        payload: {
          caseId: caseRow.id,
          indicatorIds: [tor.id],
          severity: caseRow.severity,
        },
      })[0] as PlatformEvent;

      await db.case.create({ data: caseCreateData(user.tenantId, caseRow) });
      await db.auditEntry.create({
        data: auditCreateData(user.tenantId, auditEntry),
      });
      await db.platformEvent.create({
        data: platformEventCreateData(user.tenantId, platformEvent),
      });
      console.log(`  + case ${caseRow.id} → ${tor.id}`);
    }

    console.log(`\nRecorded ${recorded} human dispositions.`);
    console.log({
      dispositions: await db.disposition.count({ where: { tenantId: user.tenantId } }),
      cases: await db.case.count({ where: { tenantId: user.tenantId } }),
      events: await db.platformEvent.count({
        where: { tenantId: user.tenantId, kind: "disposition.received" },
      }),
    });
  });
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
