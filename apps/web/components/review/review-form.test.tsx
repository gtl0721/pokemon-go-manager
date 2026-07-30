import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReviewForm } from "./review-form";
import type { PokemonSpeciesOption, ReviewItem } from "@/lib/review/types";

vi.mock("@/lib/review/actions", () => ({
  confirmRecognition: vi.fn(),
}));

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
    {
      confidence: 0.9898,
      extractionMethod: "paddleocr",
      fieldName: "hp_current",
      isConfirmed: false,
      normalizedValue: 175,
      rawText: "175/175HP",
    },
    {
      confidence: 0.9898,
      extractionMethod: "paddleocr",
      fieldName: "hp_max",
      isConfirmed: false,
      normalizedValue: 175,
      rawText: "175/175HP",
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

const species: PokemonSpeciesOption[] = [
  {
    canonicalName: "Mewtwo",
    dexNumber: 150,
    formKey: "normal",
    id: 1,
    label: "#150 Mewtwo",
    nameEn: "Mewtwo",
    nameZhTw: "超夢",
  },
];

describe("ReviewForm", () => {
  it("uses OCR scalar defaults while keeping missing species and booleans unknown", () => {
    const { container } = render(<ReviewForm item={item} species={species} />);

    expect(screen.getByLabelText("畫面名稱／暱稱")).toHaveValue("5G");
    expect(screen.getByLabelText("CP")).toHaveValue(3274);
    expect(screen.getByLabelText("目前 HP")).toHaveValue(175);
    expect(screen.getByLabelText("最大 HP")).toHaveValue(175);
    expect(screen.getByLabelText("異色")).toHaveValue("unknown");
    expect(screen.getByLabelText(/^正式物種/)).toHaveValue("");
    expect(
      screen.getByText(/OCR 未能可靠確認物種/),
    ).toBeInTheDocument();
    expect(
      container.querySelector('input[name="speciesId"]'),
    ).toHaveValue("");
  });

  it("maps an exact combobox option to the hidden species id", () => {
    const { container } = render(<ReviewForm item={item} species={species} />);

    fireEvent.change(screen.getByLabelText(/^正式物種/), {
      target: { value: "#150 Mewtwo" },
    });

    expect(
      container.querySelector('input[name="speciesId"]'),
    ).toHaveValue("1");
  });
});
