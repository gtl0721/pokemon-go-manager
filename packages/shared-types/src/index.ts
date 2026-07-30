export type HealthStatus = "ok" | "degraded";

export interface ServiceHealth {
  status: HealthStatus;
  service: string;
}

export type UploadStatus =
  | "pending"
  | "uploading"
  | "uploaded"
  | "queued"
  | "processing"
  | "needs_review"
  | "confirmed"
  | "failed"
  | "cancelled";

export type RecognitionJobStatus =
  | "queued"
  | "processing"
  | "needs_review"
  | "confirmed"
  | "failed";

export type VisionRecognitionFieldName =
  | "displayed_name"
  | "pokemon_species_name"
  | "cp"
  | "hp_current"
  | "hp_max"
  | "estimated_level"
  | "level_confidence"
  | "gender"
  | "attack_iv"
  | "defense_iv"
  | "hp_iv"
  | "iv_percentage"
  | "appraisal_stars"
  | "is_shiny"
  | "is_lucky"
  | "is_shadow"
  | "is_purified"
  | "is_favorite"
  | "is_best_buddy"
  | "caught_date"
  | "caught_location_raw"
  | "caught_country"
  | "caught_city"
  | "caught_district";

export interface UploadReservation {
  bucket: "pokemon-screenshots";
  storage_path: string;
  status: "uploading";
  upload_id: string;
}

export interface UploadFinalizeResult {
  idempotent: boolean;
  job_id: string;
  job_status: RecognitionJobStatus;
  upload_id: string;
  upload_status:
    | "uploaded"
    | "queued"
    | "processing"
    | "needs_review"
    | "confirmed"
    | "failed";
}

export interface UploadListItem {
  contentType: string | null;
  createdAt: string;
  failureCode: string | null;
  fileSizeBytes: number | null;
  height: number | null;
  id: string;
  originalFilename: string | null;
  recognitionStatus: RecognitionJobStatus | null;
  status: UploadStatus;
  uploadedAt: string | null;
  width: number | null;
}
