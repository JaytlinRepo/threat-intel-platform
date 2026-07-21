import { describe, expect, it } from "vitest";
import {
  mintDemoSwitchProof,
  verifyDemoSwitchProof,
} from "@/lib/auth/demo-switch-proof";

describe("demo switch proof", () => {
  it("mints a proof that verifies for the same persona", () => {
    process.env.NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET || "test-secret-for-demo-proof";
    const proof = mintDemoSwitchProof({
      actorId: "u_admin_test",
      personaId: "u_priya",
    });
    expect(verifyDemoSwitchProof({ proof, personaId: "u_priya" })).toEqual({
      actorId: "u_admin_test",
    });
    expect(verifyDemoSwitchProof({ proof, personaId: "u_kira" })).toBeNull();
  });

  it("rejects tampered proofs", () => {
    process.env.NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET || "test-secret-for-demo-proof";
    const proof = mintDemoSwitchProof({
      actorId: "u_admin_test",
      personaId: "u_priya",
    });
    const tampered = `${proof.slice(0, -4)}zzzz`;
    expect(verifyDemoSwitchProof({ proof: tampered, personaId: "u_priya" })).toBeNull();
  });

  it("rejects non-Acme switch personas", () => {
    process.env.NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET || "test-secret-for-demo-proof";
    expect(() =>
      mintDemoSwitchProof({
        actorId: "u_admin_test",
        personaId: "u_threatgrid_platform_admin",
      })
    ).toThrow(/Invalid demo persona/);
    expect(() =>
      mintDemoSwitchProof({
        actorId: "u_admin_test",
        personaId: "u_globex_admin",
      })
    ).toThrow(/Invalid demo persona/);
  });
});
