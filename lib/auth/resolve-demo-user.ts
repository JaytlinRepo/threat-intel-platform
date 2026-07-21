import {
  DEFAULT_DEMO_ADMIN_ID,
  DEFAULT_DEMO_USER_ID,
  GLOBEX_DEMO_ADMIN_ID,
  GLOBEX_DEMO_USER_ID,
} from "@/lib/demo-session";
import {
  PLATFORM_ADMIN_DEMO_USER,
  PLATFORM_ADMIN_DEMO_USER_ID,
} from "@/lib/seed-platform-admin";
import { globexSeedUsers } from "@/lib/seed-globex";
import { seedUsers } from "@/lib/seed";
import {
  TENANT_ACME,
  TENANT_GLOBEX,
  TENANT_THREATGRID_INTERNAL,
} from "@/lib/tenants/registry";
import type { User } from "@/lib/types";

const DEMO_USER_IDS = new Set([
  DEFAULT_DEMO_USER_ID,
  DEFAULT_DEMO_ADMIN_ID,
  GLOBEX_DEMO_USER_ID,
  GLOBEX_DEMO_ADMIN_ID,
  PLATFORM_ADMIN_DEMO_USER_ID,
]);

/**
 * Personas a flagged Lookup user may switch into via demo-switch proof.
 * Acme analyst/admin only — never Globex or platform-operator.
 */
const ENTERPRISE_DEMO_SWITCH_PERSONA_IDS = new Set([
  DEFAULT_DEMO_USER_ID,
  DEFAULT_DEMO_ADMIN_ID,
]);

function tenantIdForDemoUser(userId: string): string {
  if (userId === PLATFORM_ADMIN_DEMO_USER_ID) return TENANT_THREATGRID_INTERNAL.id;
  if (userId.startsWith("u_globex")) return TENANT_GLOBEX.id;
  return TENANT_ACME.id;
}

/** Seeded demo personas for local/dev login when Postgres is empty or unavailable. */
export function resolveDemoSeedUser(userId: string): User | null {
  if (!DEMO_USER_IDS.has(userId)) return null;

  if (userId === PLATFORM_ADMIN_DEMO_USER_ID) {
    return {
      ...PLATFORM_ADMIN_DEMO_USER,
      id: PLATFORM_ADMIN_DEMO_USER_ID,
      tenantId: TENANT_THREATGRID_INTERNAL.id,
    };
  }

  const seed =
    seedUsers.find((user) => user.id === userId) ??
    globexSeedUsers.find((user) => user.id === userId);
  if (!seed) return null;

  return { ...seed, tenantId: tenantIdForDemoUser(userId) };
}

export function isDemoSeedUserId(userId: string): boolean {
  return DEMO_USER_IDS.has(userId);
}

/** Acme Priya/Kira only — used by Lookup demo-switch proofs. */
export function isEnterpriseDemoSwitchPersonaId(userId: string): boolean {
  return ENTERPRISE_DEMO_SWITCH_PERSONA_IDS.has(userId);
}
