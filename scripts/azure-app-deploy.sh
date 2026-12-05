#!/usr/bin/env bash
# Build and deploy Intellescope to Azure Container Apps + ACR.
#
# Usage:
#   DEPLOY_ENV=dev ./scripts/azure-app-deploy.sh
#   DEPLOY_ENV=production ./scripts/azure-app-deploy.sh   # default
#
# Env files (first found wins per environment):
#   dev:         .env.dev.local  →  .env.local
#   production:  .env.production.local  →  .env.local
#
# See docs/environments.md for full reference.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# shellcheck disable=SC1091
source "$ROOT/scripts/azure-env-config.sh"

RG="$AZURE_RESOURCE_GROUP"
REGION="$AZURE_REGION"
ACR="$AZURE_ACR_NAME"
APP="$AZURE_CONTAINER_APP"
CONTAINER_ENV="$AZURE_CONTAINER_ENV"
IMAGE_NAME="$AZURE_IMAGE_NAME"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE"
  echo "Copy env/${DEPLOY_ENV_NAME}.env.example → $(basename "$ENV_FILE") and fill in secrets."
  exit 1
fi

# Production env files refuse to load without CONFIRM_PRODUCTION=I_UNDERSTAND
export ENV_FILE
export DEPLOY_ENV_NAME
set -a
# shellcheck disable=SC1090
if ! eval "$(node "$ROOT/scripts/load-env-file.mjs" "$ENV_FILE")"; then
  echo ""
  echo "Production deploy blocked. Example:"
  echo "  CONFIRM_PRODUCTION=I_UNDERSTAND ./scripts/company-azure.sh deploy production"
  exit 2
fi
set +a

if [[ "$DEPLOY_ENV_NAME" == "production" ]]; then
  if ! node "$ROOT/scripts/production-guards.mjs" assert-deploy; then
    exit 2
  fi
fi

# shellcheck disable=SC1091
source "$ROOT/scripts/email-env-defaults.sh"
apply_email_env_defaults

# shellcheck disable=SC1091
source "$ROOT/scripts/stripe-env-defaults.sh"
apply_stripe_env_defaults

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL is required in $ENV_FILE"
  exit 1
fi

if [[ -z "${AUTH_SECRET:-}" ]]; then
  AUTH_SECRET="$(openssl rand -hex 32)"
  echo "Generated AUTH_SECRET for $DEPLOY_ENV_NAME (add to $ENV_FILE to persist)."
fi

if [[ -z "${PERSISTENCE_API_SECRET:-}" ]]; then
  PERSISTENCE_API_SECRET="$(openssl rand -hex 32)"
  echo "Generated PERSISTENCE_API_SECRET for $DEPLOY_ENV_NAME."
fi

echo "── Deploy: $DEPLOY_ENV_NAME ──"
echo "  app:      $APP"
echo "  env:      $CONTAINER_ENV"
echo "  image:    $IMAGE_NAME:$IMAGE_TAG"
echo "  env file: $ENV_FILE"

az group create --name "$RG" --location "$REGION" --output none 2>/dev/null || true

if ! az acr show --name "$ACR" --resource-group "$RG" &>/dev/null; then
  echo "Creating ACR $ACR..."
  az acr create --name "$ACR" --resource-group "$RG" --sku Basic --admin-enabled true --output none
fi

ACR_LOGIN_SERVER="$(az acr show --name "$ACR" --resource-group "$RG" --query loginServer -o tsv)"
IMAGE="$ACR_LOGIN_SERVER/$IMAGE_NAME:$IMAGE_TAG"
ACR_USER="$(az acr credential show --name "$ACR" --query username -o tsv)"
ACR_PASS="$(az acr credential show --name "$ACR" --query 'passwords[0].value' -o tsv)"

# Free-trial / restricted subscriptions often block ACR Tasks — build locally and push.
# Container Apps requires linux/amd64 (local Mac builds are often arm64).
DOCKER_PLATFORM="${DOCKER_PLATFORM:-linux/amd64}"
if [[ "${SKIP_IMAGE_BUILD:-0}" == "1" ]]; then
  echo "Skipping image build (SKIP_IMAGE_BUILD=1) — using existing $IMAGE"
