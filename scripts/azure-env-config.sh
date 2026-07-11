#!/usr/bin/env bash
# Resolve Azure resource names and defaults for dev vs production deploys.
# Sourced by azure-app-deploy.sh and provision-environment-db.sh.
#
# Usage:
#   DEPLOY_ENV=dev source scripts/azure-env-config.sh
#   DEPLOY_ENV=production source scripts/azure-env-config.sh

_resolve_env_file() {
  local preferred="$1"
  local fallback="$2"
  if [[ -f "$preferred" ]]; then
    echo "$preferred"
  elif [[ -f "$fallback" ]]; then
    echo "$fallback"
  else
    echo "$preferred"
  fi
}

DEPLOY_ENV="${DEPLOY_ENV:-production}"
# COMPANY_STACK=1 → parallel Intellescope resources in the company Azure subscription
# (unique ACR/Postgres names; company env files; no custom-domain cutover).
COMPANY_STACK="${COMPANY_STACK:-0}"

case "$DEPLOY_ENV" in
  dev|development)
    DEPLOY_ENV_NAME="dev"
    AZURE_RESOURCE_GROUP="${AZURE_RESOURCE_GROUP:-Intellescope}"
    AZURE_REGION="${AZURE_REGION:-eastus2}"
    AZURE_ACR_NAME="${AZURE_ACR_NAME:-intellescopeacr}"
    AZURE_CONTAINER_APP="${AZURE_CONTAINER_APP:-intellescope-app-dev}"
    AZURE_CONTAINER_ENV="${AZURE_CONTAINER_ENV:-intellescope-dev-env}"
    AZURE_POSTGRES_SERVER="${AZURE_POSTGRES_SERVER:-intellescope-pg-dev}"
    AZURE_IMAGE_NAME="${AZURE_IMAGE_NAME:-intellescope-app}"
    IMAGE_TAG="${IMAGE_TAG:-dev}"
    APP_CUSTOM_DOMAIN="${APP_CUSTOM_DOMAIN:-dev.intellescope.io}"
    NEXTAUTH_URL="${NEXTAUTH_URL:-https://dev.intellescope.io}"
    INTELLESCOPE_ENV="${INTELLESCOPE_ENV:-development}"
    MIN_REPLICAS="${MIN_REPLICAS:-0}"
    MAX_REPLICAS="${MAX_REPLICAS:-1}"
    DEMO_LOGIN_ENABLED_DEFAULT="${DEMO_LOGIN_ENABLED_DEFAULT:-1}"
    NEXT_PUBLIC_DEMO_DATA_DEFAULT="${NEXT_PUBLIC_DEMO_DATA_DEFAULT:-1}"
    FEDRAMP_MODE_DEFAULT="${FEDRAMP_MODE_DEFAULT:-0}"
    SIGNUP_ENABLED_DEFAULT="${SIGNUP_ENABLED_DEFAULT:-1}"
    IDE_SIGNUP_ENABLED_DEFAULT="${IDE_SIGNUP_ENABLED_DEFAULT:-1}"
    ENTERPRISE_APP_ENABLED_DEFAULT="${ENTERPRISE_APP_ENABLED_DEFAULT:-1}"
    EMAIL_VERIFICATION_DEV_MODE_DEFAULT="${EMAIL_VERIFICATION_DEV_MODE_DEFAULT:-1}"
    PHONE_VERIFICATION_DEV_MODE_DEFAULT="${PHONE_VERIFICATION_DEV_MODE_DEFAULT:-1}"
    ENV_FILE="$(_resolve_env_file ".env.dev.local" ".env.local")"
    ;;
  production|prod)
    DEPLOY_ENV_NAME="production"
    AZURE_RESOURCE_GROUP="${AZURE_RESOURCE_GROUP:-Intellescope}"
    AZURE_REGION="${AZURE_REGION:-eastus2}"
    AZURE_ACR_NAME="${AZURE_ACR_NAME:-intellescopeacr}"
    AZURE_CONTAINER_APP="${AZURE_CONTAINER_APP:-intellescope-app}"
    AZURE_CONTAINER_ENV="${AZURE_CONTAINER_ENV:-intellescope-env}"
    AZURE_POSTGRES_SERVER="${AZURE_POSTGRES_SERVER:-intellescope-pg-platform}"
    AZURE_IMAGE_NAME="${AZURE_IMAGE_NAME:-intellescope-app}"
    IMAGE_TAG="${IMAGE_TAG:-production}"
    APP_CUSTOM_DOMAIN="${APP_CUSTOM_DOMAIN:-intellescope.io}"
    NEXTAUTH_URL="${NEXTAUTH_URL:-https://intellescope.io}"
    INTELLESCOPE_ENV="${INTELLESCOPE_ENV:-production}"
    MIN_REPLICAS="${MIN_REPLICAS:-1}"
    MAX_REPLICAS="${MAX_REPLICAS:-2}"
    DEMO_LOGIN_ENABLED_DEFAULT="${DEMO_LOGIN_ENABLED_DEFAULT:-0}"
    NEXT_PUBLIC_DEMO_DATA_DEFAULT="${NEXT_PUBLIC_DEMO_DATA_DEFAULT:-0}"
    FEDRAMP_MODE_DEFAULT="${FEDRAMP_MODE_DEFAULT:-0}"
    SIGNUP_ENABLED_DEFAULT="${SIGNUP_ENABLED_DEFAULT:-0}"
    IDE_SIGNUP_ENABLED_DEFAULT="${IDE_SIGNUP_ENABLED_DEFAULT:-1}"
    ENTERPRISE_APP_ENABLED_DEFAULT="${ENTERPRISE_APP_ENABLED_DEFAULT:-0}"
    PLATFORM_OPERATOR_ALLOW_DEMO_DEFAULT="${PLATFORM_OPERATOR_ALLOW_DEMO_DEFAULT:-0}"
    EMAIL_VERIFICATION_DEV_MODE_DEFAULT="${EMAIL_VERIFICATION_DEV_MODE_DEFAULT:-0}"
    PHONE_VERIFICATION_DEV_MODE_DEFAULT="${PHONE_VERIFICATION_DEV_MODE_DEFAULT:-0}"
    ENV_FILE="$(_resolve_env_file ".env.production.local" ".env.local")"
    ;;
  *)
    echo "Unknown DEPLOY_ENV=$DEPLOY_ENV (use dev or production)" >&2
    return 1 2>/dev/null || exit 1
    ;;
