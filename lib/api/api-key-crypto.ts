import { createHash, randomBytes } from "node:crypto";

const KEY_PREFIX = "pk_live_";

export function isPersonalApiKeySecret(value: string): boolean {
  return value.startsWith(KEY_PREFIX) && value.length >= KEY_PREFIX.length + 12;
}

export function hashApiKeySecret(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

export function generatePersonalApiKeyMaterial(): {
  id: string;
  secret: string;
  prefix: string;
  secretHash: string;
} {
  const id = `pak_${randomBytes(6).toString("hex")}`;
  const suffix = randomBytes(2).toString("hex");
  const secret = `${KEY_PREFIX}${randomBytes(12).toString("hex")}${suffix}`;
  return {
    id,
    secret,
    prefix: `${KEY_PREFIX}…${suffix}`,
    secretHash: hashApiKeySecret(secret),
  };
}
