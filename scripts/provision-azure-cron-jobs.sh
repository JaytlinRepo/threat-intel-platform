#!/usr/bin/env bash
# Provision Azure Container Apps Jobs that POST to /api/cron/* on a schedule.
#
# Requires CRON_SECRET and NEXTAUTH_URL (or APP_CRON_BASE_URL) in the env file.
#
# Usage:
#   DEPLOY_ENV=production ./scripts/provision-azure-cron-jobs.sh
#   DEPLOY_ENV=dev ./scripts/provision-azure-cron-jobs.sh

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# shellcheck disable=SC1091
source "$ROOT/scripts/azure-env-config.sh"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE"
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

CRON_SECRET="${CRON_SECRET:-}"
BASE_URL="${APP_CRON_BASE_URL:-${NEXTAUTH_URL:-}}"
BASE_URL="${BASE_URL%/}"

if [[ -z "$CRON_SECRET" ]]; then
  echo "CRON_SECRET is required in $ENV_FILE"
  exit 1
fi
if [[ -z "$BASE_URL" ]]; then
  echo "NEXTAUTH_URL or APP_CRON_BASE_URL is required"
  exit 1
fi

RG="$AZURE_RESOURCE_GROUP"
CONTAINER_ENV="$AZURE_CONTAINER_ENV"
CURL_IMAGE="${CRON_CURL_IMAGE:-curlimages/curl:8.5.0}"

declare -a JOBS=(
  "intellescope-cron-connector-sync|0 * * * *|connector-sync"
  "intellescope-cron-platform-feeds|0 6 * * *|platform-feeds-sync"
  "intellescope-cron-vendor-flush|0 3 * * 0|vendor-cache-flush"
)

upsert_cron_job() {
  local job_name="$1"
  local cron_expr="$2"
  local job_slug="$3"
  local curl_cmd="curl -sf -X POST -H \"Authorization: Bearer \${CRON_SECRET}\" \"${BASE_URL}/api/cron/${job_slug}\""

  if az containerapp job show --name "$job_name" --resource-group "$RG" &>/dev/null; then
    echo "Updating job $job_name ($cron_expr → $job_slug)..."
    az containerapp job update --name "$job_name" --resource-group "$RG" \
      --cron-expression "$cron_expr" \
      --image "$CURL_IMAGE" \
      --replica-timeout 600 \
      --replica-retry-limit 2 \
      --parallelism 1 \
      --replica-completion-count 1 \
      --secrets "cron-secret=$CRON_SECRET" \
      --env-vars "CRON_SECRET=secretref:cron-secret" \
      --command "/bin/sh" \
      --args "-c" "$curl_cmd" \
      --output none
  else
    echo "Creating job $job_name ($cron_expr → $job_slug)..."
    az containerapp job create --name "$job_name" --resource-group "$RG" \
      --environment "$CONTAINER_ENV" \
      --trigger-type Schedule \
      --cron-expression "$cron_expr" \
      --image "$CURL_IMAGE" \
      --cpu 0.25 \
      --memory 0.5Gi \
      --replica-timeout 600 \
      --replica-retry-limit 2 \
      --parallelism 1 \
      --replica-completion-count 1 \
      --secrets "cron-secret=$CRON_SECRET" \
      --env-vars "CRON_SECRET=secretref:cron-secret" \
      --command "/bin/sh" \
      --args "-c" "$curl_cmd" \
      --output none
  fi
}

echo "── Cron jobs: $DEPLOY_ENV_NAME ──"
echo "  target: $BASE_URL"
echo "  env:    $CONTAINER_ENV"

for entry in "${JOBS[@]}"; do
  IFS='|' read -r job_name cron_expr job_slug <<< "$entry"
  upsert_cron_job "$job_name" "$cron_expr" "$job_slug"
done

echo ""
echo "Cron jobs provisioned. Manual test:"
echo "  curl -X POST -H \"Authorization: Bearer \$CRON_SECRET\" ${BASE_URL}/api/cron/vendor-cache-flush"
