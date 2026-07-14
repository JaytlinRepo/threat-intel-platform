#!/usr/bin/env bash
# Resolve Stripe credentials for Azure deploy (mirrors lib/stripe/env.ts).
# Prefers STRIPE_*_TEST / STRIPE_*_LIVE, then falls back to unsuffixed names.
# Exports the unsuffixed names azure-app-deploy.sh ships to Container Apps,
# plus STRIPE_MODE so the running app selects the same set.
#
# Sourced by azure-app-deploy.sh after the environment file is loaded.

_stripe_pick_mode_or_unsuffixed() {
  local base="$1"
  local suffix="$2"
  local mode_name="${base}_${suffix}"
  local mode_val="${!mode_name:-}"
  local unsuffixed="${!base:-}"
  if [[ -n "$mode_val" ]]; then
    printf '%s' "$mode_val"
  else
    printf '%s' "$unsuffixed"
  fi
}

apply_stripe_env_defaults() {
  local mode explicit suffix
  explicit="$(echo "${STRIPE_MODE:-}" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')"
  if [[ "$explicit" == "live" || "$explicit" == "test" ]]; then
    mode="$explicit"
  elif [[ "$(echo "${INTELLESCOPE_ENV:-}" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')" == "production" ]]; then
    mode="live"
  else
    mode="test"
  fi

  if [[ "$mode" == "live" ]]; then
    suffix="LIVE"
  else
    suffix="TEST"
  fi

  local pk_mode_name="NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY_${suffix}"
  local pk_alias_name="STRIPE_PUBLISHABLE_KEY_${suffix}"
  local publishable="${!pk_mode_name:-}"
  if [[ -z "$publishable" ]]; then
    publishable="${!pk_alias_name:-}"
  fi
  if [[ -z "$publishable" ]]; then
    publishable="${NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:-}"
  fi
  if [[ -z "$publishable" ]]; then
    publishable="${STRIPE_PUBLISHABLE_KEY:-}"
  fi

  export STRIPE_MODE="$mode"
  export STRIPE_SECRET_KEY="$(_stripe_pick_mode_or_unsuffixed STRIPE_SECRET_KEY "$suffix")"
  export STRIPE_WEBHOOK_SECRET="$(_stripe_pick_mode_or_unsuffixed STRIPE_WEBHOOK_SECRET "$suffix")"
  export NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY="$publishable"
  export STRIPE_PRICE_ID_PRO_MONTHLY="$(_stripe_pick_mode_or_unsuffixed STRIPE_PRICE_ID_PRO_MONTHLY "$suffix")"
  export STRIPE_PRICE_ID_PRO_ANNUAL="$(_stripe_pick_mode_or_unsuffixed STRIPE_PRICE_ID_PRO_ANNUAL "$suffix")"
  export STRIPE_PRICE_ID_MAX_MONTHLY="$(_stripe_pick_mode_or_unsuffixed STRIPE_PRICE_ID_MAX_MONTHLY "$suffix")"
  export STRIPE_PRICE_ID_MAX_ANNUAL="$(_stripe_pick_mode_or_unsuffixed STRIPE_PRICE_ID_MAX_ANNUAL "$suffix")"
  export STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_MONTHLY="$(_stripe_pick_mode_or_unsuffixed STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_MONTHLY "$suffix")"
  export STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_ANNUAL="$(_stripe_pick_mode_or_unsuffixed STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_ANNUAL "$suffix")"
  export STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_MONTHLY="$(_stripe_pick_mode_or_unsuffixed STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_MONTHLY "$suffix")"
  export STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_ANNUAL="$(_stripe_pick_mode_or_unsuffixed STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_ANNUAL "$suffix")"
  export STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_SHARED="$(_stripe_pick_mode_or_unsuffixed STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_SHARED "$suffix")"
  export STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_BRIEF="$(_stripe_pick_mode_or_unsuffixed STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_BRIEF "$suffix")"
  export STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_REPORT="$(_stripe_pick_mode_or_unsuffixed STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_REPORT "$suffix")"
  export STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_MANUAL_REFRESH="$(_stripe_pick_mode_or_unsuffixed STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_MANUAL_REFRESH "$suffix")"
  export STRIPE_PORTAL_CONFIGURATION_ID_ENTERPRISE="$(_stripe_pick_mode_or_unsuffixed STRIPE_PORTAL_CONFIGURATION_ID_ENTERPRISE "$suffix")"

  if [[ -n "${STRIPE_SECRET_KEY}" ]]; then
    local key_kind="unknown"
    case "${STRIPE_SECRET_KEY}" in
      sk_live_*) key_kind="live" ;;
      sk_test_*) key_kind="test" ;;
    esac
    echo "  stripe:   mode=$mode key=$key_kind"
    if [[ "$mode" == "live" && "$key_kind" == "test" ]]; then
      echo "ERROR: STRIPE_MODE=live but resolved secret is sk_test_*. Check STRIPE_SECRET_KEY_LIVE." >&2
      return 1
    fi
    if [[ "$mode" == "test" && "$key_kind" == "live" ]]; then
      echo "ERROR: STRIPE_MODE=test but resolved secret is sk_live_*. Check STRIPE_SECRET_KEY_TEST." >&2
      return 1
    fi
    if [[ -z "${STRIPE_PRICE_ID_PRO_MONTHLY}" || -z "${STRIPE_PRICE_ID_MAX_MONTHLY}" ]]; then
      echo "WARNING: Stripe secret set but Pro/Max monthly price IDs missing for mode=$mode." >&2
    fi
    if [[ -z "${NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY}" ]]; then
      echo "WARNING: Stripe secret set but publishable key missing for mode=$mode." >&2
    fi
  else
    echo "  stripe:   not configured (no secret for mode=$mode)"
  fi
}
