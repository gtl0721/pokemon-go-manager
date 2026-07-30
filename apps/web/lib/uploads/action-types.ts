import type { UploadErrorCode } from "./error-messages";

export type ReserveUploadResult =
  | {
      success: true;
      reservation: {
        bucket: "pokemon-screenshots";
        path: string;
        token: string;
        uploadId: string;
      };
    }
  | {
      success: false;
      code: UploadErrorCode;
      message: string;
    };

export type FinalizeUploadResult =
  | {
      success: true;
      idempotent: boolean;
      jobId: string;
      uploadId: string;
    }
  | {
      success: false;
      code: UploadErrorCode;
      message: string;
    };

export type UploadMutationResult =
  | { success: true }
  | {
      success: false;
      code: UploadErrorCode;
      message: string;
    };
