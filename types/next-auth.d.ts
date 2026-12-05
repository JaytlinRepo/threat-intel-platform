import type { Role } from "@/lib/types";
import type { IdePlan } from "@/lib/ide/plans";
import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    userId?: string;
    role?: Role;
    tenantId?: string;
    productKind?: string;
    idePlan?: IdePlan;
    emailVerified?: boolean;
    canAccessDemoLogin?: boolean;
    canPublishBlog?: boolean;
    mfaSatisfied?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId?: string;
    role?: Role;
    tenantId?: string;
    productKind?: string;
    idePlan?: IdePlan;
    emailVerified?: boolean;
    canAccessDemoLogin?: boolean;
    canPublishBlog?: boolean;
    mfaSatisfied?: boolean;
  }
}
