const CONTROL_CHARACTER_PATTERN = /[\u0000-\u001f\u007f]/;
const SCHEME_PATTERN = /^[a-z][a-z\d+.-]*:/i;

export function isSafeRedirectPath(path: string): boolean {
  const candidate = path.trim();

  if (
    candidate.length === 0 ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    CONTROL_CHARACTER_PATTERN.test(candidate) ||
    SCHEME_PATTERN.test(candidate)
  ) {
    return false;
  }

  try {
    const decoded = decodeURIComponent(candidate);

    if (
      decoded.startsWith("//") ||
      decoded.includes("\\") ||
      CONTROL_CHARACTER_PATTERN.test(decoded)
    ) {
      return false;
    }

    const baseUrl = new URL("https://pokemon-go-manager.invalid");
    const parsedUrl = new URL(candidate, baseUrl);

    return parsedUrl.origin === baseUrl.origin;
  } catch {
    return false;
  }
}

export function getSafeRedirectPath(
  path: string | null | undefined,
  fallback = "/dashboard",
): string {
  return path && isSafeRedirectPath(path) ? path : fallback;
}
