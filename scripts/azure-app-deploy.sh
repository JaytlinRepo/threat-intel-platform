#!/usr/bin/env bash
# Build and deploy ThreatGrid API tier to Azure Container Apps + ACR.
# Requires: az login, Docker, .env.local with DATABASE_URL and AUTH_SECRET.
#
# Usage:
#   ./scripts/azure-app-deploy.sh
#
# Optional env:
#   AZURE_RESOURCE_GROUP=ThreatGrid
#   AZURE_REGION=eastus2
#   AZURE_ACR_NAME=threatgridacr
#   AZURE_CONTAINER_APP=threatgrid-api

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

RG="${AZURE_RESOURCE_GROUP:-ThreatGrid}"
REGION="${AZURE_REGION:-eastus2}"
ACR="${AZURE_ACR_NAME:-threatgridacr}"
APP="${AZURE_CONTAINER_APP:-threatgrid-api}"
ENV_FILE="${ENV_FILE:-.env.local}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE — copy .env.example and set DATABASE_URL, AUTH_SECRET, etc."
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL is required in $ENV_FILE"
  exit 1
fi

echo "Ensuring resource group $RG in $REGION..."
az group create --name "$RG" --location "$REGION" --output none 2>/dev/null || true

echo "Ensuring ACR $ACR..."
if ! az acr show --name "$ACR" --resource-group "$RG" &>/dev/null; then
  az acr create --name "$ACR" --resource-group "$RG" --sku Basic --admin-enabled true --output none
fi

ACR_LOGIN_SERVER="$(az acr show --name "$ACR" --resource-group "$RG" --query loginServer -o tsv)"
IMAGE="$ACR_LOGIN_SERVER/threatgrid-api:latest"

echo "Building Docker image in Azure Container Registry (no local Docker required)..."
az acr build --registry "$ACR" --image threatgrid-api:latest "$ROOT" --output none

echo "Ensuring Container Apps environment..."
if ! az containerapp env show --name threatgrid-env --resource-group "$RG" &>/dev/null; then
  az containerapp env create --name threatgrid-env --resource-group "$RG" --location "$REGION" --output none
fi

ENV_ID="$(az containerapp env show --name threatgrid-env --resource-group "$RG" --query id -o tsv)"
ACR_USER="$(az acr credential show --name "$ACR" --query username -o tsv)"
ACR_PASS="$(az acr credential show --name "$ACR" --query 'passwords[0].value' -o tsv)"

SECRET_ARGS=(
  "database-url=$DATABASE_URL"
)
[[ -n "${AUTH_SECRET:-}" ]] && SECRET_ARGS+=("auth-secret=$AUTH_SECRET")
[[ -n "${PERSISTENCE_API_SECRET:-}" ]] && SECRET_ARGS+=("persistence-api-secret=$PERSISTENCE_API_SECRET")
[[ -n "${SECRETS_ENCRYPTION_KEY:-}" ]] && SECRET_ARGS+=("secrets-encryption-key=$SECRETS_ENCRYPTION_KEY")
[[ -n "${ENTRA_TENANT_ID:-}" ]] && SECRET_ARGS+=("entra-tenant-id=$ENTRA_TENANT_ID")
[[ -n "${ENTRA_CLIENT_ID:-}" ]] && SECRET_ARGS+=("entra-client-id=$ENTRA_CLIENT_ID")
[[ -n "${ENTRA_CLIENT_SECRET:-}" ]] && SECRET_ARGS+=("entra-client-secret=$ENTRA_CLIENT_SECRET")

ENV_ARGS=(
  "NODE_ENV=production"
  "FEDRAMP_MODE=${FEDRAMP_MODE:-0}"
  "DEMO_LOGIN_ENABLED=${DEMO_LOGIN_ENABLED:-1}"
  "NEXT_PUBLIC_DEMO_DATA=${NEXT_PUBLIC_DEMO_DATA:-1}"
)

if az containerapp show --name "$APP" --resource-group "$RG" &>/dev/null; then
  echo "Updating Container App $APP..."
  az containerapp secret set --name "$APP" --resource-group "$RG" \
    "${SECRET_ARGS[@]/#/--secrets }" --output none
  az containerapp update --name "$APP" --resource-group "$RG" \
    --image "$IMAGE" \
    --set-env-vars "${ENV_ARGS[@]}" \
    --output none
else
  echo "Creating Container App $APP..."
  az containerapp create \
    --name "$APP" \
    --resource-group "$RG" \
    --environment threatgrid-env \
    --image "$IMAGE" \
    --registry-server "$ACR_LOGIN_SERVER" \
    --registry-username "$ACR_USER" \
    --registry-password "$ACR_PASS" \
    --target-port 8080 \
    --ingress external \
    --min-replicas 1 \
    --max-replicas 2 \
    --cpu 1.0 \
    --memory 2.0Gi \
    --secrets "${SECRET_ARGS[@]}" \
    --env-vars \
      "${ENV_ARGS[@]}" \
      "DATABASE_URL=secretref:database-url" \
      "AUTH_SECRET=secretref:auth-secret" \
    --output none
fi

FQDN="$(az containerapp show --name "$APP" --resource-group "$RG" --query properties.configuration.ingress.fqdn -o tsv)"
echo ""
echo "API tier deployed: https://$FQDN"
echo ""
echo "Next steps:"
echo "  1. Set NEXTAUTH_URL=https://$FQDN on the Container App"
echo "  2. npx wrangler secret put PERSISTENCE_API_URL  # https://$FQDN"
echo "  3. npx wrangler secret put PERSISTENCE_API_SECRET"
echo "  4. npm run cf:deploy"
