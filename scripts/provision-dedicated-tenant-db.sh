#!/usr/bin/env bash
# Provision a dedicated Azure Postgres for one enterprise tenant (Path: dedicated deploy).
# Requires: az login, subscription set, and threatgrid resource group or override below.
#
# Usage:
#   ./scripts/provision-dedicated-tenant-db.sh contoso eastus2
#
# Then set Worker secrets:
#   TENANT_ISOLATION_MODE=dedicated
#   PERSISTENCE_TENANT_ID=tenant_contoso_prod
#   DATABASE_URL=<connection string printed below>

set -euo pipefail

SLUG="${1:?tenant slug, e.g. contoso}"
REGION="${2:-eastus2}"
RG="${AZURE_RESOURCE_GROUP:-ThreatGrid}"
SERVER="threatgrid-pg-${SLUG}"
DB="threat_intel"
ADMIN_USER="threatgrid_admin"

echo "Registering PostgreSQL provider (idempotent)..."
az provider register --namespace Microsoft.DBforPostgreSQL --wait >/dev/null 2>&1 || true

echo "Creating Flexible Server ${SERVER} in ${RG} (${REGION})..."
az postgres flexible-server create \
  --resource-group "$RG" \
  --name "$SERVER" \
  --location "$REGION" \
  --tier Burstable \
  --sku-name Standard_B1ms \
  --storage-size 32 \
  --version 16 \
  --admin-user "$ADMIN_USER" \
  --public-access 0.0.0.0 \
  --yes

echo "Creating database ${DB}..."
az postgres flexible-server db create \
  --resource-group "$RG" \
  --server-name "$SERVER" \
  --database-name "$DB"

HOST="${SERVER}.postgres.database.azure.com"
echo ""
echo "Dedicated tenant database ready."
echo "Set a strong password for ${ADMIN_USER} in Azure Portal if not captured above."
echo ""
echo "DATABASE_URL=postgresql://${ADMIN_USER}:PASSWORD@${HOST}:5432/${DB}?sslmode=require"
echo ""
echo "Next:"
echo "  DATABASE_URL=... npm run db:migrate:deploy"
echo "  DATABASE_URL=... npm run db:seed:empty"
echo "  npx wrangler secret put DATABASE_URL   # per-customer Worker"
