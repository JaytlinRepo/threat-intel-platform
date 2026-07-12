import type { AuditEntry, ThreatGroup, User } from "@/lib/types";

export interface ApiPatchThreatGroupBody {
  canonicalName?: string;
  aliases?: string[];
  motivation?: string;
  origin?: string;
  active?: boolean;
  attackTechniques?: string[];
  justification?: string;
}

export function buildThreatGroupPatch(input: {
  existing: ThreatGroup;
  body: ApiPatchThreatGroupBody;
  actor: Pick<User, "id">;
}):
  | { ok: true; group: ThreatGroup; auditEntry: AuditEntry }
  | { ok: false; message: string } {
  if (input.body.aliases !== undefined && !Array.isArray(input.body.aliases)) {
    return { ok: false, message: "aliases must be an array of strings" };
  }
  if (
    input.body.attackTechniques !== undefined &&
    !Array.isArray(input.body.attackTechniques)
  ) {
    return { ok: false, message: "attackTechniques must be an array of strings" };
  }
  if (
    input.body.canonicalName !== undefined &&
    !input.body.canonicalName.trim()
  ) {
    return { ok: false, message: "canonicalName cannot be empty" };
  }

  const group: ThreatGroup = {
    ...input.existing,
    ...(input.body.canonicalName !== undefined
      ? { canonicalName: input.body.canonicalName.trim() }
      : {}),
    ...(input.body.aliases !== undefined
      ? { aliases: input.body.aliases.map((a) => String(a).trim()).filter(Boolean) }
      : {}),
    ...(input.body.motivation !== undefined
      ? { motivation: input.body.motivation.trim() }
      : {}),
    ...(input.body.origin !== undefined ? { origin: input.body.origin.trim() } : {}),
    ...(input.body.active !== undefined ? { active: Boolean(input.body.active) } : {}),
    ...(input.body.attackTechniques !== undefined
      ? {
          attackTechniques: input.body.attackTechniques
            .map((t) => String(t).trim())
            .filter(Boolean),
        }
      : {}),
  };

  const auditEntry: AuditEntry = {
    id: `a_${Math.random().toString(36).slice(2, 10)}`,
    at: new Date().toISOString(),
    actorId: input.actor.id,
    actorKind: "user",
    action: "threat_group.update",
    resourceKind: "threat_group",
    resourceId: input.existing.id,
    justification: input.body.justification?.trim() || "Threat actor record updated via API",
  };

  return { ok: true, group, auditEntry };
}
