import type { AuditEntry, Campaign, User } from "@/lib/types";

export interface ApiPatchCampaignBody {
  name?: string;
  threatGroupId?: string | null;
  startedAt?: string;
  endedAt?: string | null;
  summary?: string;
}

export function buildCampaignPatch(input: {
  existing: Campaign;
  body: ApiPatchCampaignBody;
  actor: Pick<User, "id">;
}):
  | { ok: true; campaign: Campaign; auditEntry: AuditEntry }
  | { ok: false; message: string } {
  if (input.body.name !== undefined && !input.body.name.trim()) {
    return { ok: false, message: "name cannot be empty" };
  }
  if (input.body.summary !== undefined && !input.body.summary.trim()) {
    return { ok: false, message: "summary cannot be empty" };
  }

  const campaign: Campaign = {
    ...input.existing,
    ...(input.body.name !== undefined ? { name: input.body.name.trim() } : {}),
    ...(input.body.summary !== undefined ? { summary: input.body.summary.trim() } : {}),
    ...(input.body.startedAt !== undefined ? { startedAt: input.body.startedAt } : {}),
    ...(input.body.endedAt !== undefined
      ? { endedAt: input.body.endedAt === null ? undefined : input.body.endedAt }
      : {}),
    ...(input.body.threatGroupId !== undefined
      ? {
          threatGroupId:
            input.body.threatGroupId === null
              ? undefined
              : input.body.threatGroupId.trim() || undefined,
        }
      : {}),
  };

  const auditEntry: AuditEntry = {
    id: `a_${Math.random().toString(36).slice(2, 10)}`,
    at: new Date().toISOString(),
    actorId: input.actor.id,
    actorKind: "user",
    action: "campaign.update",
    resourceKind: "campaign",
    resourceId: input.existing.id,
    justification: "Campaign updated via API",
  };

  return { ok: true, campaign, auditEntry };
}
