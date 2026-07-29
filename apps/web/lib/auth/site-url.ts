export function getSiteUrl(): string {
  const configuredUrl =
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  try {
    const url = new URL(configuredUrl);
    return url.origin;
  } catch {
    return "http://localhost:3000";
  }
}