elif [[ "${LOCAL_DOCKER_BUILD:-0}" == "1" ]] || ! az acr task list --registry "$ACR" &>/dev/null; then
  echo "Building image locally (docker --platform $DOCKER_PLATFORM) and pushing to ACR..."
  echo "$ACR_PASS" | docker login "$ACR_LOGIN_SERVER" -u "$ACR_USER" --password-stdin >/dev/null
  docker build --platform "$DOCKER_PLATFORM" -t "$IMAGE" "$ROOT"
  docker push "$IMAGE"
else
  echo "Building image in ACR..."
  if ! az acr build --registry "$ACR" --image "$IMAGE_NAME:$IMAGE_TAG" "$ROOT" --output none; then
    echo "ACR Tasks unavailable — falling back to local docker build..."
    echo "$ACR_PASS" | docker login "$ACR_LOGIN_SERVER" -u "$ACR_USER" --password-stdin >/dev/null
    docker build --platform "$DOCKER_PLATFORM" -t "$IMAGE" "$ROOT"
    docker push "$IMAGE"
  fi
fi

if ! az containerapp env show --name "$CONTAINER_ENV" --resource-group "$RG" &>/dev/null; then
  echo "Creating Container Apps environment $CONTAINER_ENV..."
  az containerapp env create --name "$CONTAINER_ENV" --resource-group "$RG" --location "$REGION" --output none
fi

SECRET_ARGS=(
  "database-url=$DATABASE_URL"
  "auth-secret=$AUTH_SECRET"
  "persistence-api-secret=$PERSISTENCE_API_SECRET"
)
[[ -n "${CRON_SECRET:-}" ]] && SECRET_ARGS+=("cron-secret=$CRON_SECRET")
[[ -n "${SECRETS_ENCRYPTION_KEY:-}" ]] && SECRET_ARGS+=("secrets-encryption-key=$SECRETS_ENCRYPTION_KEY")
[[ -n "${ENTRA_TENANT_ID:-}" ]] && SECRET_ARGS+=("entra-tenant-id=$ENTRA_TENANT_ID")
[[ -n "${ENTRA_CLIENT_ID:-}" ]] && SECRET_ARGS+=("entra-client-id=$ENTRA_CLIENT_ID")
[[ -n "${ENTRA_CLIENT_SECRET:-}" ]] && SECRET_ARGS+=("entra-client-secret=$ENTRA_CLIENT_SECRET")
[[ -n "${GOOGLE_CLIENT_ID:-}" ]] && SECRET_ARGS+=("google-client-id=$GOOGLE_CLIENT_ID")
[[ -n "${GOOGLE_CLIENT_SECRET:-}" ]] && SECRET_ARGS+=("google-client-secret=$GOOGLE_CLIENT_SECRET")
[[ -n "${MICROSOFT_CLIENT_ID:-}" ]] && SECRET_ARGS+=("microsoft-client-id=$MICROSOFT_CLIENT_ID")
[[ -n "${MICROSOFT_CLIENT_SECRET:-}" ]] && SECRET_ARGS+=("microsoft-client-secret=$MICROSOFT_CLIENT_SECRET")
[[ -n "${AZURE_OPENAI_API_KEY:-}" ]] && SECRET_ARGS+=("azure-openai-api-key=$AZURE_OPENAI_API_KEY")
[[ -n "${RESEND_API_KEY:-}" ]] && SECRET_ARGS+=("resend-api-key=$RESEND_API_KEY")
[[ -n "${RESEND_WEBHOOK_SECRET:-}" ]] && SECRET_ARGS+=("resend-webhook-secret=$RESEND_WEBHOOK_SECRET")
[[ -n "${STRIPE_SECRET_KEY:-}" ]] && SECRET_ARGS+=("stripe-secret-key=$STRIPE_SECRET_KEY")
[[ -n "${STRIPE_WEBHOOK_SECRET:-}" ]] && SECRET_ARGS+=("stripe-webhook-secret=$STRIPE_WEBHOOK_SECRET")
[[ -n "${NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:-}" ]] && SECRET_ARGS+=("stripe-publishable-key=$NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY")
[[ -n "${TWILIO_AUTH_TOKEN:-}" ]] && SECRET_ARGS+=("twilio-auth-token=$TWILIO_AUTH_TOKEN")

