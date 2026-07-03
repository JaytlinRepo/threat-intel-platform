"use server";

import {
  ideSignupEnabled,
  signUpIdeAccount,
  type IdeSignupInput,
  type IdeSignupResult,
} from "@/lib/ide/signup";

export async function signUpAction(input: IdeSignupInput): Promise<IdeSignupResult> {
  if (!ideSignupEnabled()) {
    throw new Error("Signup is not enabled on this deployment");
  }
  return signUpIdeAccount(input);
}
