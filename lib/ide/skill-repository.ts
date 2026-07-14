/**
 * Per-user Skills persistence — sentinel LookupMcpServer row (server-only).
 * Pure model/helpers live in `skill-model.ts` so client UI never pulls Prisma/pg.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { findSkillCatalogEntry } from "@/lib/ide/skill-catalog";
import {
  MAX_BODY_CHARS,
  MAX_DESCRIPTION_CHARS,
  MAX_SKILLS,
  normalizeSkillName,
  parseSkills,
  type Skill,
  type SkillsState,
} from "@/lib/ide/skill-model";

export const SKILLS_SENTINEL_URL = "intellescope://skills";

export type {
  Skill,
  SkillMetadata,
  SkillOrigin,
  SkillsState,
} from "@/lib/ide/skill-model";
export {
  formatSkillForAgent,
  formatSkillSlashName,
  matchSkill,
  normalizeSkillName,
  parseSkills,
  toSkillMetadata,
} from "@/lib/ide/skill-model";

type SkillsToolsJson = { __kind: "skills"; skills?: unknown };

function parseToolsJson(value: unknown): Skill[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const row = value as SkillsToolsJson;
  if (row.__kind !== "skills") return [];
  return parseSkills(row.skills);
}

function serialize(skills: Skill[]): Prisma.InputJsonValue {
  return { __kind: "skills", skills: skills.slice(0, MAX_SKILLS) } as unknown as Prisma.InputJsonValue;
}

export function isSkillsSentinelUrl(url: string): boolean {
  return url === SKILLS_SENTINEL_URL;
}

export async function getSkillsState(tenantId: string, userId: string): Promise<SkillsState> {
  const row = await prisma.lookupMcpServer.findFirst({
    where: { tenantId, userId, url: SKILLS_SENTINEL_URL },
  });
  if (!row) return { connected: false, skills: [] };
  return { connected: true, skills: parseToolsJson(row.toolsJson) };
}

/**
 * Skills are always available (not a connector). Lazily create the storage
 * row on first visit / install so the Directory works without a Connect step.
 */
export async function ensureSkillsReady(tenantId: string, userId: string): Promise<SkillsState> {
  await connectSkills(tenantId, userId);
  return getSkillsState(tenantId, userId);
}

/** Creates the Skills storage row if missing (empty installed list). */
export async function connectSkills(tenantId: string, userId: string): Promise<void> {
  const existing = await prisma.lookupMcpServer.findFirst({
    where: { tenantId, userId, url: SKILLS_SENTINEL_URL },
  });
  if (existing) return;
  await prisma.lookupMcpServer.create({
    data: {
      tenantId,
      userId,
      name: "Skills",
      url: SKILLS_SENTINEL_URL,
      authHeaderName: null,
      authCiphertext: null,
      toolsJson: serialize([]),
      enabled: true,
    },
  });
}

export async function disconnectSkills(tenantId: string, userId: string): Promise<void> {
  await prisma.lookupMcpServer.deleteMany({
    where: { tenantId, userId, url: SKILLS_SENTINEL_URL },
  });
}

async function mutateSkills(
  tenantId: string,
  userId: string,
  mutate: (current: Skill[]) => Skill[]
): Promise<SkillsState> {
  return prisma.$transaction(async (tx) => {
    const row = await tx.lookupMcpServer.findFirst({
      where: { tenantId, userId, url: SKILLS_SENTINEL_URL },
    });
    if (!row) return { connected: false, skills: [] };
    const skills = parseSkills(mutate(parseToolsJson(row.toolsJson)));
    await tx.lookupMcpServer.update({
      where: { id: row.id },
      data: { toolsJson: serialize(skills) },
    });
    return { connected: true, skills };
  });
}

export async function installCatalogSkill(
  tenantId: string,
  userId: string,
  catalogId: string
): Promise<SkillsState> {
  await connectSkills(tenantId, userId);
  const entry = findSkillCatalogEntry(catalogId);
  if (!entry) throw new Error("Unknown skill in the catalog.");

  return mutateSkills(tenantId, userId, (current) => {
    if (current.some((s) => s.catalogId === entry.id || s.name === entry.name)) {
      return current;
    }
    if (current.length >= MAX_SKILLS) {
      throw new Error(`You can save up to ${MAX_SKILLS} skills.`);
    }
    const now = new Date().toISOString();
    const skill: Skill = {
      id: `skill_catalog_${entry.id}`,
      name: entry.name,
      description: entry.description,
      body: entry.body.trim(),
      origin: "catalog",
      catalogId: entry.id,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    };
    return [...current, skill];
  });
}

export async function addSkill(
  tenantId: string,
  userId: string,
  input: { name: string; description: string; body: string }
): Promise<SkillsState> {
  await connectSkills(tenantId, userId);
  const name = normalizeSkillName(input.name);
  const description = input.description.trim().slice(0, MAX_DESCRIPTION_CHARS);
  const body = input.body.trim().slice(0, MAX_BODY_CHARS);
  if (!name) throw new Error("Skill name must use letters, numbers, and hyphens.");
  if (!description) throw new Error("Add a description that says what the skill does and when to use it.");
  if (!body) throw new Error("Add the skill instructions (SKILL.md body).");

  return mutateSkills(tenantId, userId, (current) => {
    if (current.length >= MAX_SKILLS) {
      throw new Error(`You can save up to ${MAX_SKILLS} skills.`);
    }
    if (current.some((s) => s.name === name)) {
      throw new Error(`A skill named /${name} is already installed.`);
    }
    const now = new Date().toISOString();
    const skill: Skill = {
      id: `skill_${now.replace(/[^0-9]/g, "")}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      description,
      body,
      origin: "custom",
      enabled: true,
      createdAt: now,
      updatedAt: now,
    };
    return [...current, skill];
  });
}

export async function updateSkill(
  tenantId: string,
  userId: string,
  skillId: string,
  patch: Partial<Pick<Skill, "name" | "description" | "body" | "enabled">>
): Promise<SkillsState> {
  return mutateSkills(tenantId, userId, (current) =>
    current.map((s) => {
      if (s.id !== skillId) return s;
      const nextName = patch.name !== undefined ? normalizeSkillName(patch.name) : s.name;
      return {
        ...s,
        ...patch,
        name: nextName || s.name,
        description:
          patch.description !== undefined
            ? patch.description.trim().slice(0, MAX_DESCRIPTION_CHARS)
            : s.description,
        body: patch.body !== undefined ? patch.body.trim().slice(0, MAX_BODY_CHARS) : s.body,
        updatedAt: new Date().toISOString(),
      };
    })
  );
}

export async function removeSkill(
  tenantId: string,
  userId: string,
  skillId: string
): Promise<SkillsState> {
  return mutateSkills(tenantId, userId, (current) => current.filter((s) => s.id !== skillId));
}

export async function toggleSkill(
  tenantId: string,
  userId: string,
  skillId: string,
  enabled: boolean
): Promise<SkillsState> {
  return updateSkill(tenantId, userId, skillId, { enabled });
}