while IFS=$'\t' read -r _int_var _int_secret; do
  _int_val="${!_int_var:-}"
  if [[ -n "$_int_val" ]]; then
    SECRET_ARGS+=("${_int_secret}=${_int_val}")
  fi
done < <(node "$ROOT/scripts/integration-secrets.mjs" list-deploy-pairs)

ENV_ARGS=(
  "NODE_ENV=production"
  "INTELLESCOPE_ENV=$INTELLESCOPE_ENV"
  "FEDRAMP_MODE=${FEDRAMP_MODE:-$FEDRAMP_MODE_DEFAULT}"
  "DEMO_LOGIN_ENABLED=${DEMO_LOGIN_ENABLED:-$DEMO_LOGIN_ENABLED_DEFAULT}"
  "DEMO_LOGIN_USER_FLAGS=${DEMO_LOGIN_USER_FLAGS:-0}"
  "NEXT_PUBLIC_DEMO_DATA=${NEXT_PUBLIC_DEMO_DATA:-$NEXT_PUBLIC_DEMO_DATA_DEFAULT}"
  "SIGNUP_ENABLED=${SIGNUP_ENABLED:-${SIGNUP_ENABLED_DEFAULT:-0}}"
  "IDE_SIGNUP_ENABLED=${IDE_SIGNUP_ENABLED:-${IDE_SIGNUP_ENABLED_DEFAULT:-0}}"
  "ENTERPRISE_APP_ENABLED=${ENTERPRISE_APP_ENABLED:-${ENTERPRISE_APP_ENABLED_DEFAULT:-0}}"
  "EMAIL_VERIFICATION_DEV_MODE=${EMAIL_VERIFICATION_DEV_MODE:-${EMAIL_VERIFICATION_DEV_MODE_DEFAULT:-0}}"
  "PHONE_VERIFICATION_DEV_MODE=${PHONE_VERIFICATION_DEV_MODE:-${PHONE_VERIFICATION_DEV_MODE_DEFAULT:-0}}"
  "PASSWORD_LOGIN_ENABLED=${PASSWORD_LOGIN_ENABLED:-1}"
  "IN_APP_MFA_ENABLED=${IN_APP_MFA_ENABLED:-0}"
  "PLATFORM_OPERATOR_ALLOW_DEMO=${PLATFORM_OPERATOR_ALLOW_DEMO:-${PLATFORM_OPERATOR_ALLOW_DEMO_DEFAULT:-0}}"
  "USE_PERSISTENCE=1"
  "NEXT_PUBLIC_USE_PERSISTENCE=1"
  "VENDOR_ENRICHMENT_CACHE=${VENDOR_ENRICHMENT_CACHE:-1}"
  "STRICT_TENANT_RLS=${STRICT_TENANT_RLS:-1}"
  "NEXT_PUBLIC_BRAND_NAME=${NEXT_PUBLIC_BRAND_NAME:-Intellescope}"
  "NEXT_PUBLIC_BRAND_DOMAIN=${NEXT_PUBLIC_BRAND_DOMAIN:-intellescope.io}"
)
[[ -n "${SECRETS_ENCRYPTION_KEY:-}" ]] && ENV_ARGS+=("SECRETS_ENCRYPTION_KEY=secretref:secrets-encryption-key")

while IFS=$'\t' read -r _int_var _int_secret; do
  _int_val="${!_int_var:-}"
  if [[ -n "$_int_val" ]]; then
    ENV_ARGS+=("${_int_var}=secretref:${_int_secret}")
  fi
done < <(node "$ROOT/scripts/integration-secrets.mjs" list-deploy-pairs)

