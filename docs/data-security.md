# Data security & legal posture

This document maps ThreatGrid’s **technical controls** to common industry frameworks and **US/EU legal expectations** for B2B SaaS handling organizational and limited personal data. It complements [tenant-isolation.md](./tenant-isolation.md) and [fedramp-security.md](./fedramp-security.md).

> **Not legal advice.** Pair this with counsel-reviewed privacy notices, DPAs, and subprocessors lists before selling to regulated customers.

---

## What data we process

| Category | Examples | Typical lawful basis (B2B) |
|----------|----------|----------------------------|
| **Account / workforce PII** | Email, name, job title, team | Contract; legitimate interest in secure access |
| **Security operations data** | IOCs, cases, audit entries, connector metadata | Contract; vital interest / legitimate interest in cyber defense |
| **Technical telemetry** | API key last-used IP, session JWT, rate-limit counters | Legitimate interest in security & abuse prevention |
| **Vendor enrichment** | Public threat intel pulled from VT/GreyNoise/etc. | Contract; generally not personal data |

ThreatGrid is **not** designed as a consumer app. GDPR/CCPA rights still apply to workforce users whose employers are controllers.

---

## Control matrix (industry standard)

| Control | Standard reference | Implementation | Production expectation |
|---------|-------------------|----------------|------------------------|
| Encryption in transit | SOC 2 CC6.7, GDPR Art. 32 | HTTPS, HSTS, `sslmode=require` on Postgres | `assertDatabaseUrlSecurity()` when `FEDRAMP_MODE` or `PRODUCTION_DATA_SECURITY=1` |
| Encryption at rest (secrets) | SOC 2 CC6.1 | AES-256-GCM (`SECRETS_ENCRYPTION_KEY`) or Azure Key Vault | Legacy inline secrets **blocked** in strict mode |
| Tenant isolation | SOC 2 CC6.3 | Postgres RLS + `withTenantContext()` | Deploy `20260627000001_rls_strict` |
| Authentication | NIST IA-2 | Microsoft Entra OIDC + optional MFA (Conditional Access) | `DEMO_LOGIN_ENABLED=0` |
| Authorization | RBAC | `lib/rbac.ts`, API scopes | Enforced on `/api/v1/*` |
| Session management | AC-12 | JWT maxAge, secure cookies | 8h default in FedRAMP mode |
| Audit accountability | AU-3 | `AuditEntry` + optional `sourceIp` | Ship to customer SIEM |
| API credentials | OWASP ASVS | Pepper + HMAC-SHA256 (`API_KEY_PEPPER`) | Rotate keys after enabling pepper |
| HTTP hardening | SC-23 | CSP, frame denial, COOP/CORP | All HTTPS responses |
| Rate limiting | SC-5 | Per-key & per-tenant caps | Upgrade to edge store for scale |
| Data subject access | GDPR Art. 15 | `GET /api/v1/users/me` | Session or API key |
| Erasure | GDPR Art. 17 | **Process** — contact tenant admin | Automated erasure on roadmap |

---

## Strict production mode

Enable when handling real customer data:

```bash
PRODUCTION_DATA_SECURITY=1   # or FEDRAMP_MODE=1
DEMO_LOGIN_ENABLED=0
AUTH_SECRET=...
DATABASE_URL=postgresql://...?sslmode=require
SECRETS_ENCRYPTION_KEY=...
API_KEY_PEPPER=...             # openssl rand -hex 32
ENTRA_TENANT_ID=...
ENTRA_CLIENT_ID=...
ENTRA_CLIENT_SECRET=...
```

### What strict mode enforces in code

1. **No `x-tip-user-id` header auth** — persistence hydration requires a signed session cookie.
2. **`/api/persistence/*` requires session** — no anonymous tenant snapshots.
3. **LLM brief endpoint** requires session when `DATABASE_URL` is set.
4. **No legacy plaintext integration secrets** — encrypted Postgres or Azure KV required.
5. **No browser localStorage for vendor credentials** in production persistence mode.
6. **App routes require session** when `AUTH_SECRET` is set (even before Entra is wired).

