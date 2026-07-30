"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type {
  FinalizeUploadResult,
  ReserveUploadResult,
  UploadMutationResult,
} from "./action-types";
import {
  getUploadErrorMessage,
  mapUploadServerError,
  type UploadErrorCode,
} from "./error-messages";
import { isValidObjectPath, sanitizeFilename } from "./filename";
import {
  uploadFinalizeResultSchema,
  uploadIdSchema,
  uploadMetadataSchema,
  uploadReservationSchema,
} from "@/lib/validation/upload";

function failure(
  code: UploadErrorCode,
): Extract<UploadMutationResult, { success: false }> {
  return { code, message: getUploadErrorMessage(code), success: false };
}

export async function reserveUpload(input: unknown): Promise<ReserveUploadResult> {
  const parsed = uploadMetadataSchema.safeParse(input);
  if (!parsed.success) {
    return failure(
      parsed.error.issues.some((issue) => issue.path.includes("contentType"))
        ? "invalid_file_type"
        : parsed.error.issues.some((issue) =>
              issue.path.includes("fileSizeBytes"),
            )
          ? "file_too_large"
          : parsed.error.issues.some(
                (issue) =>
                  issue.path.includes("width") || issue.path.includes("height"),
              )
            ? "invalid_dimensions"
            : "invalid_image",
    );
  }

  const sanitizedFilename = sanitizeFilename(parsed.data.originalFilename);
  if (!sanitizedFilename) {
    return failure("invalid_image");
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) {
    return failure("unauthenticated");
  }

  const { data, error } = await supabase.rpc("reserve_upload", {
    p_content_type: parsed.data.contentType,
    p_file_size_bytes: parsed.data.fileSizeBytes,
    p_height: parsed.data.height,
    p_original_filename: parsed.data.originalFilename,
    p_sanitized_filename: sanitizedFilename,
    p_width: parsed.data.width,
  });

  if (error) {
    const code = mapUploadServerError(error);
    return failure(code === "unknown_error" ? "reservation_failed" : code);
  }

  const reservation = uploadReservationSchema.safeParse(data);
  if (
    !reservation.success ||
    !isValidObjectPath(reservation.data.storage_path, user.id)
  ) {
    return failure("reservation_failed");
  }

  const signed = await supabase.storage
    .from(reservation.data.bucket)
    .createSignedUploadUrl(reservation.data.storage_path, { upsert: false });

  if (signed.error || !signed.data?.token) {
    await supabase.rpc("fail_upload", {
      p_failure_code: "signed_url_failed",
      p_upload_id: reservation.data.upload_id,
    });
    return failure("signed_upload_url_failed");
  }

  return {
    reservation: {
      bucket: reservation.data.bucket,
      path: reservation.data.storage_path,
      token: signed.data.token,
      uploadId: reservation.data.upload_id,
    },
    success: true,
  };
}

export async function finalizeUpload(input: unknown): Promise<FinalizeUploadResult> {
  const uploadId = uploadIdSchema.safeParse(input);
  if (!uploadId.success) {
    return failure("finalize_failed");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("finalize_upload", {
    p_upload_id: uploadId.data,
  });

  if (error) {
    const code = mapUploadServerError(error);
    return failure(code === "unknown_error" ? "finalize_failed" : code);
  }

  const finalized = uploadFinalizeResultSchema.safeParse(data);
  if (!finalized.success) {
    return failure("finalize_failed");
  }

  revalidatePath("/uploads");
  revalidatePath(`/uploads/${finalized.data.upload_id}`);
  revalidatePath("/dashboard");

  return {
    idempotent: finalized.data.idempotent,
    jobId: finalized.data.job_id,
    success: true,
    uploadId: finalized.data.upload_id,
  };
}

export async function markUploadFailed(input: unknown): Promise<UploadMutationResult> {
  const uploadId = uploadIdSchema.safeParse(input);
  if (!uploadId.success) {
    return failure("unknown_error");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("fail_upload", {
    p_failure_code: "browser_upload_failed",
    p_upload_id: uploadId.data,
  });

  if (error) {
    return failure(mapUploadServerError(error));
  }

  revalidatePath("/uploads");
  return { success: true };
}

export async function cancelUpload(input: unknown): Promise<UploadMutationResult> {
  const uploadId = uploadIdSchema.safeParse(input);
  if (!uploadId.success) {
    return failure("unknown_error");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_upload", {
    p_upload_id: uploadId.data,
  });

  if (error) {
    return failure(mapUploadServerError(error));
  }

  revalidatePath("/uploads");
  return { success: true };
}