[[ -n "${ENTRA_TENANT_ID:-}" ]] && ENV_ARGS+=("ENTRA_TENANT_ID=secretref:entra-tenant-id")
[[ -n "${ENTRA_CLIENT_ID:-}" ]] && ENV_ARGS+=("ENTRA_CLIENT_ID=secretref:entra-client-id")
[[ -n "${ENTRA_CLIENT_SECRET:-}" ]] && ENV_ARGS+=("ENTRA_CLIENT_SECRET=secretref:entra-client-secret")
[[ -n "${GOOGLE_CLIENT_ID:-}" ]] && ENV_ARGS+=("GOOGLE_CLIENT_ID=secretref:google-client-id")
[[ -n "${GOOGLE_CLIENT_SECRET:-}" ]] && ENV_ARGS+=("GOOGLE_CLIENT_SECRET=secretref:google-client-secret")
[[ -n "${MICROSOFT_CLIENT_ID:-}" ]] && ENV_ARGS+=("MICROSOFT_CLIENT_ID=secretref:microsoft-client-id")
[[ -n "${MICROSOFT_CLIENT_SECRET:-}" ]] && ENV_ARGS+=("MICROSOFT_CLIENT_SECRET=secretref:microsoft-client-secret")
[[ -n "${MICROSOFT_TENANT_ID:-}" ]] && ENV_ARGS+=("MICROSOFT_TENANT_ID=${MICROSOFT_TENANT_ID}")
[[ -n "${AZURE_OPENAI_API_KEY:-}" ]] && ENV_ARGS+=("AZURE_OPENAI_API_KEY=secretref:azure-openai-api-key")
[[ -n "${AZURE_OPENAI_ENDPOINT:-}" ]] && ENV_ARGS+=("AZURE_OPENAI_ENDPOINT=${AZURE_OPENAI_ENDPOINT}")
[[ -n "${AZURE_OPENAI_DEPLOYMENT:-}" ]] && ENV_ARGS+=("AZURE_OPENAI_DEPLOYMENT=${AZURE_OPENAI_DEPLOYMENT}")
[[ -n "${AZURE_OPENAI_DEPLOYMENT_SONNET:-}" ]] && ENV_ARGS+=("AZURE_OPENAI_DEPLOYMENT_SONNET=${AZURE_OPENAI_DEPLOYMENT_SONNET}")
[[ -n "${CRON_SECRET:-}" ]] && ENV_ARGS+=("CRON_SECRET=secretref:cron-secret")
[[ -n "${PLATFORM_OPERATOR_EMAILS:-}" ]] && ENV_ARGS+=("PLATFORM_OPERATOR_EMAILS=${PLATFORM_OPERATOR_EMAILS}")
[[ -n "${RESEND_API_KEY:-}" ]] && ENV_ARGS+=("RESEND_API_KEY=secretref:resend-api-key")
[[ -n "${RESEND_WEBHOOK_SECRET:-}" ]] && ENV_ARGS+=("RESEND_WEBHOOK_SECRET=secretref:resend-webhook-secret")
[[ -n "${STRIPE_MODE:-}" ]] && ENV_ARGS+=("STRIPE_MODE=${STRIPE_MODE}")
[[ -n "${STRIPE_SECRET_KEY:-}" ]] && ENV_ARGS+=("STRIPE_SECRET_KEY=secretref:stripe-secret-key")
[[ -n "${STRIPE_WEBHOOK_SECRET:-}" ]] && ENV_ARGS+=("STRIPE_WEBHOOK_SECRET=secretref:stripe-webhook-secret")
[[ -n "${NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:-}" ]] && ENV_ARGS+=("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=secretref:stripe-publishable-key")
[[ -n "${STRIPE_PRICE_ID_PRO_MONTHLY:-}" ]] && ENV_ARGS+=("STRIPE_PRICE_ID_PRO_MONTHLY=${STRIPE_PRICE_ID_PRO_MONTHLY}")
[[ -n "${STRIPE_PRICE_ID_PRO_ANNUAL:-}" ]] && ENV_ARGS+=("STRIPE_PRICE_ID_PRO_ANNUAL=${STRIPE_PRICE_ID_PRO_ANNUAL}")
[[ -n "${STRIPE_PRICE_ID_MAX_MONTHLY:-}" ]] && ENV_ARGS+=("STRIPE_PRICE_ID_MAX_MONTHLY=${STRIPE_PRICE_ID_MAX_MONTHLY}")
[[ -n "${STRIPE_PRICE_ID_MAX_ANNUAL:-}" ]] && ENV_ARGS+=("STRIPE_PRICE_ID_MAX_ANNUAL=${STRIPE_PRICE_ID_MAX_ANNUAL}")
[[ -n "${STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_MONTHLY:-}" ]] && ENV_ARGS+=("STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_MONTHLY=${STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_MONTHLY}")
[[ -n "${STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_ANNUAL:-}" ]] && ENV_ARGS+=("STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_ANNUAL=${STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_ANNUAL}")
[[ -n "${STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_MONTHLY:-}" ]] && ENV_ARGS+=("STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_MONTHLY=${STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_MONTHLY}")
[[ -n "${STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_ANNUAL:-}" ]] && ENV_ARGS+=("STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_ANNUAL=${STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_ANNUAL}")
[[ -n "${STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_SHARED:-}" ]] && ENV_ARGS+=("STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_SHARED=${STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_SHARED}")
[[ -n "${STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_BRIEF:-}" ]] && ENV_ARGS+=("STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_BRIEF=${STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_BRIEF}")
[[ -n "${STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_REPORT:-}" ]] && ENV_ARGS+=("STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_REPORT=${STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_REPORT}")
[[ -n "${STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_MANUAL_REFRESH:-}" ]] && ENV_ARGS+=("STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_MANUAL_REFRESH=${STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_MANUAL_REFRESH}")
[[ -n "${STRIPE_PORTAL_CONFIGURATION_ID_ENTERPRISE:-}" ]] && ENV_ARGS+=("STRIPE_PORTAL_CONFIGURATION_ID_ENTERPRISE=${STRIPE_PORTAL_CONFIGURATION_ID_ENTERPRISE}")
[[ -n "${TWILIO_ACCOUNT_SID:-}" ]] && ENV_ARGS+=("TWILIO_ACCOUNT_SID=${TWILIO_ACCOUNT_SID}")
[[ -n "${TWILIO_AUTH_TOKEN:-}" ]] && ENV_ARGS+=("TWILIO_AUTH_TOKEN=secretref:twilio-auth-token")
[[ -n "${TWILIO_PHONE_NUMBER:-}" ]] && ENV_ARGS+=("TWILIO_PHONE_NUMBER=${TWILIO_PHONE_NUMBER}")
ENV_ARGS+=("EMAIL_FROM=${EMAIL_FROM}")
ENV_ARGS+=("EMAIL_NOTIFICATIONS_FROM=${EMAIL_NOTIFICATIONS_FROM}")
ENV_ARGS+=("EMAIL_REPLY_TO=${EMAIL_REPLY_TO}")
ENV_ARGS+=("BRAND_SUPPORT_EMAIL=${BRAND_SUPPORT_EMAIL}")
ENV_ARGS+=("BRAND_DEMO_EMAIL=${BRAND_DEMO_EMAIL}")
ENV_ARGS+=("BRAND_ALERTS_EMAIL=${BRAND_ALERTS_EMAIL}")

