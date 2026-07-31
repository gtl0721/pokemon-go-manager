import "server-only";

import { createClient } from "@/lib/supabase/server";
import { UPLOAD_BUCKET } from "@/lib/uploads/constants";
import {
  mapReviewItem,
  mapSpeciesOption,
  getSpeciesSearchText,
  getStructuredSpeciesId,
  reviewFieldRowSchema,
  reviewJobLookupRowSchema,
  reviewJobRowSchema,
  reviewUploadRowSchema,
  speciesRowSchema,
} from "./mapping";
import type { PokemonSpeciesOption, ReviewItem } from "./types";

const JOB_SELECT =
  "id, upload_id, status, job_confidence, finished_at, created_at, output_metadata, engine_name, engine_version, pipeline_version";
const UPLOAD_SELECT =
  "id, storage_path, original_filename, upload_status, screen_type, width, height, created_at";
const FIELD_SELECT =
  "job_id, field_name, normalized_value, raw_text, confidence, extraction_method, is_confirmed";
const SPECIES_SELECT =
  "id, national_dex_number, slug, name_en, name_zh_tw, name_ja, generation";
const SIGNED_URL_SECONDS = 300;

function parseArray<T>(
  schema: { safeParse: (value: unknown) => { data?: T; success: boolean } },
  value: unknown,
  message: string,
): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success || parsed.data === undefined) throw new Error(message);
  return parsed.data;
}

export async function countCurrentUserReviewJobs(): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("recognition_jobs")
    .select("id", { count: "exact", head: true })
    .eq("status", "needs_review");

  return error ? 0 : count ?? 0;
}

export async function listCurrentUserReviewJobs(): Promise<ReviewItem[]> {
  const supabase = await createClient();
  const { data: jobData, error: jobError } = await supabase
    .from("recognition_jobs")
    .select(JOB_SELECT)
    .eq("status", "needs_review")
    .order("finished_at", { ascending: true, nullsFirst: false });

  if (jobError) throw new Error("無法載入待確認項目。");
  const jobs = parseArray(
    reviewJobRowSchema.array(),
    jobData,
    "待確認工作資料格式不正確。",
  );
  if (jobs.length === 0) return [];

  const jobIds = jobs.map((job) => job.id);
  const uploadIds = jobs.map((job) => job.upload_id);
  const [uploadResult, fieldResult] = await Promise.all([
    supabase.from("uploads").select(UPLOAD_SELECT).in("id", uploadIds),
    supabase
      .from("recognition_fields")
      .select(FIELD_SELECT)
      .in("job_id", jobIds)
      .order("created_at", { ascending: true }),
  ]);

  if (uploadResult.error || fieldResult.error) {
    throw new Error("無法載入待確認辨識資料。");
  }
  const uploads = parseArray(
    reviewUploadRowSchema.array(),
    uploadResult.data,
    "上傳資料格式不正確。",
  );
  const fields = parseArray(
    reviewFieldRowSchema.array(),
    fieldResult.data,
    "辨識欄位資料格式不正確。",
  );
  const uploadsById = new Map(uploads.map((upload) => [upload.id, upload]));
  const fieldsByJob = new Map(
    jobIds.map((jobId) => [
      jobId,
      fields.filter((field) => field.job_id === jobId),
    ]),
  );

  const previews = await Promise.all(
    jobs.map(async (job) => {
      const upload = uploadsById.get(job.upload_id);
      if (!upload) return null;
      const signed = await supabase.storage
        .from(UPLOAD_BUCKET)
        .createSignedUrl(upload.storage_path, SIGNED_URL_SECONDS);
      return signed.error ? null : signed.data?.signedUrl ?? null;
    }),
  );

  return jobs.flatMap((job, index) => {
    const upload = uploadsById.get(job.upload_id);
    if (!upload) return [];
    return [
      mapReviewItem({
        fields: fieldsByJob.get(job.id) ?? [],
        imageUrl: previews[index] ?? null,
        job,
        upload,
      }),
    ];
  });
}

export async function getCurrentUserReviewJob(input: unknown): Promise<{
  kind: "ready";
  item: ReviewItem;
  species: PokemonSpeciesOption[];
} | {
  kind: "processed";
} | null> {
  const jobId = reviewJobRowSchema.shape.id.safeParse(input);
  if (!jobId.success) return null;

  const supabase = await createClient();
  const { data: jobData, error: jobError } = await supabase
    .from("recognition_jobs")
    .select(JOB_SELECT)
    .eq("id", jobId.data)
    .maybeSingle();

  if (jobError) throw new Error("無法載入待確認工作。");
  if (!jobData) return null;
  const lookupJob = reviewJobLookupRowSchema.safeParse(jobData);
  if (!lookupJob.success) throw new Error("待確認工作資料格式不正確。");
  if (lookupJob.data.status !== "needs_review") return { kind: "processed" };
  const parsedJob = reviewJobRowSchema.safeParse(lookupJob.data);
  if (!parsedJob.success) throw new Error("待確認工作資料格式不正確。");

  const [uploadResult, fieldResult] = await Promise.all([
    supabase
      .from("uploads")
      .select(UPLOAD_SELECT)
      .eq("id", parsedJob.data.upload_id)
      .eq("upload_status", "needs_review")
      .maybeSingle(),
    supabase
      .from("recognition_fields")
      .select(FIELD_SELECT)
      .eq("job_id", parsedJob.data.id)
      .order("created_at", { ascending: true }),
  ]);

  if (uploadResult.error || fieldResult.error) {
    throw new Error("無法載入辨識確認資料。");
  }
  if (!uploadResult.data) return null;

  const upload = reviewUploadRowSchema.safeParse(uploadResult.data);
  if (!upload.success) throw new Error("上傳資料格式不正確。");
  const fields = parseArray(
    reviewFieldRowSchema.array(),
    fieldResult.data,
    "辨識欄位資料格式不正確。",
  );
  const item = mapReviewItem({
    fields,
    imageUrl: null,
    job: parsedJob.data,
    upload: upload.data,
  });
  const structuredSpeciesId = getStructuredSpeciesId(item.fields);
  const speciesSearchText = getSpeciesSearchText(item.fields);
  const speciesRequests = [
    ...(structuredSpeciesId !== null
      ? [
          supabase
            .from("pokemon_species")
            .select(SPECIES_SELECT)
            .eq("id", structuredSpeciesId)
            .eq("is_selectable", true)
            .limit(1),
        ]
      : []),
    ...(speciesSearchText
      ? [
          supabase.rpc("search_pokemon_species", {
            result_limit: 10,
            search_query: speciesSearchText,
          }),
        ]
      : []),
  ];
  const [speciesResults, signed] = await Promise.all([
    Promise.all(speciesRequests),
    supabase.storage
      .from(UPLOAD_BUCKET)
      .createSignedUrl(upload.data.storage_path, SIGNED_URL_SECONDS),
  ]);
  if (speciesResults.some((result) => result.error)) {
    throw new Error("無法載入物種資料。");
  }
  const speciesRows = parseArray(
    speciesRowSchema.array(),
    speciesResults.flatMap((result) => result.data ?? []),
    "物種資料格式不正確。",
  );
  const species = Array.from(
    new Map(speciesRows.map((row) => [row.id, mapSpeciesOption(row)])).values(),
  );

  return {
    item: mapReviewItem({
      fields,
      imageUrl: signed.error ? null : signed.data?.signedUrl ?? null,
      job: parsedJob.data,
      upload: upload.data,
    }),
    kind: "ready",
    species,
  };
}
