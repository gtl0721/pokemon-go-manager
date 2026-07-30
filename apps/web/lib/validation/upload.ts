import { z } from "zod";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_HEIGHT,
  MAX_IMAGE_PIXELS,
  MAX_IMAGE_WIDTH,
  MAX_UPLOAD_BYTES,
  MIN_IMAGE_HEIGHT,
  MIN_IMAGE_WIDTH,
  UPLOAD_BUCKET,
} from "@/lib/uploads/constants";
import {
  hasAllowedImageExtension,
  isSafeOriginalFilename,
  sanitizeFilename,
} from "@/lib/uploads/filename";

export const uploadIdSchema = z.uuid("上傳識別碼格式不正確。");

export const uploadMetadataSchema = z
  .object({
    contentType: z.enum(ALLOWED_IMAGE_TYPES, {
      error: "僅支援 JPEG、PNG 與 WebP 圖片。",
    }),
    fileSizeBytes: z
      .number()
      .int()
      .positive("檔案不可為空。")
      .max(MAX_UPLOAD_BYTES, "圖片大小不可超過 10 MB。"),
    height: z
      .number()
      .int()
      .min(MIN_IMAGE_HEIGHT, `圖片高度至少需要 ${MIN_IMAGE_HEIGHT}px。`)
      .max(MAX_IMAGE_HEIGHT, `圖片高度不可超過 ${MAX_IMAGE_HEIGHT}px。`),
    originalFilename: z
      .string()
      .trim()
      .min(1, "檔名不可為空。")
      .max(255, "檔名過長。"),
    width: z
      .number()
      .int()
      .min(MIN_IMAGE_WIDTH, `圖片寬度至少需要 ${MIN_IMAGE_WIDTH}px。`)
      .max(MAX_IMAGE_WIDTH, `圖片寬度不可超過 ${MAX_IMAGE_WIDTH}px。`),
  })
  .superRefine((value, context) => {
    if (
      !isSafeOriginalFilename(value.originalFilename) ||
      !hasAllowedImageExtension(value.originalFilename) ||
      !sanitizeFilename(value.originalFilename)
    ) {
      context.addIssue({
        code: "custom",
        message: "檔名或副檔名不安全，請重新命名後再試。",
        path: ["originalFilename"],
      });
    }

    if (value.width * value.height > MAX_IMAGE_PIXELS) {
      context.addIssue({
        code: "custom",
        message: "圖片總像素不可超過 4,000 萬。",
        path: ["width"],
      });
    }

    const extension = value.originalFilename.toLowerCase().split(".").pop();
    const compatible =
      (value.contentType === "image/jpeg" &&
        (extension === "jpg" || extension === "jpeg")) ||
      (value.contentType === "image/png" && extension === "png") ||
      (value.contentType === "image/webp" && extension === "webp");

    if (!compatible) {
      context.addIssue({
        code: "custom",
        message: "圖片 MIME type 與副檔名不一致。",
        path: ["contentType"],
      });
    }
  });

export const uploadReservationSchema = z.object({
  bucket: z.literal(UPLOAD_BUCKET),
  status: z.literal("uploading"),
  storage_path: z.string().min(1),
  upload_id: z.uuid(),
});

export const uploadFinalizeResultSchema = z.object({
  idempotent: z.boolean(),
  job_id: z.uuid(),
  job_status: z.enum([
    "queued",
    "processing",
    "needs_review",
    "confirmed",
    "failed",
  ]),
  upload_id: z.uuid(),
  upload_status: z.enum([
    "uploaded",
    "queued",
    "processing",
    "needs_review",
    "confirmed",
    "failed",
  ]),
});

export type UploadMetadataInput = z.infer<typeof uploadMetadataSchema>;

export async function readAndValidateImageFile(
  file: File,
): Promise<UploadMetadataInput> {
  const base = {
    contentType: file.type,
    fileSizeBytes: file.size,
    originalFilename: file.name,
  };

  const earlyResult = z
    .object({
      contentType: z.enum(ALLOWED_IMAGE_TYPES),
      fileSizeBytes: z.number().int().positive().max(MAX_UPLOAD_BYTES),
      originalFilename: z.string().min(1),
    })
    .safeParse(base);

  if (!earlyResult.success) {
    throw new Error(
      file.size === 0
        ? "檔案不可為空。"
        : file.size > MAX_UPLOAD_BYTES
          ? "圖片大小不可超過 10 MB。"
          : "僅支援 JPEG、PNG 與 WebP 圖片。",
    );
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("圖片無法解碼，檔案可能已損毀。");
  }

  const result = uploadMetadataSchema.safeParse({
    ...base,
    height: bitmap.height,
    width: bitmap.width,
  });
  bitmap.close();

  if (!result.success) {
    throw new Error(result.error.issues[0]?.message ?? "圖片驗證失敗。");
  }

  return result.data;
}
