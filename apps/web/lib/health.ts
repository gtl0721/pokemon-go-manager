export function getWebHealth() {
  return {
    status: "ok" as const,
    service: "web" as const,
  };
}
