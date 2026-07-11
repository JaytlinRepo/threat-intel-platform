#!/usr/bin/env bash
# Deploy / provision against the company Azure subscription (parallel stack).
# Does not touch personal Azure or live DNS.
#
# Usage:
#   ./scripts/company-azure.sh provision-db dev
#   ./scripts/company-azure.sh provision-db production
#   ./scripts/company-azure.sh deploy dev
#   ./scripts/company-azure.sh deploy production
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

COMPANY_SUB="${COMPANY_AZURE_SUBSCRIPTION_ID:-ce15b9d1-dc99-4c4c-aa69-10e1728d1f86}"
ACTION="${1:?action: provision-db | deploy}"
ENV_NAME="${2:?env: dev | production}"

az account set --subscription "$COMPANY_SUB"
ACTIVE="$(az account show --query id -o tsv)"
if [[ "$ACTIVE" != "$COMPANY_SUB" ]]; then
  echo "Failed to select company subscription $COMPANY_SUB (active=$ACTIVE)" >&2
  exit 1
fi

export COMPANY_STACK=1
export DEPLOY_ENV="$ENV_NAME"
# Prefer ACR Tasks on paid subs; set LOCAL_DOCKER_BUILD=1 to force local docker.
# export LOCAL_DOCKER_BUILD=1

case "$ACTION" in
  provision-db)
    ./scripts/provision-environment-db.sh
    ;;
  deploy)
    ./scripts/azure-app-deploy.sh
    ;;
  *)
    echo "Unknown action: $ACTION" >&2
    exit 1
    ;;
esac
