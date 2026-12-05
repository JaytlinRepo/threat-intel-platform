import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

describe("prisma migrations", () => {
  const dir = join(process.cwd(), "prisma/migrations");
  const folders = readdirSync(dir).filter((f) => f !== "migration_lock.toml");

  it("uses a squashed baseline + RLS pair + strict RLS", () => {
    expect(folders.sort()).toEqual([
      "20260618000000_baseline",
      "20260618000001_rls",
      "20260627000001_rls_strict",
      "20260628000001_rls_auth_email",
      "20260628000001_tenant_assets",
      "20260629000001_indicator_brief_cache",
      "20260630000001_audit_source_ip",
      "20260630000002_legal_acceptance",
      "20260630000003_production_multi_tenant",
      "20260702000001_user_password",
      "20260702200001_analyst_ide",
      "20260702210001_ide_brief_cache",
      "20260703140000_lookup_community_remarks",
      "20260706180000_saved_search_watchlist_scope",
      "20260709160000_lookup_share_link",
      "20260709180000_tenant_stripe_billing",
      "20260710120000_user_phone_verification",
      "20260710130000_pending_lookup_signup",
      "20260710140000_password_reset_request",
      "20260710150000_user_preferred_locale",
      "20260710160000_lookup_session_enrichment_refresh",
      "20260710170000_tag_glossary",
      "20260710180000_user_notification_preferences",
      "20260710190000_lookup_mcp_server",
      "20260711180000_agent_message_unit_quantity",
      "20260711190000_signup_login_token",
      "20260712000000_indicator_report_share_link",
      "20260713090000_site_counter",
      "20260713120000_lookup_analytics",
      "20260713230000_user_can_access_demo_login",
      "20260715120000_evidence_immutability_source_history",
      "20260715180000_user_preferred_theme",
      "20260716214045_verdict_ledger",
      "20260717120000_cve_assessment_cache",
      "20260717170000_malware_lookup_session",
      "20260721140000_pending_indicator_enrichment",
      "20260721180000_usage_event_tenant_created_at_index",
      "20260721200000_indicator_evidence_cve_indexes",
      "20260721220000_platform_corpus",
      "20260723120000_lookup_oauth",
      "20260726160000_lookup_share_forever_outcome",
      "20260726180000_oem_durable_stores",
      "20260726190000_oem_verdict_outcomes",
      "20260728120000_tenant_asset_composite_pk",
      "20260802120000_calibration_sample_label_source",
      "20260804120000_pending_indicator_enrichment_rls",
      "20260804140000_personal_api_key_kind",
      "20260804150000_totp_mfa",
      "20261205160000_news_blog",
    ]);
  });

  it("TenantAsset composite PK is (tenantId, id) — not global id", () => {
    const sql = readFileSync(
      join(dir, "20260728120000_tenant_asset_composite_pk/migration.sql"),
      "utf8"
    );
    expect(sql).toContain('DROP CONSTRAINT "TenantAsset_pkey"');
    expect(sql).toContain('PRIMARY KEY ("tenantId", "id")');
  });

  it("baseline creates core tenant tables", () => {
    const sql = readFileSync(join(dir, "20260618000000_baseline/migration.sql"), "utf8");
    expect(sql).toContain('CREATE TABLE "Tenant"');
    expect(sql).toContain('CREATE TABLE "Indicator"');
    expect(sql).toContain('CREATE TABLE "Disposition"');
  });

  it("RLS migration covers tenant-scoped tables", () => {
    const sql = readFileSync(join(dir, "20260618000001_rls/migration.sql"), "utf8");
    expect(sql).toContain("Disposition");
    expect(sql).toContain("SavedSearch");
    expect(sql).toContain("tenant_isolation");
  });

  it("strict RLS migration removes NULL bypass and forces policies", () => {
    const sql = readFileSync(join(dir, "20260627000001_rls_strict/migration.sql"), "utf8");
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("user_tenant_isolation");
    expect(sql).not.toContain("IS NULL");
  });

  it("production multi-tenant migration adds workspaces and CVE intel tables", () => {
    const sql = readFileSync(
      join(dir, "20260630000003_production_multi_tenant/migration.sql"),
      "utf8"
    );
    expect(sql).toContain('CREATE TABLE "Workspace"');
    expect(sql).toContain('CREATE TABLE "WorkspaceObservation"');
    expect(sql).toContain('CREATE TABLE "Vulnerability"');
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("IndicatorCveLink");
  });

  it("PendingIndicatorEnrichment receives FORCE'd tenant_isolation", () => {
    const sql = readFileSync(
      join(dir, "20260804120000_pending_indicator_enrichment_rls/migration.sql"),
      "utf8"
    );
    expect(sql).toContain('PendingIndicatorEnrichment');
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("tenant_isolation");
  });

  it("TOTP MFA tables isolate secrets and leave the login challenge without RLS", () => {
    const sql = readFileSync(
      join(dir, "20260804150000_totp_mfa/migration.sql"),
      "utf8"
    );
    expect(sql).toContain('CREATE TABLE "TotpCredential"');
    expect(sql).toContain('CREATE TABLE "MfaLoginChallenge"');
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).not.toMatch(/ALTER TABLE "MfaLoginChallenge"/);
    expect(sql).not.toContain('POLICY tenant_isolation ON "MfaLoginChallenge"');
  });

  it("PersonalApiKey kind splits REST API vs MCP surfaces", () => {
    const sql = readFileSync(
      join(dir, "20260804140000_personal_api_key_kind/migration.sql"),
      "utf8"
    );
    expect(sql).toContain('"PersonalApiKey"');
    expect(sql).toContain('"kind"');
    expect(sql).toContain("DEFAULT 'api'");
  });

  it("verdict ledger is tenant-scoped with RLS and anonymized calibration samples", () => {
    const sql = readFileSync(join(dir, "20260716214045_verdict_ledger/migration.sql"), "utf8");
    expect(sql).toContain('"tenantId" TEXT NOT NULL');
    expect(sql).toContain('VerdictLedgerEntry_tenantId_indicatorId_scoredAt_key');
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("tenant_isolation");
    expect(sql).toContain('CREATE TABLE "ModelCalibrationSample"');
    expect(sql).not.toMatch(/ModelCalibrationSample[\s\S]*ROW LEVEL SECURITY/);
  });

  it("News Blog tables are platform-global without tenant RLS", () => {
    const sql = readFileSync(
      join(dir, "20261205160000_news_blog/migration.sql"),
      "utf8"
    );
    expect(sql).toContain('CREATE TABLE "BlogPost"');
    expect(sql).toContain('CREATE TABLE "BlogAsset"');
    expect(sql).toContain('"canPublishBlog"');
    expect(sql).not.toMatch(/ROW LEVEL SECURITY/);
    expect(sql).not.toMatch(/POLICY tenant_isolation/);
  });

  it("CVE assessment cache is shared; CVE lookup sessions are tenant-scoped with RLS", () => {
    const sql = readFileSync(
      join(dir, "20260717120000_cve_assessment_cache/migration.sql"),
      "utf8"
    );
    expect(sql).toContain('CREATE TABLE "CveLookupSession"');
    expect(sql).toContain('CREATE TABLE "IdeCveAssessmentCache"');
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("tenant_isolation");
    expect(sql).not.toMatch(/IdeCveAssessmentCache[\s\S]*ROW LEVEL SECURITY/);
  });
});
