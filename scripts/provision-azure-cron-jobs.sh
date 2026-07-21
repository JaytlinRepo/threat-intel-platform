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
eval "$(node "$ROOT/scripts/load-env-file.mjs" "$ENV_FILE")"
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
ENV_ID="$(az containerapp env show --name "$CONTAINER_ENV" --resource-group "$RG" --query id -o tsv)"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

declare -a JOBS=(
  "intellescope-cron-connector-sync|0 * * * *|connector-sync"
  "intellescope-cron-platform-feeds|0 6 * * *|platform-feeds-sync"
  "intellescope-cron-vendor-flush|0 3 * * 0|vendor-cache-flush"
  "intellescope-cron-pending-enrich|*/15 * * * *|pending-indicator-enrichment"
)

write_job_yaml() {
  local job_name="$1"
  local cron_expr="$2"
  local job_slug="$3"
  local yaml_file="$TMP_DIR/${job_name}.yaml"
  local target_url="${BASE_URL}/api/cron/${job_slug}"

  cat > "$yaml_file" <<EOF
type: Microsoft.App/jobs
properties:
  environmentId: ${ENV_ID}
  configuration:
    triggerType: Schedule
    replicaTimeout: 600
    replicaRetryLimit: 2
    scheduleTriggerConfig:
      cronExpression: "${cron_expr}"
      parallelism: 1
      replicaCompletionCount: 1
    secrets:
      - name: cron-secret
        value: "${CRON_SECRET}"
  template:
    containers:
      - name: cron
        image: ${CURL_IMAGE}
        command:
          - /bin/sh
        args:
          - -c
          - curl -sf -X POST -H "Authorization: Bearer \${CRON_SECRET}" "${target_url}"
        env:
          - name: CRON_SECRET
            secretRef: cron-secret
        resources:
          cpu: 0.25
          memory: 0.5Gi
EOF
  echo "$yaml_file"
}

upsert_cron_job() {
  local job_name="$1"
  local cron_expr="$2"
  local job_slug="$3"
  local yaml_file
  yaml_file="$(write_job_yaml "$job_name" "$cron_expr" "$job_slug")"

  if az containerapp job show --name "$job_name" --resource-group "$RG" &>/dev/null; then
    echo "Updating job $job_name ($cron_expr → $job_slug)..."
    az containerapp job update --name "$job_name" --resource-group "$RG" --yaml "$yaml_file" --output none
  else
    echo "Creating job $job_name ($cron_expr → $job_slug)..."
    az containerapp job create --name "$job_name" --resource-group "$RG" --yaml "$yaml_file" --output none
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
