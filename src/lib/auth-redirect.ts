/**
 * Accept only same-origin, root-relative destinations for post-auth redirects.
 * This prevents open redirects while preserving nested paths and query strings.
 */
export function getSafeRedirectPath(value: string | null | undefined, fallback = "/workspace"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f]/.test(value)) {
    return fallback;
  }

  try {
    const destination = new URL(value, "https://roam.invalid");
    if (destination.origin !== "https://roam.invalid") return fallback;
    return destination.pathname + destination.search + destination.hash;
  } catch {
    return fallback;
  }
}
