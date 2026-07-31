import { describe, expect, it } from "vitest";
import {
  getBooleanFieldValue,
  getMissingFields,
  getNormalizedScalar,
  getNumericFieldValue,
  mapRecognitionFieldsToForm,
  mapReviewItem,
  mapSpeciesOption,
} from "./mapping";
import type { ReviewField, ReviewItem, ReviewOcrSummary } from "./types";

const jobId = "7e4a571e-2a87-491c-82b8-848a19754d0a";
const uploadId = "837b4b3a-7e02-4792-92ce-9339db47107f";

const rows = [
  {
    confidence: 0.9695,
    extraction_method: "paddleocr_displayed_text",
    field_name: "displayed_name",
    is_confirmed: false,
    job_id: jobId,
    normalized_value: "5G",
    raw_text: "5G",
  },
  {
    confidence: 0.922,
    extraction_method: "paddleocr",
    field_name: "cp",
    is_confirmed: false,
    job_id: jobId,
    normalized_value: 3274,
    raw_text: "cp3274",
  },
  {
    confidence: 0.9898,
    extraction_method: "paddleocr",
    field_name: "hp_current",
    is_confirmed: false,
    job_id: jobId,
    normalized_value: 175,
    raw_text: "175/175HP",
  },
  {
    confidence: 0.9898,
    extraction_method: "paddleocr",
    field_name: "hp_max",
    is_confirmed: false,
    job_id: jobId,
    normalized_value: 175,
    raw_text: "175/175HP",
  },
];

function makeReviewItem(fields: ReviewField[]): ReviewItem {
  return {
    createdAt: "2026-07-30T19:54:16.091959+00:00",
    engineName: "PaddleOCR",
    engineVersion: "3.6.0",
    fields,
    finishedAt: "2026-07-30T19:55:11.804642+00:00",
    imageHeight: 2622,
    imageUrl: null,
    imageWidth: 1206,
    jobConfidence: "medium",
    jobId,
    missingFields: [],
    ocr: {
      detectionModel: null,
      device: null,
      earlyExit: null,
      earlyExitReason: null,
      engineInitMs: null,
      modelProfile: null,
      recognitionModel: null,
      totalOcrMs: null,
      totalPreprocessMs: null,
      variants: [],
      variantsAttempted: null,
    },
    originalFilename: "IMG_1094.PNG",
    pipelineVersion: "opencv-paddleocr-v1",
    screenshotType: "detail",
    status: "needs_review",
    uploadId,
    warnings: [],
  };
}

