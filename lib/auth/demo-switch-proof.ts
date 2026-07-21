/**
 * Short-lived HMAC proof that a flagged Lookup user may switch into a demo persona.
 * Avoids reading session cookies inside NextAuth credentials `authorize` (unreliable).
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { getAuthSecret } from "@/lib/auth/auth-secret";
import { isEnterpriseDemoSwitchPersonaId } from "@/lib/auth/resolve-demo-user";

const PROOF_TTL_MS = 60_000;

function signingSecret(): string {
  const secret = getAuthSecret();
  if (!secret) {
    throw new Error("AUTH_SECRET / NEXTAUTH_SECRET is required for demo switch proofs");
  }
  return secret;
}

function sign(payload: string): string {
  return createHmac("sha256", signingSecret()).update(payload).digest("hex");
}

export function mintDemoSwitchProof(input: {
  actorId: string;
  personaId: string;
}): string {
  if (!isEnterpriseDemoSwitchPersonaId(input.personaId)) {
    throw new Error("Invalid demo persona");
  }
  const expiresAt = Date.now() + PROOF_TTL_MS;
  const payload = `${input.actorId}:${input.personaId}:${expiresAt}`;
  const signature = sign(payload);
  return Buffer.from(`${payload}:${signature}`, "utf8").toString("base64url");
}

export function verifyDemoSwitchProof(input: {
  proof: string;
  personaId: string;
}): { actorId: string } | null {
  try {
    const decoded = Buffer.from(input.proof, "base64url").toString("utf8");
    const parts = decoded.split(":");
    if (parts.length !== 4) return null;
    const [actorId, personaId, expiresRaw, signature] = parts;
    if (!actorId || !personaId || !expiresRaw || !signature) return null;
    if (personaId !== input.personaId) return null;
    if (!isEnterpriseDemoSwitchPersonaId(personaId)) return null;
    const expiresAt = Number(expiresRaw);
    if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return null;

    const payload = `${actorId}:${personaId}:${expiresAt}`;
    const expected = sign(payload);
    const left = Buffer.from(signature, "utf8");
    const right = Buffer.from(expected, "utf8");
    if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
    return { actorId };
  } catch {
    return null;
  }
}