Demo at `threatgrid.app-demo.workers.dev` intentionally stays permissive for walkthroughs.

---

## GDPR / CCPA readiness

| Requirement | Status | Notes |
|-------------|--------|-------|
| Privacy notice & DPA | **Legal/product** | Not in repo — required before EU/CA sales |
| Lawful basis documentation | **Partial** | Returned in `GET /api/v1/users/me` export |
| Right of access (DSAR) | **Implemented** | `GET /api/v1/users/me` — profile + API key metadata; `/legal/privacy` |
| Terms & DPA acceptance | **Implemented** | `/legal/accept` records versioned consent + audit `legal.accept` |
| Right to erasure | **Manual** | Tenant admin + platform process; automate in P2 |
| Right to portability | **Partial** | User export endpoint; intel export via existing CSV/STIX |
| Breach notification | **Operational** | 72h GDPR — runbook outside code |
| Subprocessor list | **Operational** | Azure, Cloudflare, OpenAI, enrichment vendors |
| Cross-border transfers | **Architectural** | Per-tenant Azure region; document in DPA |
| Cookie consent | **N/A today** | Session cookie is strictly necessary for auth |

### Session cookies

NextAuth session cookies are **strictly necessary** for authentication (ePrivacy exemption for essential cookies). Document in privacy notice; no marketing/analytics cookies are set by the platform.

---

## SOC 2 Type II alignment

**Strengths today**

- Per-tenant data boundaries with RLS
- Append-oriented audit model
- Secrets vault abstraction with encryption
- RBAC on API and UI actions
- Input validation on indicator submission (`lib/validation.ts`)

**Gaps for audit**

| Gap | Remediation |
|-----|-------------|
| Audit rows mutable at DB layer | `REVOKE UPDATE/DELETE` + immutable log sink |
| In-process rate limits | Cloudflare Rate Limiting / Redis |
| Distributed login throttling | Entra lockout + app-level backoff |
| Centralized logging with redaction | Structured logs, no secrets in stdout |
| Change management evidence | CI/CD + signed deploys (operational) |
| Penetration test report | Annual 3rd party test |

---

## FedRAMP / government

See [fedramp-security.md](./fedramp-security.md). Code alignment ≠ ATO. Government deployments should use **Azure Government**, dedicated Postgres per agency, and `FEDRAMP_MODE=1`.

---

## Data retention

| Data | Default retention | Configuration |
|------|-------------------|---------------|
| Vendor enrichment cache | 7 days (TTL) | `VENDOR_CACHE_TTL_HOURS` |
| Indicator brief cache | 7 days | `IndicatorBriefCache.expiresAt` |
| Audit (mirrored) | Customer-defined | Audit destination `retentionDays` |
| Revoked API keys | Indefinite (metadata) | Future: purge job |
| User accounts | Until admin deletes | SCIM erasure P2 |

---

## Incident response (operational)

1. Revoke compromised API keys / rotate `AUTH_SECRET`, `SECRETS_ENCRYPTION_KEY`, `API_KEY_PEPPER`.
2. Force Entra session sign-out (revoke refresh tokens in IdP).
3. Review `AuditEntry` and mirrored SIEM for exfiltration scope.
4. Notify controllers (your customers) per DPA; they notify data subjects if required.

---

## API: personal data export

Authenticated users can export their own data:

```http
GET /api/v1/users/me
Authorization: Bearer pk_live_...
```

Or via an active browser session (NextAuth cookie).

Response includes profile fields and API key metadata — **never** secret values.

---

## Related files

| Area | Path |
|------|------|
| Production hardening | `lib/security/production-hardening.ts` |
| DB TLS validation | `lib/security/database-url.ts` |
| Secrets backend | `lib/secrets/factory.ts` |
| API key hashing | `lib/api/api-key-crypto.ts` |
| Middleware | `middleware.ts` |
| User export | `app/api/v1/users/me/route.ts` |
