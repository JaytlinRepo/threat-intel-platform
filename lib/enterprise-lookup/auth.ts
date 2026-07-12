/**
 * Enterprise Workbench Lookup auth helpers — productKind gate only.
 * Does not loosen Lookup (`analyst_ide`) session requirements.
 */

export function assertEnterpriseProductKind(productKind: string | null | undefined): void {
  if (productKind !== "enterprise") {
    throw new Error("Enterprise account required");
  }
}