esac

if [[ "$COMPANY_STACK" == "1" ]]; then
  AZURE_ACR_NAME="${AZURE_ACR_NAME_OVERRIDE:-intellescopeioacr}"
  # Postgres stayed in Central US (eastus2 was blocked at create time on free trial).
  AZURE_POSTGRES_LOCATION="${AZURE_POSTGRES_LOCATION:-centralus}"
  if [[ "$DEPLOY_ENV_NAME" == "dev" ]]; then
    AZURE_CONTAINER_ENV="${AZURE_CONTAINER_ENV_OVERRIDE:-intellescope-dev-env}"
    AZURE_POSTGRES_SERVER="${AZURE_POSTGRES_SERVER_OVERRIDE:-intellescope-pg-io-dev}"
    ENV_FILE="$(_resolve_env_file ".env.company.dev.local" "$ENV_FILE")"
  else
    AZURE_CONTAINER_ENV="${AZURE_CONTAINER_ENV_OVERRIDE:-intellescope-env}"
    AZURE_POSTGRES_SERVER="${AZURE_POSTGRES_SERVER_OVERRIDE:-intellescope-pg-io-platform}"
    ENV_FILE="$(_resolve_env_file ".env.company.production.local" "$ENV_FILE")"
  fi
  # Parallel stack — do not bind personal custom domains.
  APP_CUSTOM_DOMAIN=""
  # Prefer FQDN from deploy unless company env file sets NEXTAUTH_URL explicitly after first deploy.
  if [[ -z "${NEXTAUTH_URL_OVERRIDE:-}" ]]; then
    NEXTAUTH_URL=""
  else
    NEXTAUTH_URL="$NEXTAUTH_URL_OVERRIDE"
  fi
fi
