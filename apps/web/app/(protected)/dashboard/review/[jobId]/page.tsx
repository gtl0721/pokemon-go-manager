import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReviewForm } from "@/components/review/review-form";
import { ReviewMetadata } from "@/components/review/review-metadata";
import { ConfidenceBadge } from "@/components/review/confidence-badge";
import { ImagePreview } from "@/components/uploads/image-preview";
import { Alert } from "@/components/ui/alert";
import { getCurrentUserReviewJob } from "@/lib/review/data";

type ReviewDetailPageProps = {
  params: Promise<{ jobId: string }>;
};

export const metadata: Metadata = {
  title: "確認 OCR 辨識",
};

export default async function ReviewDetailPage({
  params,
}: ReviewDetailPageProps) {
  const { jobId } = await params;
  const detail = await getCurrentUserReviewJob(jobId);
  if (!detail) notFound();
  if (detail.kind === "processed") {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Alert>
          此辨識結果已處理，無法再次確認。請返回待確認清單繼續處理其他項目。
        </Alert>
        <Link
          className="inline-flex min-h-11 items-center rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white hover:bg-indigo-700"
          href="/dashboard/review"
        >
          返回待確認清單
        </Link>
      </div>
    );
  }

  const { item, species } = detail;

  return (
    <div className="space-y-6">
      <Link
        className="text-sm font-bold text-indigo-700 hover:text-indigo-900"
        href="/dashboard/review"
      >
        ← 返回待確認清單
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-indigo-700">
            Review Detail
          </p>
          <h1 className="mt-2 break-all text-3xl font-black tracking-tight text-slate-950">
            {item.originalFilename ?? "Pokémon GO 截圖"}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Job {item.jobId} · {item.screenshotType}
          </p>
        </div>
        <ConfidenceBadge confidence={item.jobConfidence} />
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="space-y-6 lg:sticky lg:top-6">
          {item.imageUrl && item.imageWidth && item.imageHeight ? (
            <ImagePreview
              alt={`${item.originalFilename ?? "Pokémon GO 截圖"}原始圖片`}
              eager
              height={item.imageHeight}
              src={item.imageUrl}
              width={item.imageWidth}
            />
          ) : (
            <Alert variant="warning">
              圖片 signed URL 暫時無法建立；仍可檢視與修正 OCR 欄位。
            </Alert>
          )}
          <ReviewMetadata item={item} />
        </div>

        <ReviewForm item={item} species={species} />
      </div>
    </div>
  );
}
