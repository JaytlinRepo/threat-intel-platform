// Self-service signup — verification required before any User/Tenant is created.

import { isPersistenceEnabled } from "@/lib/persistence/config";
import {
  createPendingLookupSignup,
  type CreatePendingSignupInput,
  type CreatePendingSignupResult,
} from "@/lib/ide/pending-signup";

export type IdeSignupInput = CreatePendingSignupInput;
export type IdeSignupResult = CreatePendingSignupResult & {
  /** @deprecated No tenant until verified — use publicToken */
  tenantId?: never;
};

export function ideSignupEnabled(): boolean {
  if (process.env.IDE_SIGNUP_ENABLED === "0") return false;
  return process.env.IDE_SIGNUP_ENABLED === "1" || process.env.SIGNUP_ENABLED === "1";
}

export async function signUpIdeAccount(input: IdeSignupInput): Promise<IdeSignupResult> {
  if (!isPersistenceEnabled()) {
    throw new Error("Signup requires database persistence");
  }
  if (!ideSignupEnabled()) {
    throw new Error("Signup is not enabled on this deployment");
  }

  return createPendingLookupSignup(input);
}
