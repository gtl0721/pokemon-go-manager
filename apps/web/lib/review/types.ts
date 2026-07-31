export const REVIEW_FIELD_NAMES = [
  "displayed_name",
  "pokemon_species_name",
  "cp",
  "hp_current",
  "hp_max",
  "estimated_level",
  "level_confidence",
  "gender",
  "attack_iv",
  "defense_iv",
  "hp_iv",
  "iv_percentage",
  "appraisal_stars",
  "caught_date",
  "caught_location_raw",
  "caught_country",
  "caught_city",
  "caught_district",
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
  generation: number | null;
  id: number;
  label: string;
  nameEn: string;
  nameJa: string | null;
  nameZhTw: string;
  slug: string;
};

export type PokemonSpeciesSearchResponse = {
  items: PokemonSpeciesOption[];
};

export type ReviewFormDefaults = {
  appraisalStars: string;
  attackIv: string;
  caughtCity: string;
  caughtCountry: string;
  caughtDate: string;
  caughtDistrict: string;
  caughtLocationRaw: string;
  cp: string;
  defenseIv: string;
  displayedName: string;
  estimatedLevel: string;
  gender: "male" | "female" | "genderless" | "unknown";
  hpCurrent: string;
  hpIv: string;
  hpMax: string;
  isBestBuddy: ReviewBooleanValue;
  isFavorite: ReviewBooleanValue;
  isLucky: ReviewBooleanValue;
  isPurified: ReviewBooleanValue;
  isShadow: ReviewBooleanValue;
  isShiny: ReviewBooleanValue;
  ivPercentage: string;
  levelConfidence: string;
  speciesId: string;
  speciesQuery: string;
};
