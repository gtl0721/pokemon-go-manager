import { describe, expect, it } from "vitest";
import {
  getFilenameExtension,
  hasAllowedImageExtension,
  isSafeOriginalFilename,
  isValidObjectPath,
  sanitizeFilename,
} from "./filename";
import { getUploadErrorMessage, mapUploadServerError } from "./error-messages";
import { UPLOAD_STATUS_LABELS } from "./status";
import { uploadIdSchema, uploadMetadataSchema } from "@/lib/validation/upload";

const validMetadata = {
  contentType: "image/png",
  fileSizeBytes: 2_000_000,
  height: 2532,
  originalFilename: "pokemon-detail.png",
  width: 1170,
};

describe("upload metadata validation", () => {
  it("accepts a supported screenshot", () => {
    expect(uploadMetadataSchema.safeParse(validMetadata).success).toBe(true);
  });

  it.each([
    [{ ...validMetadata, contentType: "image/heic" }, "MIME"],
    [{ ...validMetadata, fileSizeBytes: 10 * 1024 * 1024 + 1 }, "size"],
    [{ ...validMetadata, width: 200 }, "dimensions"],
    [{ ...validMetadata, width: 9_000, height: 9_000 }, "pixels"],
    [{ ...validMetadata, originalFilename: "pokemon.jpg" }, "extension mismatch"],
  ])("rejects invalid metadata: %s (%s)", (input) => {
    expect(uploadMetadataSchema.safeParse(input).success).toBe(false);
  });

  it("rejects an invalid route UUID", () => {
    expect(uploadIdSchema.safeParse("../other-user").success).toBe(false);
  });
});

describe("filename and object path helpers", () => {
  it("sanitizes a safe filename and normalizes jpeg", () => {
    expect(sanitizeFilename("My Pokémon 01.jpeg")).toBe("My-Poke-mon-01.jpg");
  });

  it.each(["", "../evil.png", "folder/file.png", "folder\\file.png", "file.exe"])(
    "rejects an unsafe filename: %s",
    (filename) => {
      expect(isSafeOriginalFilename(filename) && hasAllowedImageExtension(filename)).toBe(
        false,
      );
    },
  );

  it("extracts lowercase extensions", () => {
    expect(getFilenameExtension("SHOT.PNG")).toBe(".png");
  });

  it("validates the reserved owner/upload path", () => {
    const userId = "10000000-0000-4000-8000-000000000001";
    const uploadId = "30000000-0000-4000-8000-000000000001";
    expect(isValidObjectPath(`${userId}/${uploadId}/shot.png`, userId)).toBe(true);
    expect(
      isValidObjectPath(
        `20000000-0000-4000-8000-000000000002/${uploadId}/shot.png`,
        userId,
      ),
    ).toBe(false);
  });
});

describe("upload status and error mapping", () => {
  it("maps stable server errors without exposing raw details", () => {
    expect(mapUploadServerError({ message: "upload_object_missing" })).toBe(
      "object_missing",
    );
    expect(getUploadErrorMessage("object_missing")).not.toContain("storage");
  });

  it("falls back for unknown errors", () => {
    expect(mapUploadServerError(new Error("database internals"))).toBe("unknown_error");
  });

  it("maps upload states to Traditional Chinese", () => {
    expect(UPLOAD_STATUS_LABELS.uploaded).toBe("已上傳");
    expect(UPLOAD_STATUS_LABELS.cancelled).toBe("已取消");
  });
});
