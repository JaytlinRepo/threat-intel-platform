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
  };
}

export interface ApiPagination {
  limit: number;
  cursor?: string;
  nextCursor?: string;
  hasMore: boolean;
}
