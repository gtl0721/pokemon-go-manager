export type HealthStatus = "ok" | "degraded";

export interface ServiceHealth {
  status: HealthStatus;
  service: string;
}
