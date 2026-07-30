export type UploadErrorCode =
  | "unauthenticated"
  | "invalid_file_type"
  | "file_too_large"
  | "invalid_image"
  | "invalid_dimensions"
  | "reservation_failed"
  | "signed_upload_url_failed"
  | "upload_network_failure"
  | "upload_timeout"
  | "finalize_failed"
  | "duplicate_finalize"
  | "object_missing"
  | "permission_denied"
  | "unknown_error";

const UPLOAD_ERRORS: Record<UploadErrorCode, string> = {
  duplicate_finalize: "這張圖片已完成上傳，不會建立重複工作。",
  file_too_large: "圖片大小不可超過 10 MB。",
  finalize_failed: "無法完成上傳，請稍後重試。",
  invalid_dimensions: "圖片尺寸不符合 Pokémon GO 截圖限制。",
  invalid_file_type: "僅支援 JPEG、PNG 與 WebP 圖片。",
  invalid_image: "圖片無法解碼或檔案已損毀。",
  object_missing: "找不到已上傳的圖片，請重新上傳。",
  permission_denied: "你沒有權限操作此上傳項目。",
  reservation_failed: "無法建立上傳保留項目，請稍後重試。",
  signed_upload_url_failed: "無法取得安全上傳連結，請稍後重試。",
  unauthenticated: "登入狀態已失效，請重新登入。",
  unknown_error: "上傳發生未預期錯誤，請稍後重試。",
  upload_network_failure: "圖片上傳失敗，請檢查網路後重試。",
  upload_timeout: "圖片上傳逾時，請重新嘗試。",
};

export function getUploadErrorMessage(code: UploadErrorCode): string {
  return UPLOAD_ERRORS[code];
}

export function mapUploadServerError(error: unknown): UploadErrorCode {
  if (!error || typeof error !== "object") {
    return "unknown_error";
  }

  const message =
    "message" in error && typeof error.message === "string"
      ? error.message
      : "";
  const code =
    "code" in error && typeof error.code === "string" ? error.code : "";

  if (code === "42501" || message.includes("permission_denied")) {
    return message.includes("unauthenticated")
      ? "unauthenticated"
      : "permission_denied";
  }
  if (message.includes("object_missing")) return "object_missing";
  if (message.includes("invalid_file_type")) return "invalid_file_type";
  if (message.includes("invalid_file_size")) return "file_too_large";
  if (message.includes("invalid_dimensions")) return "invalid_dimensions";
  if (message.includes("invalid_state")) return "duplicate_finalize";

  return "unknown_error";
}
