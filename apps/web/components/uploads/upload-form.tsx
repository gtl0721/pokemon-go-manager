"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import {
  finalizeUpload,
  markUploadFailed,
  reserveUpload,
} from "@/lib/uploads/actions";
import { readAndValidateImageFile, type UploadMetadataInput } from "@/lib/validation/upload";
import { FileDropzone } from "./file-dropzone";
import { FileMetadata } from "./file-metadata";
import { ImagePreview } from "./image-preview";
import { UploadProgress, type UploadStage } from "./upload-progress";

type Selection = {
  file: File;
  metadata: UploadMetadataInput;
  previewUrl: string;
};

const UPLOAD_TIMEOUT_MS = 120_000;

class UploadTimeoutError extends Error {}

async function withUploadTimeout<T>(operation: Promise<T>): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(
      () => reject(new UploadTimeoutError("upload_timeout")),
      UPLOAD_TIMEOUT_MS,
    );
  });

  try {
    return await Promise.race([operation, timeout]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

async function safelyMarkUploadFailed(uploadId: string) {
  try {
    await markUploadFailed(uploadId);
  } catch {
    // The stale-reservation cleanup policy remains the final fallback.
  }
}

export function UploadForm() {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [stage, setStage] = useState<UploadStage>("idle");
  const [error, setError] = useState<string>();
  const [completedUploadId, setCompletedUploadId] = useState<string>();
  const pending = ["reserving", "uploading", "finalizing"].includes(stage);

  useEffect(() => {
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);

  useEffect(
    () => () => {
      if (selection) URL.revokeObjectURL(selection.previewUrl);
    },
    [selection],
  );

  async function selectFile(file: File) {
    setStage("validating");
    setError(undefined);
    setCompletedUploadId(undefined);
    try {
      const metadata = await readAndValidateImageFile(file);
      if (selection) URL.revokeObjectURL(selection.previewUrl);
      setSelection({ file, metadata, previewUrl: URL.createObjectURL(file) });
      setStage("idle");
    } catch (reason) {
      setSelection(null);
      setStage("failed");
      setError(reason instanceof Error ? reason.message : "圖片驗證失敗。");
    }
  }

  function removeSelection() {
    if (selection) URL.revokeObjectURL(selection.previewUrl);
    setSelection(null);
    setError(undefined);
    setStage("idle");
  }

  async function upload() {
    if (!selection || pending) return;
    setError(undefined);
    setStage("reserving");
    let uploadId: string | undefined;

    try {
      const reserved = await reserveUpload(selection.metadata);
      if (!reserved.success) {
        setStage("failed");
        setError(reserved.message);
        return;
      }

      uploadId = reserved.reservation.uploadId;
      setStage("uploading");
      const supabase = createClient();
      const uploaded = await withUploadTimeout(
        supabase.storage
          .from(reserved.reservation.bucket)
          .uploadToSignedUrl(
            reserved.reservation.path,
            reserved.reservation.token,
            selection.file,
            {
              cacheControl: "3600",
              contentType: selection.metadata.contentType,
              upsert: false,
            },
          ),
      );

      if (uploaded.error) {
        await safelyMarkUploadFailed(uploadId);
        setStage("failed");
        setError("圖片上傳失敗，請檢查網路後重試。");
        return;
      }

      setStage("finalizing");
      const finalized = await finalizeUpload(uploadId);
      if (!finalized.success) {
        await safelyMarkUploadFailed(uploadId);
        setStage("failed");
        setError(finalized.message);
        return;
      }

      setCompletedUploadId(finalized.uploadId);
      setStage("complete");
    } catch (reason) {
      if (uploadId) await safelyMarkUploadFailed(uploadId);
      setStage("failed");
      setError(
        reason instanceof UploadTimeoutError
          ? "圖片上傳逾時，請檢查網路後重試。"
          : "上傳連線中斷，請稍後重試。",
      );
    }
  }

  return (
    <div className="space-y-6">
      {!selection ? (
        <FileDropzone disabled={pending} error={error} onFile={selectFile} />
      ) : (
        <>
          <ImagePreview
            alt={`待上傳預覽：${selection.file.name}`}
            height={selection.metadata.height}
            src={selection.previewUrl}
            width={selection.metadata.width}
          />
          <FileMetadata
            contentType={selection.metadata.contentType}
            fileSizeBytes={selection.metadata.fileSizeBytes}
            height={selection.metadata.height}
            width={selection.metadata.width}
          />
        </>
      )}

      <UploadProgress stage={stage} />
      {error && selection ? <Alert variant="error">{error}</Alert> : null}
      {completedUploadId ? (
        <Alert variant="success">
          上傳完成，已建立等待後續辨識的工作。
          <Link className="ml-2 font-bold underline" href={`/uploads/${completedUploadId}`}>
            查看上傳詳情
          </Link>
        </Alert>
      ) : null}

      {selection && !completedUploadId ? (
        <div className="flex flex-wrap gap-3">
          <Button disabled={pending} loading={pending} onClick={upload} type="button">
            {stage === "failed" ? "重試上傳" : "開始上傳"}
          </Button>
          <Button disabled={pending} onClick={removeSelection} type="button" variant="secondary">
            移除圖片
          </Button>
        </div>
      ) : null}
    </div>
  );
}