describe("review mapping", () => {
  it("maps the real review row shape without promoting nickname to species", () => {
    const item = mapReviewItem({
      fields: rows,
      imageUrl: "http://localhost/signed",
      job: {
        created_at: "2026-07-30T19:54:16.091959+00:00",
        engine_name: "PaddleOCR",
        engine_version: "3.6.0",
        finished_at: "2026-07-30T19:55:11.804642+00:00",
        id: jobId,
        job_confidence: "medium",
        output_metadata: {
          ocr: {
            detection_model: "PP-OCRv5_mobile_det",
            total_ocr_ms: 12083,
            variants: [
              {
                box_count: 25,
                decision: "sufficient_for_review",
                missing_fields: ["pokemon_species_name"],
                name: "original_full",
                ocr_ms: 12083,
                parsed_fields: [
                  "cp",
                  "displayed_name",
                  "hp_current",
                  "hp_max",
                ],
                preprocess_ms: 0,
              },
            ],
            variants_attempted: 1,
          },
          warnings: [],
        },
        pipeline_version: "opencv-paddleocr-v1",
        status: "needs_review",
        upload_id: uploadId,
      },
      upload: {
        created_at: "2026-07-30T19:53:00.000000+00:00",
        height: 2622,
        id: uploadId,
        original_filename: "IMG_1094.PNG",
        screen_type: "detail",
        storage_path: "owner/upload/IMG_1094.PNG",
        upload_status: "needs_review",
        width: 1206,
      },
    });

    expect(item.fields.map((field) => field.fieldName)).toEqual([
      "displayed_name",
      "cp",
      "hp_current",
      "hp_max",
    ]);
    expect(item.missingFields).toEqual(["pokemon_species_name"]);
    expect(item.ocr.variants[0]).toMatchObject({
      boxCount: 25,
      name: "original_full",
      ocrMs: 12083,
    });
    expect(mapRecognitionFieldsToForm(item, [])).toMatchObject({
      cp: "3274",
      displayedName: "5G",
      hpCurrent: "175",
      hpMax: "175",
      speciesId: "",
      speciesQuery: "",
    });
  });

  it("keeps blank numeric and tri-state boolean values distinct from zero/false", () => {
    const fields: ReviewField[] = [];
    expect(getNumericFieldValue(fields, "cp")).toBeNull();
    expect(getBooleanFieldValue(fields, "is_shiny")).toBe("unknown");
  });

  it("uses raw text only when normalized values are unavailable", () => {
    const rawFields: ReviewField[] = [
      {
        confidence: 0.8,
        extractionMethod: "paddleocr",
        fieldName: "displayed_name",
        isConfirmed: false,
        normalizedValue: null,
        rawText: "班基拉斯",
      },
      {
        confidence: 0.8,
        extractionMethod: "paddleocr",
        fieldName: "pokemon_species_name",
        isConfirmed: false,
        normalizedValue: null,
        rawText: "Tyranitar",
      },
      {
        confidence: 0.8,
        extractionMethod: "paddleocr",
        fieldName: "cp",
        isConfirmed: false,
        normalizedValue: null,
        rawText: "CP 3274",
      },
      {
        confidence: 0.8,
        extractionMethod: "paddleocr",
        fieldName: "hp_current",
        isConfirmed: false,
        normalizedValue: null,
        rawText: "175/180 HP",
      },
      {
        confidence: 0.8,
        extractionMethod: "paddleocr",
        fieldName: "hp_max",
        isConfirmed: false,
        normalizedValue: null,
        rawText: "175/180 HP",
      },
      {
        confidence: 0.8,
        extractionMethod: "paddleocr",
        fieldName: "is_shiny",
        isConfirmed: false,
        normalizedValue: null,
        rawText: "false",
      },
    ];
    const species = [
      mapSpeciesOption({
        generation: 2,
        id: 1,
        name_en: "Tyranitar",
        name_ja: "バンギラス",
        name_zh_tw: "班基拉斯",
        national_dex_number: 248,
        slug: "tyranitar",
      }),
    ];

    expect(mapRecognitionFieldsToForm(makeReviewItem(rawFields), species)).toMatchObject({
      cp: "3274",
      displayedName: "班基拉斯",
      hpCurrent: "175",
      hpMax: "180",
      isShiny: "false",
      speciesId: "1",
      speciesQuery: "#0248 班基拉斯 Tyranitar",
    });
  });

  it("extracts a display scalar from a species object", () => {
    expect(
      getNormalizedScalar({
        canonical_name: "Mewtwo",
        name_zh_tw: "超夢",
      }),
    ).toBe("超夢");
  });

  it("falls back to calculated missing fields when metadata has none", () => {
    const ocr: ReviewOcrSummary = {
      detectionModel: null,
      device: null,
      earlyExit: null,
      earlyExitReason: null,
      engineInitMs: null,
      modelProfile: null,
      recognitionModel: null,
      totalOcrMs: null,
      totalPreprocessMs: null,
      variants: [],
      variantsAttempted: null,
    };
    expect(getMissingFields([], ocr)).toEqual([
      "displayed_name",
      "pokemon_species_name",
      "cp",
      "hp_current",
      "hp_max",
    ]);
  });

  it("builds the required National Pokédex species label", () => {
    expect(
      mapSpeciesOption({
        generation: 1,
        id: 2,
        name_en: "Mewtwo",
        name_ja: "ミュウツー",
        name_zh_tw: "超夢",
        national_dex_number: 150,
        slug: "mewtwo",
      }).label,
    ).toBe("#0150 超夢 Mewtwo");
  });

  it("maps exact legacy OCR text but does not guess from a partial name", () => {
    const option = mapSpeciesOption({
      generation: 2,
      id: 248,
      name_en: "Tyranitar",
      name_ja: "バンギラス",
      name_zh_tw: "班基拉斯",
      national_dex_number: 248,
      slug: "tyranitar",
    });
    const speciesField: ReviewField = {
      confidence: 0.7,
      extractionMethod: "paddleocr",
      fieldName: "pokemon_species_name",
      isConfirmed: false,
      normalizedValue: null,
      rawText: "0248",
    };
    const exact = mapRecognitionFieldsToForm(
      { ...makeReviewItem([]), fields: [speciesField] },
      [option],
    );
    const partial = mapRecognitionFieldsToForm(
      {
        ...makeReviewItem([]),
        fields: [{ ...speciesField, rawText: "班基" }],
      },
      [option],
    );

    expect(exact).toMatchObject({
      speciesId: "248",
      speciesQuery: "#0248 班基拉斯 Tyranitar",
    });
    expect(partial).toMatchObject({ speciesId: "", speciesQuery: "班基" });
  });
});
