import type {
  RecognitionJobStatus,
  UploadStatus,
} from "@pokemon-go-manager/shared-types";

export const UPLOAD_STATUS_LABELS: Record<UploadStatus, string> = {
  cancelled: "已取消",
  confirmed: "已確認",
  failed: "失敗",
  needs_review: "等待確認",
  pending: "等待上傳",
  processing: "處理中",
  queued: "排隊中",
  uploaded: "已上傳",
  uploading: "上傳中",
};

export const RECOGNITION_STATUS_LABELS: Record<
  RecognitionJobStatus,
  string
> = {
  confirmed: "已確認",
  failed: "處理失敗",
  needs_review: "等待確認",
  processing: "處理中",
  queued: "等待後續辨識",
};
