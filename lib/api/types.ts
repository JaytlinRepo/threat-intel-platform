import type { Role, User } from "@/lib/types";
import { canUser } from "@/lib/rbac";
import type { Action } from "@/lib/rbac";

export interface ApiAuthContext {
  tenantId: string;
  userId: string;
  role: Role;
  keyId: string;
  canRead: boolean;
  canEdit: boolean;
  canSubmitIndicators: boolean;
  qualityScore?: number;
  /**
   * The access surface the presented credential is scoped to. Personal API keys
   * carry their stored `kind` ("api" | "mcp"); OAuth access tokens are minted by
   * the MCP consent flow, so they are treated as "mcp". Entry points enforce the
   * split — a REST token cannot call MCP and vice versa. Absent for legacy paths
   * that predate the split (treated as unrestricted by callers that don't check).
   */
  keyKind?: "api" | "mcp";
}

export function apiUserFromAuth(auth: ApiAuthContext): User {
  return {
    id: auth.userId,
    fullName: "",
    email: "",
    role: auth.role,
    team: "",
    canRead: auth.canRead,
    canEdit: auth.canEdit,
    canSubmitIndicators: auth.canSubmitIndicators,
    qualityScore: auth.qualityScore,
  };
}

export interface ApiPagination {
  limit: number;
  cursor?: string;
  nextCursor?: string;
  hasMore: boolean;
}
