#!/usr/bin/env bash
# Provision Azure Postgres for a deploy environment (dev or production).
#
# Usage:
#   DEPLOY_ENV=dev ./scripts/provision-environment-db.sh
#   DEPLOY_ENV=production ./scripts/provision-environment-db.sh
#
# Prints DATABASE_URL and writes password to /tmp/intellescope-pg-${DEPLOY_ENV_NAME}-pass.txt

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# shellcheck disable=SC1091
source "$ROOT/scripts/azure-env-config.sh"

MYIP="$(curl -s https://api.ipify.org)"
PGPASS="${AZURE_POSTGRES_PASSWORD:-Ax$(openssl rand -hex 20)Z9}"
ADMIN_USER="intellescope_admin"
DB="threat_intel"
SERVER="$AZURE_POSTGRES_SERVER"

echo "$PGPASS" > "/tmp/intellescope-pg-${DEPLOY_ENV_NAME}-pass.txt"

PG_LOCATION="${AZURE_POSTGRES_LOCATION:-$AZURE_REGION}"

echo "── Provision Postgres: $DEPLOY_ENV_NAME ──"
echo "  server: $SERVER"
echo "  region: $PG_LOCATION"
echo "  rg:     $AZURE_RESOURCE_GROUP"

az provider register --namespace Microsoft.DBforPostgreSQL --wait >/dev/null 2>&1 || true

if az postgres flexible-server show --name "$SERVER" --resource-group "$AZURE_RESOURCE_GROUP" &>/dev/null; then
  echo "Server $SERVER already exists — skipping create."
else
  echo "Creating Flexible Server $SERVER..."
  az postgres flexible-server create \
    --resource-group "$AZURE_RESOURCE_GROUP" \
    --name "$SERVER" \
    --location "$PG_LOCATION" \
    --tier Burstable \
    --sku-name Standard_B1ms \
    --storage-size 32 \
    --version 16 \
    --admin-user "$ADMIN_USER" \
    --admin-password "$PGPASS" \
    --public-access "$MYIP" \
    --yes --output none
fi

az postgres flexible-server firewall-rule create \
  --resource-group "$AZURE_RESOURCE_GROUP" \
  --server-name "$SERVER" \
  --name AllowAzureServices \
  --start-ip-address 0.0.0.0 \
  --end-ip-address 0.0.0.0 \
  --output none 2>/dev/null || true

az postgres flexible-server firewall-rule create \
  --resource-group "$AZURE_RESOURCE_GROUP" \
  --server-name "$SERVER" \
  --name "DevMachine_${MYIP//./_}" \
  --start-ip-address "$MYIP" \
  --end-ip-address "$MYIP" \
  --output none 2>/dev/null || true

az postgres flexible-server db create \
  --resource-group "$AZURE_RESOURCE_GROUP" \
  --server-name "$SERVER" \
  --database-name "$DB" \
  --output none 2>/dev/null || true

HOST="${SERVER}.postgres.database.azure.com"
DATABASE_URL="postgresql://${ADMIN_USER}:${PGPASS}@${HOST}:5432/${DB}?sslmode=require"

echo ""
echo "DATABASE_URL=$DATABASE_URL"
echo ""
echo "Add to $(basename "$ENV_FILE") then run:"
echo "  DEPLOY_ENV=$DEPLOY_ENV_NAME DATABASE_URL=\"...\" npm run db:provision:azure"
