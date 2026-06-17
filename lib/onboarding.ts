// First-run onboarding — client-only flags until persistence lands in Phase B.

const ONBOARDING_COMPLETE_KEY = "tip:onboarding:complete";
const ONBOARDING_BANNER_KEY = "tip:onboarding:banner-dismissed";

export function isOnboardingComplete(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(ONBOARDING_COMPLETE_KEY) === "1";
}

export function markOnboardingComplete(): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ONBOARDING_COMPLETE_KEY, "1");
}

export function isOnboardingBannerDismissed(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(ONBOARDING_BANNER_KEY) === "1";
}

export function dismissOnboardingBanner(): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ONBOARDING_BANNER_KEY, "1");
}

export function needsFirstIntegration(
  indicatorCount: number,
  connectedIntegrationCount: number
): boolean {
  return indicatorCount === 0 && connectedIntegrationCount === 0;
}
