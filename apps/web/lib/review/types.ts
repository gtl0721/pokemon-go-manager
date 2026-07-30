export const REVIEW_FIELD_NAMES = [
  "displayed_name",
  "pokemon_species_name",
  "cp",
  "hp_current",
  "hp_max",
  "is_shiny",
  "is_lucky",
  "is_shadow",
  "is_purified",
  "is_favorite",
  "is_best_buddy",
] as const;

export type ReviewFieldName = (typeof REVIEW_FIELD_NAMES)[number];
export type ReviewConfidence = "high" | "medium" | "low";
export type ReviewBooleanValue = "true" | "false" | "unknown";

export type ReviewField = {
  confidence: number;
  extractionMethod: string;
  fieldName: ReviewFieldName;
  isConfirmed: boolean;
  normalizedValue: unknown;
  rawText: string | null;
};

export type ReviewVariantSummary = {
  boxCount: number;
  decision: string;
  missingFields: string[];
  name: string;
  ocrMs: number;
  parsedFields: string[];
  preprocessMs: number;
};

export type ReviewOcrSummary = {
  detectionModel: string | null;
  device: string | null;
  earlyExit: boolean | null;
  earlyExitReason: string | null;
  engineInitMs: number | null;
  modelProfile: string | null;
  recognitionModel: string | null;
  totalOcrMs: number | null;
  totalPreprocessMs: number | null;
  variants: ReviewVariantSummary[];
  variantsAttempted: number | null;
};

export type ReviewItem = {
  createdAt: string;
  engineName: string | null;
  engineVersion: string | null;
  fields: ReviewField[];
  finishedAt: string | null;
  imageHeight: number | null;
  imageUrl: string | null;
  imageWidth: number | null;
  jobConfidence: ReviewConfidence | null;
  jobId: string;
  missingFields: string[];
  ocr: ReviewOcrSummary;
  originalFilename: string | null;
  pipelineVersion: string | null;
  screenshotType: "detail" | "appraisal" | "unknown";
  status: "needs_review";
  uploadId: string;
  warnings: string[];
};

export type PokemonSpeciesOption = {
  canonicalName: string;
  dexNumber: number;
  formKey: string;
  id: number;
  label: string;
  nameEn: string | null;
  nameZhTw: string;
};

export type ReviewFormDefaults = {
  cp: string;
  displayedName: string;
  hpCurrent: string;
  hpMax: string;
  isBestBuddy: ReviewBooleanValue;
  isFavorite: ReviewBooleanValue;
  isLucky: ReviewBooleanValue;
  isPurified: ReviewBooleanValue;
  isShadow: ReviewBooleanValue;
  isShiny: ReviewBooleanValue;
  speciesId: string;
  speciesQuery: string;
};
