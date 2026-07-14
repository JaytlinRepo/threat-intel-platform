"use server";

import { requireIdeSession } from "@/lib/ide/require-session";
import {
  SKILL_CATALOG,
  searchSkillCatalog,
  type SkillCatalogEntry,
} from "@/lib/ide/skill-catalog";
import {
  addSkill,
  connectSkills,
  disconnectSkills,
  ensureSkillsReady,
  formatSkillForAgent,
  formatSkillSlashName,
  getSkillsState,
  installCatalogSkill,
  matchSkill,
  removeSkill,
  toggleSkill,
  updateSkill,
  type Skill,
  type SkillsState,
} from "@/lib/ide/skill-repository";

export async function ideGetSkillsAction(): Promise<SkillsState> {
  const { ctx, session } = await requireIdeSession();
  return ensureSkillsReady(ctx.tenantId, session.userId);
}

export async function ideListSkillCatalogAction(query = ""): Promise<SkillCatalogEntry[]> {
  await requireIdeSession();
  return searchSkillCatalog(query);
}

export async function ideConnectSkillsAction(): Promise<SkillsState> {
  const { ctx, session } = await requireIdeSession();
  await connectSkills(ctx.tenantId, session.userId);
  return getSkillsState(ctx.tenantId, session.userId);
}

export async function ideDisconnectSkillsAction(): Promise<{ ok: true }> {
  const { ctx, session } = await requireIdeSession();
  await disconnectSkills(ctx.tenantId, session.userId);
  return { ok: true };
}

export async function ideInstallCatalogSkillAction(
  catalogId: string
): Promise<{ ok: true; state: SkillsState } | { ok: false; message: string }> {
  const { ctx, session } = await requireIdeSession();
  try {
    const state = await installCatalogSkill(ctx.tenantId, session.userId, catalogId);
    return { ok: true, state };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Couldn't install the skill.",
    };
  }
}

export async function ideAddSkillAction(input: {
  name: string;
  description: string;
  body: string;
}): Promise<{ ok: true; state: SkillsState } | { ok: false; message: string }> {
  const { ctx, session } = await requireIdeSession();
  try {
    const state = await addSkill(ctx.tenantId, session.userId, {
      name: input.name,
      description: input.description,
      body: input.body,
    });
    return { ok: true, state };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Couldn't save the skill." };
  }
}

export async function ideUpdateSkillAction(
  skillId: string,
  patch: Partial<Pick<Skill, "name" | "description" | "body" | "enabled">>
): Promise<SkillsState> {
  const { ctx, session } = await requireIdeSession();
  return updateSkill(ctx.tenantId, session.userId, skillId, patch);
}

export async function ideToggleSkillAction(skillId: string, enabled: boolean): Promise<SkillsState> {
  const { ctx, session } = await requireIdeSession();
  return toggleSkill(ctx.tenantId, session.userId, skillId, enabled);
}

export async function ideRemoveSkillAction(skillId: string): Promise<SkillsState> {
  const { ctx, session } = await requireIdeSession();
  return removeSkill(ctx.tenantId, session.userId, skillId);
}

/** Match an enabled skill; returns slash name + body guidance (level-2 load). */
export async function ideResolveMatchedSkillAction(
  question: string
): Promise<{ skillName: string; guidance: string } | null> {
  const trimmed = question?.trim();
  if (!trimmed) return null;
  const { ctx, session } = await requireIdeSession();
  const state = await getSkillsState(ctx.tenantId, session.userId);
  if (!state.connected || state.skills.length === 0) return null;
  const matched = matchSkill(trimmed, state.skills);
  if (!matched) return null;
  return {
    skillName: formatSkillSlashName(matched.name),
    guidance: formatSkillForAgent(matched),
  };
}

/** Catalog size for UI chrome (no auth needed beyond IDE session). */
export async function ideSkillCatalogCountAction(): Promise<number> {
  await requireIdeSession();
  return SKILL_CATALOG.length;
}
