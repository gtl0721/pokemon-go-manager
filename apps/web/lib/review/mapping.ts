import { z } from "zod";
import {
  REVIEW_FIELD_NAMES,
  type PokemonSpeciesOption,
  type ReviewBooleanValue,
  type ReviewField,
  type ReviewFieldName,
  type ReviewFormDefaults,
  type ReviewItem,
  type ReviewOcrSummary,
  type ReviewVariantSummary,
} from "./types";

const reviewFieldNameSet = new Set<string>(REVIEW_FIELD_NAMES);
const coreFieldNames: ReviewFieldName[] = [
  "displayed_name",
  "pokemon_species_name",
  "cp",
  "hp_current",
  "hp_max",
];

export const reviewJobRowSchema = z.object({
  created_at: z.string(),
  engine_name: z.string().nullable(),
  engine_version: z.string().nullable(),
  finished_at: z.string().nullable(),
  id: z.uuid(),
  job_confidence: z.enum(["high", "medium", "low"]).nullable(),
  output_metadata: z.unknown(),
  pipeline_version: z.string().nullable(),
  status: z.literal("needs_review"),
  upload_id: z.uuid(),
});

export const reviewJobLookupRowSchema = reviewJobRowSchema
  .omit({ status: true })
  .extend({ status: z.string().min(1) });

export const reviewUploadRowSchema = z.object({
  created_at: z.string(),
  height: z.number().int().positive().nullable(),
  id: z.uuid(),
  original_filename: z.string().nullable(),
  screen_type: z.enum(["detail", "appraisal", "unknown"]),
  storage_path: z.string().min(1),
  upload_status: z.literal("needs_review"),
  width: z.number().int().positive().nullable(),
});

export const reviewFieldRowSchema = z.object({
  confidence: z.coerce.number().min(0).max(1),
  extraction_method: z.string().min(1),
  field_name: z.string().min(1),
  is_confirmed: z.boolean(),
  job_id: z.uuid(),
  normalized_value: z.unknown(),
  raw_text: z.string().nullable(),
});

export const speciesRowSchema = z.object({
  generation: z.number().int().min(1).max(9).nullable(),
  id: z.number().int().positive(),
  name_en: z.string().min(1),
  name_ja: z.string().min(1).nullable(),
  name_zh_tw: z.string().min(1),
  national_dex_number: z.number().int().min(1).max(1025),
  slug: z.string().min(1),
});

type ReviewJobRow = z.infer<typeof reviewJobRowSchema>;
type ReviewUploadRow = z.infer<typeof reviewUploadRowSchema>;
type ReviewFieldRow = z.infer<typeof reviewFieldRowSchema>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asNonNegativeInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : null;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function parseVariant(value: unknown): ReviewVariantSummary | null {
  if (!isRecord(value)) return null;
  const name = asString(value.name);
  if (!name) return null;
  return {
    boxCount: asNonNegativeInteger(value.box_count) ?? 0,
    decision: asString(value.decision) ?? "unknown",
    missingFields: asStringArray(value.missing_fields),
    name,
    ocrMs: asNonNegativeInteger(value.ocr_ms) ?? 0,
    parsedFields: asStringArray(value.parsed_fields),
    preprocessMs: asNonNegativeInteger(value.preprocess_ms) ?? 0,
  };
}

