#!/usr/bin/env bash
# Derive email From / contact addresses from NEXT_PUBLIC_BRAND_DOMAIN when unset.
# Sourced by azure-app-deploy.sh after the environment file is loaded.

apply_email_env_defaults() {
  local domain="${NEXT_PUBLIC_BRAND_DOMAIN:-intellescope.io}"
  local brand="${NEXT_PUBLIC_BRAND_NAME:-Intellescope}"

  export EMAIL_FROM="${EMAIL_FROM:-${brand} <noreply@${domain}>}"
  export EMAIL_NOTIFICATIONS_FROM="${EMAIL_NOTIFICATIONS_FROM:-${brand} <notifications@${domain}>}"
  export EMAIL_REPLY_TO="${EMAIL_REPLY_TO:-support@${domain}}"
  export BRAND_SUPPORT_EMAIL="${BRAND_SUPPORT_EMAIL:-support@${domain}}"
  export BRAND_DEMO_EMAIL="${BRAND_DEMO_EMAIL:-demo@${domain}}"
  export BRAND_ALERTS_EMAIL="${BRAND_ALERTS_EMAIL:-alerts@${domain}}"
}
