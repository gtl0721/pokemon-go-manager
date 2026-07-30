import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSignedUrl: vi.fn(),
  order: vi.fn(),
}));

vi.mock("server-only", () => ({}));

type QueryResult = {
  count?: number | null;
  data: unknown;
  error: unknown;
};

type QueryBuilder = PromiseLike<QueryResult> & {
  eq: (column: string, value: unknown) => QueryBuilder;
  in: (column: string, values: unknown[]) => QueryBuilder;
  maybeSingle: () => Promise<QueryResult>;
  order: (column: string, options?: unknown) => QueryBuilder;
  select: (columns: string, options?: unknown) => QueryBuilder;
};

function query(result: QueryResult): QueryBuilder {
  const promise = Promise.resolve(result);
  const builder = {} as QueryBuilder;
  builder.eq = () => builder;
  builder.in = () => builder;
  builder.maybeSingle = () => promise;
  builder.order = (column, options) => {
    mocks.order(column, options);
    return builder;
  };
  builder.select = () => builder;
  builder.then = promise.then.bind(promise);
  return builder;
}

const jobId = "7e4a571e-2a87-491c-82b8-848a19754d0a";
const uploadId = "837b4b3a-7e02-4792-92ce-9339db47107f";

let results: Record<string, QueryResult>;

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) =>
      query(results[table] ?? { data: null, error: new Error("missing") }),
    storage: {
      from: () => ({ createSignedUrl: mocks.createSignedUrl }),
    },
  }),
}));

import {
  getCurrentUserReviewJob,
  listCurrentUserReviewJobs,
} from "./data";

beforeEach(() => {
  vi.clearAllMocks();
  results = {
    recognition_fields: {
      data: [
        {
          confidence: 0.922,
          extraction_method: "paddleocr",
          field_name: "cp",
          is_confirmed: false,
          job_id: jobId,
          normalized_value: 3274,
          raw_text: "cp3274",
        },
      ],
      error: null,
    },
    recognition_jobs: {
      data: [
        {
          created_at: "2026-07-30T19:54:16.091959+00:00",
          engine_name: "PaddleOCR",
          engine_version: "3.6.0",
          finished_at: "2026-07-30T19:55:11.804642+00:00",
          id: jobId,
          job_confidence: "medium",
          output_metadata: {},
          pipeline_version: "opencv-paddleocr-v1",
          status: "needs_review",
          upload_id: uploadId,
        },
      ],
      error: null,
    },
    uploads: {
      data: [
        {
          created_at: "2026-07-30T19:53:00.000000+00:00",
          height: 2622,
          id: uploadId,
          original_filename: "IMG_1094.PNG",
          screen_type: "detail",
          storage_path: "owner/upload/IMG_1094.PNG",
          upload_status: "needs_review",
          width: 1206,
        },
      ],
      error: null,
    },
  };
});

describe("review data", () => {
  it("creates a five-minute signed URL and maps owner-visible rows", async () => {
    mocks.createSignedUrl.mockResolvedValue({
      data: { signedUrl: "http://localhost/signed" },
      error: null,
    });

    const items = await listCurrentUserReviewJobs();

    expect(mocks.createSignedUrl).toHaveBeenCalledWith(
      "owner/upload/IMG_1094.PNG",
      300,
    );
    expect(mocks.order).toHaveBeenCalledWith("finished_at", {
      ascending: true,
      nullsFirst: false,
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      imageUrl: "http://localhost/signed",
      jobId,
      uploadId,
    });
  });

  it("keeps review fields available when signed URL creation fails", async () => {
    mocks.createSignedUrl.mockResolvedValue({
      data: null,
      error: new Error("signing failed"),
    });

    const items = await listCurrentUserReviewJobs();

    expect(items[0]?.imageUrl).toBeNull();
    expect(items[0]?.fields[0]).toMatchObject({
      fieldName: "cp",
      normalizedValue: 3274,
    });
  });

  it("returns a real empty state input when no review jobs exist", async () => {
    results.recognition_jobs = { data: [], error: null };

    await expect(listCurrentUserReviewJobs()).resolves.toEqual([]);
    expect(mocks.createSignedUrl).not.toHaveBeenCalled();
  });

  it("distinguishes an owner-visible processed job from an RLS-hidden job", async () => {
    results.recognition_jobs = {
      data: {
        created_at: "2026-07-30T19:54:16.091959+00:00",
        engine_name: "PaddleOCR",
        engine_version: "3.6.0",
        finished_at: "2026-07-30T19:55:11.804642+00:00",
        id: jobId,
        job_confidence: "medium",
        output_metadata: {},
        pipeline_version: "opencv-paddleocr-v1",
        status: "confirmed",
        upload_id: uploadId,
      },
      error: null,
    };

    await expect(getCurrentUserReviewJob(jobId)).resolves.toEqual({
      kind: "processed",
    });
    expect(mocks.createSignedUrl).not.toHaveBeenCalled();

    results.recognition_jobs = { data: null, error: null };
    await expect(getCurrentUserReviewJob(jobId)).resolves.toBeNull();
  });
});
