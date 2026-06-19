import type { Role } from "@/lib/types";

export interface ApiAuthContext {
  tenantId: string;
  userId: string;
  role: Role;
  keyId: string;
}

export interface ApiPagination {
  limit: number;
  cursor?: string;
  nextCursor?: string;
  hasMore: boolean;
}
