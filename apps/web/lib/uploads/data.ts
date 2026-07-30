import "server-only";

import type { UploadListItem } from "@pokemon-go-manager/shared-types";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { uploadIdSchema } from "@/lib/validation/upload";
import { UPLOAD_BUCKET } from "./constants";

const uploadStatusSchema = z.enum([
  "pending",
  "uploading",
  "uploaded",
  "queued",
  "processing",
  "needs_review",
  "confirmed",
  "failed",
  "cancelled",
]);

const jobStatusSchema = z.enum([
  "queued",
  "processing",
  "needs_review",
  "confirmed",
  "failed",
]);

const uploadRowSchema = z.object({
  content_type: z.string().nullable(),
  created_at: z.string(),
  failure_code: z.string().nullable(),
  file_size_bytes: z.number().nullable(),
  height: z.number().nullable(),
  id: z.uuid(),
  original_filename: z.string().nullable(),
  recognition_jobs: z
    .array(z.object({ status: jobStatusSchema }))
    .default([]),
  upload_status: uploadStatusSchema,
  uploaded_at: z.string().nullable(),
  width: z.number().nullable(),
});

const uploadDetailRowSchema = uploadRowSchema.extend({
  storage_path: z.string(),
});

function toListItem(row: z.infer<typeof uploadRowSchema>): UploadListItem {
  return {
    contentType: row.content_type,
    createdAt: row.created_at,
    failureCode: row.failure_code,
    fileSizeBytes: row.file_size_bytes,
    height: row.height,
    id: row.id,
    originalFilename: row.original_filename,
    recognitionStatus: row.recognition_jobs[0]?.status ?? null,
    status: row.upload_status,
    uploadedAt: row.uploaded_at,
    width: row.width,
  };
}

const SELECT_FIELDS =
  "id, original_filename, content_type, file_size_bytes, width, height, upload_status, uploaded_at, failure_code, created_at, recognition_jobs(status)";

export async function listCurrentUserUploads(): Promise<UploadListItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("uploads")
    .select(SELECT_FIELDS)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error("無法載入上傳紀錄。");
  }

  const parsed = z.array(uploadRowSchema).safeParse(data);
  if (!parsed.success) {
    throw new Error("上傳紀錄格式不正確。");
  }

  return parsed.data.map(toListItem);
}

export async function getCurrentUserUploadDetail(input: unknown): Promise<
  | {
      item: UploadListItem;
      previewUrl: string | null;
    }
  | null
> {
  const uploadId = uploadIdSchema.safeParse(input);
  if (!uploadId.success) return null;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("uploads")
    .select(`${SELECT_FIELDS}, storage_path`)
    .eq("id", uploadId.data)
    .maybeSingle();

  if (error || !data) return null;

  const parsed = uploadDetailRowSchema.safeParse(data);
  if (!parsed.success) return null;

  let previewUrl: string | null = null;
  if (
    ["uploaded", "queued", "processing", "needs_review", "confirmed"].includes(
      parsed.data.upload_status,
    )
  ) {
    const signed = await supabase.storage
      .from(UPLOAD_BUCKET)
      .createSignedUrl(parsed.data.storage_path, 300);
    previewUrl = signed.data?.signedUrl ?? null;
  }

  return { item: toListItem(parsed.data), previewUrl };
}
