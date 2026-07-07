import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  clearIntegrationVaultForTests,
  saveVendorCredentials,
  seedVendorCredentialsForTests,
} from "@/lib/server/integration-vault";
import {
  isServerConfiguredForKind,
  resolveServerCredentialsForKind,
} from "@/lib/server/tenant-credentials";

const TENANT = "tenant_test";

describe("tenant-credentials (server)", () => {
  const env = process.env;

  beforeEach(() => {
    clearIntegrationVaultForTests();
    process.env = { ...env };
  });

  afterEach(() => {
    process.env = env;
    clearIntegrationVaultForTests();
  });

  it("reads greynoise from GREYNOISE_API_KEY env", async () => {
    process.env.GREYNOISE_API_KEY = "gn_test_key";
    const creds = await resolveServerCredentialsForKind(TENANT, "greynoise", []);
    expect(creds.apiKey).toBe("gn_test_key");
    expect(await isServerConfiguredForKind(TENANT, "greynoise")).toBe(true);
  });

  it("reads virustotal from VIRUSTOTAL_API_KEY env", async () => {
    process.env.VIRUSTOTAL_API_KEY = "vt_test_key";
    const creds = await resolveServerCredentialsForKind(TENANT, "virustotal", []);
    expect(creds.apiKey).toBe("vt_test_key");
    expect(await isServerConfiguredForKind(TENANT, "virustotal")).toBe(true);
  });

  it("reads abuseipdb from ABUSEIPDB_API_KEY env", async () => {
    process.env.ABUSEIPDB_API_KEY = "aipdb_test_key";
    const creds = await resolveServerCredentialsForKind(TENANT, "abuseipdb", []);
    expect(creds.apiKey).toBe("aipdb_test_key");
    expect(await isServerConfiguredForKind(TENANT, "abuseipdb")).toBe(true);
  });

  it("maps mandiant env vars to clientId/clientSecret", async () => {
    process.env.MANDIANT_API_KEY = "mid";
    process.env.MANDIANT_API_SECRET = "msecret";
    const creds = await resolveServerCredentialsForKind(TENANT, "mandiant", []);
    expect(creds.clientId).toBe("mid");
    expect(creds.clientSecret).toBe("msecret");
  });

  it("merges server vault over env for the same kind", async () => {
    process.env.GREYNOISE_API_KEY = "from_env";
    await saveVendorCredentials(TENANT, "greynoise", { apiKey: "from_vault" }, []);
    const creds = await resolveServerCredentialsForKind(TENANT, "greynoise", []);
    expect(creds.apiKey).toBe("from_vault");
  });

  it("returns unconfigured when no env or vault", async () => {
    delete process.env.GREYNOISE_API_KEY;
    expect(await isServerConfiguredForKind(TENANT, "greynoise")).toBe(false);
  });

  it("keeps env credentials when vault stores blank apiKey placeholders", async () => {
    process.env.VIRUSTOTAL_API_KEY = "vt_from_env";
    process.env.ABUSEIPDB_API_KEY = "aipdb_from_env";
    seedVendorCredentialsForTests(TENANT, "virustotal", { apiKey: "" });
    seedVendorCredentialsForTests(TENANT, "abuseipdb", { apiKey: "  " });

    expect((await resolveServerCredentialsForKind(TENANT, "virustotal", [])).apiKey).toBe(
      "vt_from_env"
    );
    expect((await resolveServerCredentialsForKind(TENANT, "abuseipdb", [])).apiKey).toBe(
      "aipdb_from_env"
    );
    expect(await isServerConfiguredForKind(TENANT, "virustotal")).toBe(true);
    expect(await isServerConfiguredForKind(TENANT, "abuseipdb")).toBe(true);
  });
});
