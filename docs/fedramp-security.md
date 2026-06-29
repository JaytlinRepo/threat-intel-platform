# FedRAMP security posture

FedRAMP authorization is a **program outcome** (ATO on a specific system boundary), not a single feature flag. ThreatGrid can align engineering and operations with **FedRAMP Moderate** controls now, then complete formal authorization when you choose the production boundary (commercial Azure vs **Azure Government**, dedicated Postgres, app display name, MFA policy).

## What `FEDRAMP_MODE=1` enables in code

| Control area | NIST 800-53 (Moderate) | Behavior |
|--------------|------------------------|----------|
| Transport | SC-8 | `Strict-Transport-Security` on HTTPS responses |
| Headers | SC-23 | `X-Frame-Options`, `CSP`, `COOP`, `CORP`, `Permissions-Policy` |
| Session timeout | AC-12 | JWT `maxAge` defaults to **8 hours** (override with `SESSION_MAX_AGE_SECONDS`) |
| Demo / shared creds | IA-2, IA-5 | Demo persona login **disabled** |
| Identity | IA-2(1), IA-2(2) | **Microsoft Entra** required — MFA via Entra Conditional Access (configured in Azure portal, not in app code) |

Set on the Worker or `.env.local`:

```bash
FEDRAMP_MODE=1
DEMO_LOGIN_ENABLED=0
AUTH_SECRET=...                    # openssl rand -hex 32
ENTRA_TENANT_ID=...
ENTRA_CLIENT_ID=...
ENTRA_CLIENT_SECRET=...
NEXTAUTH_URL=https://your-app.example.gov
DATABASE_URL=postgresql://...?sslmode=require
SECRETS_ENCRYPTION_KEY=...         # AES-256-GCM for connector secrets at rest
STRICT_TENANT_RLS=1
CRON_SECRET=...                    # required for manual /api/cron/* triggers
```

## Already in the platform

| Area | Implementation |
|------|----------------|
| Tenant isolation | Postgres RLS + `withTenantContext()` — see [tenant-isolation.md](./tenant-isolation.md) |
| Secrets at rest | `SECRETS_ENCRYPTION_KEY` → AES-256-GCM (`lib/secrets/crypto.ts`) |
| Audit trail | `AuditEntry` + optional ship to customer SIEM / Log Analytics |
| API auth | Bearer tokens with RBAC scopes |
| Rate limiting | Per-tenant hydration/mutation caps |
| Cron hardening | `CRON_SECRET` bearer on manual job triggers |

## MFA / step-up (your “2-step auth” later)

Do **not** implement a second app-specific MFA screen for Entra users. Configure in **Microsoft Entra**:

1. **Conditional Access** — require MFA for this app registration (once display name is final).
2. **Authentication strength** — phishing-resistant methods (FIDO2 / Windows Hello) for Moderate/High.
3. **Session sign-in frequency** — re-auth after idle period (complements `SESSION_MAX_AGE_SECONDS`).

Register redirect URI after app name is decided:

- `{NEXTAUTH_URL}/api/auth/callback/azure-ad`

## Path to a real FedRAMP ATO

1. **Boundary** — Azure Government (FedRAMP High) or Moderate-authorized services only; avoid non-authorized shared SaaS in the data path.
2. **Dedicated tenant DB** — `TENANT_ISOLATION_MODE=dedicated` per agency customer ([tenant-isolation.md](./tenant-isolation.md)).
3. **SSP / POA&M** — map controls to evidence (this doc + tenant-isolation + deploy runbooks).
4. **3PAO assessment** — independent assessor; code flags alone do not grant ATO.
5. **Continuous monitoring** — log shipping to authorized SIEM, vulnerability scanning, access reviews.

## Commercial demo vs FedRAMP production

| | Demo (`threatgrid.app-demo.workers.dev`) | FedRAMP-oriented prod |
|--|------------------------------------------|------------------------|
| `FEDRAMP_MODE` | `0` | `1` |
| Demo login | allowed | **off** |
| Entra | optional | **required** |
| Cloudflare Workers | acceptable for prototype | evaluate Gov / dedicated boundary |
| Postgres | shared Azure demo | dedicated Azure Gov per customer |

The current demo Worker stays convenient for sales; flip `FEDRAMP_MODE` and Entra secrets when you deploy the authorized environment.
