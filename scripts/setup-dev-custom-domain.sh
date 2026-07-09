#!/usr/bin/env bash
# Bind dev.intellescope.io to the dev Container App and update Stripe webhook.
#
# Prerequisites (Namecheap Advanced DNS for intellescope.io):
#   CNAME  dev  ->  <dev-app-fqdn>
#   TXT    asuid.dev  ->  <verification-id>
#
# Optional — automate Namecheap DNS (API whitelist: https://www.namecheap.com/myaccount/tools/apiaccess/):
#   NAMECHEAP_API_USER  NAMECHEAP_API_KEY  NAMECHEAP_CLIENT_IP
#
# Usage:
#   ./scripts/setup-dev-custom-domain.sh
#   ./scripts/setup-dev-custom-domain.sh --wait   # poll until DNS resolves, then bind
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

DEPLOY_ENV=dev source scripts/azure-env-config.sh

APP="${AZURE_CONTAINER_APP}"
RG="${AZURE_RESOURCE_GROUP}"
ENV_NAME="${AZURE_CONTAINER_ENV}"
DOMAIN="${APP_CUSTOM_DOMAIN:-dev.intellescope.io}"

FQDN="$(az containerapp show --name "$APP" --resource-group "$RG" --query properties.configuration.ingress.fqdn -o tsv)"
VERIFICATION_ID="$(az containerapp env show --name "$ENV_NAME" --resource-group "$RG" --query properties.customDomainConfiguration.customDomainVerificationId -o tsv)"

echo "Dev Container App FQDN: $FQDN"
echo "Custom domain target:   https://$DOMAIN"
echo ""
echo "── Add at Namecheap (Advanced DNS → intellescope.io) ──"
echo "  CNAME  host: dev           →  $FQDN"
echo "  TXT    host: asuid.dev     →  $VERIFICATION_ID"
echo ""

if [[ -n "${NAMECHEAP_API_USER:-}" && -n "${NAMECHEAP_API_KEY:-}" && -n "${NAMECHEAP_CLIENT_IP:-}" ]]; then
  echo "Updating Namecheap DNS via API…"
  node scripts/namecheap-set-dev-dns.mjs \
    --cname-target "$FQDN" \
    --txt-value "$VERIFICATION_ID"
  echo ""
fi

WAIT=false
[[ "${1:-}" == "--wait" ]] && WAIT=true

if $WAIT; then
  echo "Waiting for $DOMAIN to resolve…"
  for _ in $(seq 1 60); do
    if dig +short "$DOMAIN" CNAME 2>/dev/null | grep -q azurecontainerapps.io; then
      echo "DNS propagated."
      break
    fi
    sleep 10
  done
fi

if ! dig +short "$DOMAIN" CNAME 2>/dev/null | grep -q azurecontainerapps.io; then
  echo "DNS not ready yet — add the records above, then re-run:"
  echo "  ./scripts/setup-dev-custom-domain.sh --wait"
  exit 1
fi

echo "Adding hostname to Container App…"
az containerapp hostname add --name "$APP" --resource-group "$RG" --hostname "$DOMAIN" 2>/dev/null || true

echo "Binding managed certificate (CNAME validation)…"
az containerapp hostname bind \
  --name "$APP" \
  --resource-group "$RG" \
  --hostname "$DOMAIN" \
  --environment "$ENV_NAME" \
  --validation-method CNAME \
  --output none

az containerapp update --name "$APP" --resource-group "$RG" \
  --set-env-vars "NEXTAUTH_URL=https://$DOMAIN" "NEXT_PUBLIC_BRAND_DOMAIN=$DOMAIN" \
  --output none

echo "Updating Stripe test webhook URL…"
node scripts/stripe-update-webhook-url.mjs "https://$DOMAIN/api/webhooks/stripe"

echo ""
echo "Done. Verify:"
echo "  curl -sI https://$DOMAIN/ | head -1"
echo "  https://$DOMAIN/signup"
