# Product tier wiring matrix

Single Postgres schema (`prisma/schema.prisma`, database `threat_intel`). Tiers differ by **`Tenant.productKind`**, which routes auth, middleware, and UI — not by separate schemas today.

## Tier overview

| Tier | `productKind` | Who | How created | Login | Data path |
|------|---------------|-----|-------------|-------|-----------|
| **Lookup / IDE** | `analyst_ide` | Individual analysts | `/signup` → `lib/ide/signup.ts` | `/lookup/login` | Server actions → Postgres (no Zustand hydrate) |
| **Enterprise** | `enterprise` | Customer orgs | `/ops/customers/new` → `enrollCustomer()` | `/login` | `PersistenceHydrator` → Zustand + `store-sync` mutations |
| **Dedicated enterprise** | `enterprise` | Regulated / large customers | Ops + `provision-dedicated-tenant-db.sh` | Customer URL | Separate `DATABASE_URL` + `TENANT_ISOLATION_MODE=dedicated` |

Physical DB isolation is **optional** per customer (see `docs/tenant-isolation.md`). Logical isolation is always `tenantId` + RLS.

---

## Schema by tier

### Shared (both tiers)

| Table | Purpose |
|-------|---------|
| `Tenant` | Isolation boundary; `productKind`, `idePlan`, `usagePeriodStart` |
| `User` | Accounts; `passwordHash`, `emailVerifiedAt`, RBAC flags |

### IDE-only (primary use)

| Table | Wired? | Entry point |
|-------|--------|-------------|
| `LookupSession` | Yes | `lib/ide/lookup-repository.ts`, `lib/ide/actions.ts` |
| `UsageEvent` | Yes | `lib/ide/usage.ts` |
| `EmailVerificationToken` | Yes | `lib/auth/email-verification.ts` |
| `IdeBriefCache` | Yes | `lib/persistence/repositories/ide-brief-cache.ts` (platform-wide, no RLS) |
| `LookupCommunityRemark` | Yes | `lib/ide/community-remarks.ts` (platform-wide, no RLS) |

IDE signup also creates empty enterprise tables (indicators, cases, …) via `replaceTenantCore(empty)` — schema parity only; Lookup tenants do not use the enterprise UI.

**Lookup and enterprise are separate accounts.** A user with an IDE login who needs the full platform must enroll as a new enterprise customer (new tenant, new email or org provisioning) — there is no in-place upgrade path.

### Enterprise-only (primary use)

| Table | Hydrated? | Mutations synced? |
|-------|-----------|-------------------|
| `Indicator`, `Evidence` | Yes | Yes (`submit`, `promote`, `deprecate`, enrichment) |
| `Case` | Yes | Yes |
| `Integration` | Yes | Yes |
| `PlatformEvent`, `AuditEntry` | Yes | Yes |
| `ServicePrincipal`, `WebhookSubscription` | Yes | Yes |
| `SavedSearch`, `Watchlist` | Yes | Yes |
| `ThreatGroup`, `Source`, `IntelligenceRequirement` | Yes | Partial (IR, TG updates) |
| `Disposition` | Yes (read) | **Yes** (`recordDisposition` → `store-sync`) |
| `TenantAsset`, `Workspace`, `WorkspaceObservation` | Yes | Ingest paths |
| `Campaign`, `Vulnerability`, `IndicatorCveLink` | Yes | Seed / ingest |
| `PersonalApiKey` | No | Repo exists; not in `loadTenantCore` |
| `IntegrationSecret` | N/A | Vault column / Key Vault path |
| `IndicatorBriefCache` | N/A | Enterprise indicator brief (per-tenant) |

### Platform-wide (no tenant RLS)

| Table | Purpose |
|-------|---------|
| `VendorEnrichmentCache` | Shared vendor API pull cache |

---

## Account flows (wired)

### IDE individual

```
/signup → signUpIdeAccount()
  → enrollCustomer(seedMode: empty)
  → markTenantIdeAccount(tenantId, plan)   // productKind = analyst_ide
  → EmailVerificationToken + verify gate
/lookup/login → NextAuth credentials → session.productKind = analyst_ide
/lookup/* → ideEnsureBriefAction, lookup sessions, usage quotas
```

Requires `DATABASE_URL`. No in-memory fallback.

### Enterprise customer

```
/ops/customers/new → enrollCustomerAction()
  → enrollCustomer()
  → markTenantEnterpriseAccount()          // productKind = enterprise
  → replaceTenantCore(empty | demo)
/login → NextAuth → app/(app)/*
PersistenceHydrator → GET /api/persistence/tenant → loadTenantCore()
Mutations → lib/persistence/store-sync.ts → server actions
```

Team expansion today: permission toggles on existing users (`/profile/team/members`). New users via ops re-enroll, scripts, or SCIM (SCIM tenant pinning still partial).

### Individual plan upgrades (Lookup tiers)

```
/lookup/account → ideChangePlanAction(targetPlan)
  → validateIdePlanChange (any tier change except same plan)
  → Tenant.idePlan update
  → UsageEvent kind=plan_change (audit trail, direction upgrade|downgrade)
  → session.update() refreshes JWT idePlan
```

Billing is not wired — upgrades apply limits immediately for pre-launch testing.

---

## Environment wiring checklist

| Variable | IDE | Enterprise |
|----------|-----|------------|
| `DATABASE_URL` | Required | Required for persistence |
| `IDE_SIGNUP_ENABLED` / `SIGNUP_ENABLED` | Enables `/signup` | N/A (no self-service enterprise signup) |
| `OPS_CONSOLE_ENABLED` + `CUSTOMER_ENROLLMENT_UI` | N/A | Enables `/ops/customers` |
| `NEXTAUTH_URL` | Must match Lookup origin | Must match app origin |
| `AZURE_OPENAI_*` | Brief synthesis | Coach / brief on enterprise surfaces |

---

## Known gaps (prioritized)

| Priority | Gap | Status |
|----------|-----|--------|
| P1 | Disposition writes persisted | Wired in this pass |
| P1 | Ops list shows `productKind` (IDE vs enterprise) | Wired in this pass |
| P1 | Enterprise enroll explicitly sets `productKind` | Wired in this pass |
| P2 | SCIM targets enrolled tenant (not `defaultTenantId`) | Not started |
| P2 | Team invite / add user UI | Permissions only |
| P2 | `PersonalApiKey` in `loadTenantCore` | Not started |
| P3 | Per-customer `DATABASE_URL` router (tenant registry) | Documented in `tenant-isolation.md` |
| P3 | IdP config in Postgres | Zustand seed only |
| P3 | IDE plan changes / billing | ✅ Stripe checkout + Customer Portal + webhooks; plan-change + usage warning emails honor notification prefs |

Revisit quarterly or when shipping dedicated customer environments.