REVISION_SUFFIX="${REVISION_SUFFIX:-${DEPLOY_ENV_NAME}-$(date +%m%d%H%M%S)}"
REVISION_SUFFIX="$(echo "$REVISION_SUFFIX" | tr "[:upper:]" "[:lower:]" | tr -cd "a-z0-9-" | cut -c1-32)"

if az containerapp show --name "$APP" --resource-group "$RG" &>/dev/null; then
  echo "Updating Container App $APP..."
  az containerapp secret set --name "$APP" --resource-group "$RG" \
    --secrets "${SECRET_ARGS[@]}" --output none
  az containerapp update --name "$APP" --resource-group "$RG" \
    --image "$IMAGE" \
    --revision-suffix "$REVISION_SUFFIX" \
    --min-replicas "$MIN_REPLICAS" \
    --max-replicas "$MAX_REPLICAS" \
    --set-env-vars \
      "${ENV_ARGS[@]}" \
      "DATABASE_URL=secretref:database-url" \
      "AUTH_SECRET=secretref:auth-secret" \
      "PERSISTENCE_API_SECRET=secretref:persistence-api-secret" \
    --output none
else
  echo "Creating Container App $APP..."
  az containerapp create \
    --name "$APP" \
    --resource-group "$RG" \
    --environment "$CONTAINER_ENV" \
    --image "$IMAGE" \
    --registry-server "$ACR_LOGIN_SERVER" \
    --registry-username "$ACR_USER" \
    --registry-password "$ACR_PASS" \
    --target-port 8080 \
    --ingress external \
    --min-replicas "$MIN_REPLICAS" \
    --max-replicas "$MAX_REPLICAS" \
    --cpu 1.0 \
    --memory 2.0Gi \
    --secrets "${SECRET_ARGS[@]}" \
    --env-vars \
      "${ENV_ARGS[@]}" \
      "DATABASE_URL=secretref:database-url" \
      "AUTH_SECRET=secretref:auth-secret" \
      "PERSISTENCE_API_SECRET=secretref:persistence-api-secret" \
    --output none