function parseOcrSummary(metadata: unknown): ReviewOcrSummary {
  const empty: ReviewOcrSummary = {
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
  if (!isRecord(metadata) || !isRecord(metadata.ocr)) return empty;

  const ocr = metadata.ocr;
  return {
    detectionModel: asString(ocr.detection_model),
    device: asString(ocr.device),
    earlyExit: typeof ocr.early_exit === "boolean" ? ocr.early_exit : null,
    earlyExitReason: asString(ocr.early_exit_reason),
    engineInitMs: asNonNegativeInteger(ocr.engine_init_ms),
    modelProfile: asString(ocr.model_profile),
    recognitionModel: asString(ocr.recognition_model),
    totalOcrMs: asNonNegativeInteger(ocr.total_ocr_ms),
    totalPreprocessMs: asNonNegativeInteger(ocr.total_preprocess_ms),
    variants: Array.isArray(ocr.variants)
      ? ocr.variants
          .map(parseVariant)
          .filter((variant): variant is ReviewVariantSummary => variant !== null)
      : [],
    variantsAttempted: asNonNegativeInteger(ocr.variants_attempted),
  };
}

function isReviewFieldName(value: string): value is ReviewFieldName {
  return reviewFieldNameSet.has(value);
}

export function mapReviewField(row: ReviewFieldRow): ReviewField | null {
  if (!isReviewFieldName(row.field_name)) return null;
  return {
    confidence: row.confidence,
    extractionMethod: row.extraction_method,
    fieldName: row.field_name,
    isConfirmed: row.is_confirmed,
    normalizedValue: row.normalized_value,
    rawText: row.raw_text,
  };
}

export function getNormalizedScalar(
  value: unknown,
): string | number | boolean | null {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (!isRecord(value)) return null;
  for (const key of ["name_zh_tw", "canonical_name", "name_en"]) {
    const candidate = asString(value[key]);
    if (candidate) return candidate;
  }
  return null;
}

export function getNumericFieldValue(
  fields: ReviewField[],
  fieldName: ReviewFieldName,
): number | null {
  const field = fields.find((candidate) => candidate.fieldName === fieldName);
  if (!field) return null;

  const scalar = getNormalizedScalar(field.normalizedValue);
  if (typeof scalar === "number" && Number.isFinite(scalar)) return scalar;
  if (typeof scalar === "string" && /^\d+$/.test(scalar.trim())) {
    return Number(scalar);
  }

  const rawText = field.rawText?.trim() ?? "";
  const exactNumber = rawText.match(/^\d+$/);
  if (exactNumber) return Number(exactNumber[0]);
  if (fieldName === "cp") {
    const cp = rawText.match(/\bcp\s*(\d+)/i);
    return cp ? Number(cp[1]) : null;
  }
  if (fieldName === "hp_current" || fieldName === "hp_max") {
    const hp = rawText.match(/(\d+)\s*\/\s*(\d+)/);
    if (!hp) return null;
    return Number(fieldName === "hp_current" ? hp[1] : hp[2]);
  }
  return null;
}

export function getBooleanFieldValue(
  fields: ReviewField[],
  fieldName: ReviewFieldName,
): ReviewBooleanValue {
  const field = fields.find((candidate) => candidate.fieldName === fieldName);
  const scalar = getNormalizedScalar(field?.normalizedValue);
  if (typeof scalar === "boolean") {
    return String(scalar) as ReviewBooleanValue;
  }
  const rawText = field?.rawText?.trim().toLocaleLowerCase() ?? "";
  if (["true", "yes", "是"].includes(rawText)) return "true";
  if (["false", "no", "否"].includes(rawText)) return "false";
  return "unknown";
}

export function getMissingFields(
  fields: ReviewField[],
  ocr: ReviewOcrSummary,
): string[] {
  const metadataMissing = ocr.variants.at(-1)?.missingFields ?? [];
  if (metadataMissing.length > 0) return metadataMissing;
  const present = new Set(fields.map((field) => field.fieldName));
  return coreFieldNames.filter((fieldName) => !present.has(fieldName));
}

function getWarnings(metadata: unknown): string[] {
  return isRecord(metadata) ? asStringArray(metadata.warnings) : [];
}

export function mapReviewItem(input: {
  fields: ReviewFieldRow[];
  imageUrl: string | null;
  job: ReviewJobRow;
  upload: ReviewUploadRow;
}): ReviewItem {
  const fields = input.fields
    .map(mapReviewField)
    .filter((field): field is ReviewField => field !== null);
  const ocr = parseOcrSummary(input.job.output_metadata);
  return {
    createdAt: input.job.created_at,
    engineName: input.job.engine_name,
    engineVersion: input.job.engine_version,
    fields,
    finishedAt: input.job.finished_at,
    imageHeight: input.upload.height,
    imageUrl: input.imageUrl,
    imageWidth: input.upload.width,
    jobConfidence: input.job.job_confidence,
    jobId: input.job.id,
    missingFields: getMissingFields(fields, ocr),
    ocr,
    originalFilename: input.upload.original_filename,
    pipelineVersion: input.job.pipeline_version,
    screenshotType: input.upload.screen_type,
    status: input.job.status,
    uploadId: input.job.upload_id,
    warnings: getWarnings(input.job.output_metadata),
  };
}

export function mapSpeciesOption(
  row: z.infer<typeof speciesRowSchema>,
): PokemonSpeciesOption {
  const dexLabel = row.national_dex_number.toString().padStart(4, "0");
  return {
    canonicalName: row.name_en,
    dexNumber: row.national_dex_number,
    generation: row.generation,
    id: row.id,
    label: `#${dexLabel} ${row.name_zh_tw} ${row.name_en}`,
    nameEn: row.name_en,
    nameJa: row.name_ja,
    nameZhTw: row.name_zh_tw,
    slug: row.slug,
  };
}

function parseDexSearch(value: string): number | null {
  const match = value.match(/^#?0*(\d{1,4})$/);
  return match ? Number(match[1]) : null;
}

export function getSpeciesSearchText(fields: ReviewField[]): string {
  const field = fields.find(
    (candidate) => candidate.fieldName === "pokemon_species_name",
  );
  if (!field) return "";
  if (isRecord(field.normalizedValue)) {
    const dexNumber = field.normalizedValue.national_dex_number ??
      field.normalizedValue.dex_number;
    if (typeof dexNumber === "number" && Number.isInteger(dexNumber)) {
      return dexNumber.toString();
    }
  }
  const scalar = getNormalizedScalar(field.normalizedValue);
  return typeof scalar === "string" && scalar.trim()
    ? scalar.trim()
    : field.rawText?.trim() ?? "";
}

export function getStructuredSpeciesId(fields: ReviewField[]): number | null {
  const field = fields.find(
    (candidate) => candidate.fieldName === "pokemon_species_name",
  );
  if (!field || !isRecord(field.normalizedValue)) return null;
  const speciesId = field.normalizedValue.species_id;
  return typeof speciesId === "number" && Number.isInteger(speciesId)
    ? speciesId
    : null;
}

function findSpeciesDefault(
  fields: ReviewField[],
  species: PokemonSpeciesOption[],
): PokemonSpeciesOption | null {
  const field = fields.find(
    (field) => field.fieldName === "pokemon_species_name",
  );
  if (!field) return null;

  if (isRecord(field.normalizedValue)) {
    const speciesId =
      typeof field.normalizedValue.species_id === "number"
        ? field.normalizedValue.species_id
        : null;
    const dexNumber =
      typeof (field.normalizedValue.national_dex_number ??
        field.normalizedValue.dex_number) === "number"
        ? Number(
            field.normalizedValue.national_dex_number ??
              field.normalizedValue.dex_number,
          )
        : null;
    const canonicalName = asString(field.normalizedValue.canonical_name);
    const slug = asString(field.normalizedValue.slug);
    const structuredMatch =
      species.find((option) => option.id === speciesId) ??
      species.find(
        (option) =>
          dexNumber !== null && option.dexNumber === dexNumber,
      ) ??
      species.find((option) => option.slug === slug) ??
      species.find((option) => option.canonicalName === canonicalName);
    if (structuredMatch) return structuredMatch;
  }

  const scalar = getNormalizedScalar(field.normalizedValue);
  const candidate =
    typeof scalar === "string" && scalar.trim()
      ? scalar.trim()
      : field.rawText?.trim();
  if (!candidate) return null;
  const normalizedCandidate = candidate.toLocaleLowerCase();
  const dexCandidate = parseDexSearch(candidate);
  return (
    species.find(
      (option) => dexCandidate !== null && option.dexNumber === dexCandidate,
    ) ??
    species.find((option) =>
      [
        option.canonicalName,
        option.nameEn,
        option.nameJa,
        option.nameZhTw,
        option.slug,
      ]
        .filter((name): name is string => Boolean(name))
        .some((name) => name.toLocaleLowerCase() === normalizedCandidate),
    ) ?? null
  );
}

export function mapRecognitionFieldsToForm(
  item: ReviewItem,
  species: PokemonSpeciesOption[],
): ReviewFormDefaults {
  const displayed = getNormalizedScalar(
    item.fields.find((field) => field.fieldName === "displayed_name")
      ?.normalizedValue,
  );
  const displayedField = item.fields.find(
    (field) => field.fieldName === "displayed_name",
  );
  const selectedSpecies = findSpeciesDefault(item.fields, species);
  return {
    appraisalStars:
      getNumericFieldValue(item.fields, "appraisal_stars")?.toString() ?? "",
    attackIv: getNumericFieldValue(item.fields, "attack_iv")?.toString() ?? "",
    caughtCity:
      String(
        getNormalizedScalar(
          item.fields.find((field) => field.fieldName === "caught_city")
            ?.normalizedValue,
        ) ?? "",
      ),
    caughtCountry:
      String(
        getNormalizedScalar(
          item.fields.find((field) => field.fieldName === "caught_country")
            ?.normalizedValue,
        ) ?? "",
      ),
    caughtDate:
      String(
        getNormalizedScalar(
          item.fields.find((field) => field.fieldName === "caught_date")
            ?.normalizedValue,
        ) ?? "",
      ),
    caughtDistrict:
      String(
        getNormalizedScalar(
          item.fields.find((field) => field.fieldName === "caught_district")
            ?.normalizedValue,
        ) ?? "",
      ),
    caughtLocationRaw:
      String(
        getNormalizedScalar(
          item.fields.find(
            (field) => field.fieldName === "caught_location_raw",
          )?.normalizedValue,
        ) ?? "",
      ),
    cp: getNumericFieldValue(item.fields, "cp")?.toString() ?? "",
    defenseIv:
      getNumericFieldValue(item.fields, "defense_iv")?.toString() ?? "",
    displayedName:
      typeof displayed === "string"
        ? displayed
        : displayedField?.rawText?.trim() ?? "",
    estimatedLevel:
      getNumericFieldValue(item.fields, "estimated_level")?.toString() ?? "",
    gender: (() => {
      const value = getNormalizedScalar(
        item.fields.find((field) => field.fieldName === "gender")
          ?.normalizedValue,
      );
      return value === "male" ||
        value === "female" ||
        value === "genderless"
        ? value
        : "unknown";
    })(),
    hpCurrent:
      getNumericFieldValue(item.fields, "hp_current")?.toString() ?? "",
    hpMax: getNumericFieldValue(item.fields, "hp_max")?.toString() ?? "",
    hpIv: getNumericFieldValue(item.fields, "hp_iv")?.toString() ?? "",
    isBestBuddy: getBooleanFieldValue(item.fields, "is_best_buddy"),
    isFavorite: getBooleanFieldValue(item.fields, "is_favorite"),
    isLucky: getBooleanFieldValue(item.fields, "is_lucky"),
    isPurified: getBooleanFieldValue(item.fields, "is_purified"),
    isShadow: getBooleanFieldValue(item.fields, "is_shadow"),
    isShiny: getBooleanFieldValue(item.fields, "is_shiny"),
    ivPercentage:
      getNumericFieldValue(item.fields, "iv_percentage")?.toString() ?? "",
    levelConfidence:
      getNumericFieldValue(item.fields, "level_confidence")?.toString() ?? "",
    speciesId: selectedSpecies?.id.toString() ?? "",
    speciesQuery: selectedSpecies?.label ?? getSpeciesSearchText(item.fields),
  };
}

export function formatConfidence(confidence: number | null): string {
  return confidence === null ? "—" : `${Math.round(confidence * 100)}%`;
}
