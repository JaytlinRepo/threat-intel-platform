/** Backend for integration / connector credentials (Phase B §4). */
export interface SecretVault {
  /** Read all field keys for a scope (integration id or vendor kind). */
  readScope(tenantId: string, scope: string): Promise<Record<string, string>>;
  /** Upsert secrets for a scope; blank values keep existing. */
  writeScope(
    tenantId: string,
    scope: string,
    fields: Record<string, string>
  ): Promise<Record<string, string>>;
  deleteScope(tenantId: string, scope: string): Promise<void>;
}

export function integrationScope(integrationId: string): string {
  return `integration:${integrationId}`;
}

export function vendorScope(kind: string): string {
  return `vendor:${kind}`;
}