fi

FQDN="$(az containerapp show --name "$APP" --resource-group "$RG" --query properties.configuration.ingress.fqdn -o tsv)"
DEFAULT_URL="https://$FQDN"
PUBLIC_URL="${NEXTAUTH_URL:-$DEFAULT_URL}"

az containerapp update --name "$APP" --resource-group "$RG" \
  --set-env-vars "NEXTAUTH_URL=$PUBLIC_URL" \
  --output none

echo ""
echo "Deployed ($DEPLOY_ENV_NAME)."
echo "  Azure URL:    $DEFAULT_URL"
echo "  NEXTAUTH_URL: $PUBLIC_URL"
echo "  Image tag:    $IMAGE_TAG"
echo "  Revision:     $REVISION_SUFFIX"

if [[ -n "${APP_CUSTOM_DOMAIN:-}" ]]; then
  VERIFICATION_ID="$(az containerapp env show --name "$CONTAINER_ENV" --resource-group "$RG" --query properties.customDomainConfiguration.customDomainVerificationId -o tsv 2>/dev/null || echo "")"
  STATIC_IP="$(az containerapp env show --name "$CONTAINER_ENV" --resource-group "$RG" --query properties.staticIp -o tsv 2>/dev/null || echo "")"
  echo ""
  echo "── Custom domain: $APP_CUSTOM_DOMAIN ──"
  if [[ "$(echo "$APP_CUSTOM_DOMAIN" | tr -cd '.' | wc -c | tr -d ' ')" -gt 1 ]]; then
    echo "  CNAME  $APP_CUSTOM_DOMAIN  ->  $FQDN"
    [[ -n "$VERIFICATION_ID" ]] && echo "  TXT    asuid.$APP_CUSTOM_DOMAIN  ->  $VERIFICATION_ID"
  else
    [[ -n "$STATIC_IP" ]] && echo "  A      @  ->  $STATIC_IP"
    [[ -n "$VERIFICATION_ID" ]] && echo "  TXT    asuid  ->  $VERIFICATION_ID"
  fi
  echo ""
  echo "  az containerapp hostname add --name $APP --resource-group $RG --hostname $APP_CUSTOM_DOMAIN"
  echo "  az containerapp hostname bind --name $APP --resource-group $RG --hostname $APP_CUSTOM_DOMAIN --environment $CONTAINER_ENV --validation-method HTTP"
fi

echo "$DEFAULT_URL" > "/tmp/intellescope-${DEPLOY_ENV_NAME}-url.txt"
