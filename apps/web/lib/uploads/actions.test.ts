import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSignedUploadUrl: vi.fn(),
  getUser: vi.fn(),
  revalidatePath: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: mocks.getUser },
    rpc: mocks.rpc,
    storage: {
      from: () => ({ createSignedUploadUrl: mocks.createSignedUploadUrl }),
    },
  }),
}));

import { finalizeUpload, reserveUpload } from "./actions";

const userId = "10000000-0000-4000-8000-000000000001";
const uploadId = "30000000-0000-4000-8000-000000000001";
const jobId = "40000000-0000-4000-8000-000000000001";
const metadata = {
  contentType: "image/png",
  fileSizeBytes: 1000,
  height: 2532,
  originalFilename: "pokemon.png",
  width: 1170,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getUser.mockResolvedValue({
    data: { user: { id: userId } },
    error: null,
  });
});

describe("reserveUpload", () => {
  it("rejects unauthenticated callers", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: new Error("no") });
    await expect(reserveUpload(metadata)).resolves.toMatchObject({
      code: "unauthenticated",
      success: false,
    });
  });

  it("rejects invalid metadata before calling Supabase", async () => {
    await expect(
      reserveUpload({ ...metadata, contentType: "application/octet-stream" }),
    ).resolves.toMatchObject({ code: "invalid_file_type", success: false });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("creates an owned reservation and signed upload token", async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: {
        bucket: "pokemon-screenshots",
        status: "uploading",
        storage_path: `${userId}/${uploadId}/pokemon.png`,
        upload_id: uploadId,
      },
      error: null,
    });
    mocks.createSignedUploadUrl.mockResolvedValue({
      data: { token: "short-lived" },
      error: null,
    });

    await expect(reserveUpload(metadata)).resolves.toMatchObject({
      reservation: { token: "short-lived", uploadId },
      success: true,
    });
  });

  it("marks the reservation failed when URL signing fails", async () => {
    mocks.rpc
      .mockResolvedValueOnce({
        data: {
          bucket: "pokemon-screenshots",
          status: "uploading",
          storage_path: `${userId}/${uploadId}/pokemon.png`,
          upload_id: uploadId,
        },
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: null });
    mocks.createSignedUploadUrl.mockResolvedValue({
      data: null,
      error: new Error("signing"),
    });

    await expect(reserveUpload(metadata)).resolves.toMatchObject({
      code: "signed_upload_url_failed",
      success: false,
    });
    expect(mocks.rpc).toHaveBeenLastCalledWith("fail_upload", {
      p_failure_code: "signed_url_failed",
      p_upload_id: uploadId,
    });
  });
});

describe("finalizeUpload", () => {
  it("returns a successful finalize result", async () => {
    mocks.rpc.mockResolvedValue({
      data: {
        idempotent: false,
        job_id: jobId,
        job_status: "queued",
        upload_id: uploadId,
        upload_status: "uploaded",
      },
      error: null,
    });
    await expect(finalizeUpload(uploadId)).resolves.toMatchObject({
      idempotent: false,
      jobId,
      success: true,
    });
  });

  it("treats duplicate finalize as idempotent", async () => {
    mocks.rpc.mockResolvedValue({
      data: {
        idempotent: true,
        job_id: jobId,
        job_status: "queued",
        upload_id: uploadId,
        upload_status: "uploaded",
      },
      error: null,
    });
    await expect(finalizeUpload(uploadId)).resolves.toMatchObject({
      idempotent: true,
      success: true,
    });
  });

  it.each([
    ["processing", "processing"],
    ["needs_review", "needs_review"],
  ] as const)(
    "accepts actual %s status from an idempotent finalize",
    async (jobStatus, uploadStatus) => {
      mocks.rpc.mockResolvedValue({
        data: {
          idempotent: true,
          job_id: jobId,
          job_status: jobStatus,
          upload_id: uploadId,
          upload_status: uploadStatus,
        },
        error: null,
      });

      await expect(finalizeUpload(uploadId)).resolves.toMatchObject({
        idempotent: true,
        jobId,
        success: true,
      });
    },
  );

  it.each([
    ["upload_object_missing", "object_missing"],
    ["upload_permission_denied", "permission_denied"],
  ])("sanitizes finalize failure %s", async (message, code) => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: message.includes("permission") ? "42501" : "P0001", message },
    });
    await expect(finalizeUpload(uploadId)).resolves.toMatchObject({
      code,
      success: false,
    });
  });
});
