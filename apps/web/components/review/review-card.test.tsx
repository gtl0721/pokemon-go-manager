import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReviewCard } from "./review-card";
import type { ReviewItem } from "@/lib/review/types";

const item: ReviewItem = {
  createdAt: "2026-07-30T19:54:16.091959+00:00",
  engineName: "PaddleOCR",
  engineVersion: "3.6.0",
  fields: [
    {
      confidence: 0.9695,
      extractionMethod: "paddleocr_displayed_text",
      fieldName: "displayed_name",
      isConfirmed: false,
      normalizedValue: "5G",
      rawText: "5G",
    },
    {
      confidence: 0.922,
      extractionMethod: "paddleocr",
      fieldName: "cp",
      isConfirmed: false,
      normalizedValue: 3274,
      rawText: "cp3274",
    },
  ],
  finishedAt: "2026-07-30T19:55:11.804642+00:00",
  imageHeight: 2622,
  imageUrl: null,
  imageWidth: 1206,
  jobConfidence: "medium",
  jobId: "7e4a571e-2a87-491c-82b8-848a19754d0a",
  missingFields: ["pokemon_species_name"],
  ocr: {
    detectionModel: "PP-OCRv5_mobile_det",
    device: "cpu",
    earlyExit: true,
    earlyExitReason: "sufficient_for_review",
    engineInitMs: 5138,
    modelProfile: "mobile",
    recognitionModel: "PP-OCRv5_mobile_rec",
    totalOcrMs: 12083,
    totalPreprocessMs: 0,
    variants: [],
    variantsAttempted: 1,
  },
  originalFilename: "IMG_1094.PNG",
  pipelineVersion: "opencv-paddleocr-v1",
  screenshotType: "detail",
  status: "needs_review",
  uploadId: "837b4b3a-7e02-4792-92ce-9339db47107f",
  warnings: [],
};

describe("ReviewCard", () => {
  it("keeps the review usable when the signed image URL is unavailable", () => {
    render(<ReviewCard item={item} />);

    expect(screen.getByText("圖片預覽暫時無法使用")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "5G" })).toBeInTheDocument();
    expect(screen.getByText("正式物種")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "開始確認" })).toHaveAttribute(
      "href",
      `/dashboard/review/${item.jobId}`,
    );
  });
});
