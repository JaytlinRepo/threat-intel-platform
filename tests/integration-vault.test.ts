import { describe, expect, it } from "vitest";
import { mergeAuthConfig } from "@/lib/server/integration-vault";

describe("integration-vault mergeAuthConfig", () => {
  it("merges non-empty patch values onto existing config", () => {
    expect(mergeAuthConfig({ apiKey: "from_env" }, { apiKey: "from_vault" })).toEqual({
      apiKey: "from_vault",
    });
    expect(mergeAuthConfig({ clientId: "id" }, { clientSecret: "secret" })).toEqual({
      clientId: "id",
      clientSecret: "secret",
    });
  });

  it("preserves existing keys when patch values are blank", () => {
    expect(mergeAuthConfig({ apiKey: "from_env" }, { apiKey: "" })).toEqual({
      apiKey: "from_env",
    });
    expect(mergeAuthConfig({ apiKey: "from_env" }, { apiKey: "   " })).toEqual({
      apiKey: "from_env",
    });
  });
});
