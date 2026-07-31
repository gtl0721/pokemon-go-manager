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
      normalizedValue: "基糕14151598",
      rawText: "基糕14151598",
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
    ...(["attack_iv", "defense_iv", "hp_iv"] as const).map(
      (fieldName, index) => ({
        confidence: 0.98,
        extractionMethod: "bar_geometry",
        fieldName,
        isConfirmed: false,
        normalizedValue: [14, 15, 15][index],
        rawText: null,
      }),
    ),
    {
      confidence: 0.98,
      extractionMethod: "derived",
      fieldName: "estimated_level",
      isConfirmed: false,
      normalizedValue: 30,
      rawText: null,
    },
    {
      confidence: 0.82,
      extractionMethod: "derived",
      fieldName: "level_confidence",
      isConfirmed: false,
      normalizedValue: 0.82,
      rawText: null,
    },
    {
      confidence: 0.76,
      extractionMethod: "icon_detection",
      fieldName: "gender",
      isConfirmed: false,
      normalizedValue: "female",
      rawText: null,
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
    generation: 1,
    id: 1,
    label: "#0150 超夢 Mewtwo",
    nameEn: "Mewtwo",
    nameJa: "ミュウツー",
    nameZhTw: "超夢",
    slug: "mewtwo",
  },
];

describe("ReviewForm", () => {
  it("uses OCR scalar defaults while keeping missing species and booleans unknown", () => {
    const { container } = render(<ReviewForm item={item} species={species} />);

    expect(screen.getByLabelText("畫面名稱／暱稱")).toHaveValue(
      "基糕14151598",
    );
    expect(screen.getByLabelText("CP")).toHaveValue(3274);
    expect(screen.getByLabelText("目前 HP")).toHaveValue(175);
    expect(screen.getByLabelText("最大 HP")).toHaveValue(175);
    expect(screen.getByLabelText("異色")).toHaveValue("unknown");
    expect(screen.getByLabelText("攻擊 IV")).toHaveValue(14);
    expect(screen.getByLabelText("防禦 IV")).toHaveValue(15);
    expect(screen.getByLabelText("HP IV")).toHaveValue(15);
    expect(screen.getByLabelText("IV Percentage")).toHaveValue("97.78%");
    expect(screen.getByLabelText("Appraisal Stars")).toHaveValue("3★");
    expect(screen.getByLabelText("Level")).toHaveValue(30);
    expect(screen.getByLabelText("性別")).toHaveValue("female");
    expect(screen.getByLabelText(/^正式物種/)).toHaveValue("");
    expect(
      screen.getByText(/OCR 未能可靠確認物種/),
    ).toBeInTheDocument();
    expect(
      container.querySelector('input[name="speciesId"]'),
    ).toHaveValue("");
  });

  it("fills an exact structured OCR species and its hidden id", () => {
    const matchedItem = {
      ...item,
      fields: [
        ...item.fields,
        {
          confidence: 0.99,
          extractionMethod: "paddleocr_species_exact_match",
          fieldName: "pokemon_species_name" as const,
          isConfirmed: false,
          normalizedValue: { species_id: 1 },
          rawText: "超夢",
        },
      ],
      missingFields: [],
    };
    const { container } = render(
      <ReviewForm item={matchedItem} species={species} />,
    );

    expect(screen.getByLabelText(/^正式物種/)).toHaveValue(
      "#0150 超夢 Mewtwo",
    );
    expect(
      container.querySelector('input[name="speciesId"]'),
    ).toHaveValue("1");
  });

  it.each([
    ["Species", /^正式物種/, "Mewtwo"],
    ["CP", "CP", "3275"],
    ["HP Max", "最大 HP", "176"],
    ["Attack IV", "攻擊 IV", "13"],
    ["Defense IV", "防禦 IV", "14"],
    ["HP IV", "HP IV", "14"],
    ["Best Buddy", "最佳夥伴", "true"],
  ])(
    "clears stale level and confidence when %s changes",
    (_dependency, label, value) => {
      const { container } = render(
        <ReviewForm item={item} species={species} />,
      );

      expect(screen.getByLabelText("Level")).toHaveValue(30);
      expect(container.querySelector('input[name="levelConfidence"]')).toHaveValue(
        "0.82",
      );
      fireEvent.change(screen.getByLabelText(label), {
        target: { value },
      });

      expect(screen.getByLabelText("Level")).toHaveValue(null);
      expect(container.querySelector('input[name="levelConfidence"]')).toHaveValue(
        "",
      );
      const form = container.querySelector("form");
      expect(form).not.toBeNull();
      const formData = new FormData(form!);
      expect(formData.get("estimatedLevel")).toBe("");
      expect(formData.get("levelConfidence")).toBe("");
    },
  );

  it.each([
    ["all IV fields are blank", ["attack_iv", "defense_iv", "hp_iv"]],
    ["one IV field is blank", ["hp_iv"]],
  ])("does not derive an appraisal when %s", (_description, removedFields) => {
    const incompleteItem = {
      ...item,
      fields: item.fields.filter(
        (field) => !removedFields.includes(field.fieldName),
      ),
    };

    render(<ReviewForm item={incompleteItem} species={species} />);

    expect(screen.getByLabelText("IV Percentage")).toHaveValue("");
    expect(screen.getByLabelText("Appraisal Stars")).toHaveValue("");
  });

  it("treats 0/0/0 as a complete legal appraisal", () => {
    const zeroIvItem = {
      ...item,
      fields: item.fields.map((field) =>
        field.fieldName === "attack_iv" ||
        field.fieldName === "defense_iv" ||
        field.fieldName === "hp_iv"
          ? { ...field, normalizedValue: 0 }
          : field,
      ),
    };

    render(<ReviewForm item={zeroIvItem} species={species} />);

    expect(screen.getByLabelText("IV Percentage")).toHaveValue("0.00%");
    expect(screen.getByLabelText("Appraisal Stars")).toHaveValue("0★");
  });
});
