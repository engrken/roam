export const TERMS_VERSION = "2026-12-19-v3";
export const PRIVACY_VERSION = "2026-12-19-v3";

export function hasCurrentLegalAcceptance(acceptances: Array<{ termsVersion: string; privacyVersion: string }>) {
  return acceptances.some((item) => item.termsVersion === TERMS_VERSION && item.privacyVersion === PRIVACY_VERSION);
}
