"use server";

import { signupEnabled } from "@/lib/auth/signup-enabled";
import { signUp, type SignupInput, type SignupResult } from "@/lib/auth/signup";

export async function signUpAction(input: SignupInput): Promise<SignupResult> {
  if (!signupEnabled()) {
    throw new Error("Signup is not enabled on this deployment");
  }
  return signUp(input);
}
