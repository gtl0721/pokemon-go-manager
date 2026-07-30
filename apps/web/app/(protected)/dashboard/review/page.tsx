import type { Metadata } from "next";
import { Alert } from "@/components/ui/alert";
import { ReviewCard } from "@/components/review/review-card";
import { listCurrentUserReviewJobs } from "@/lib/review/data";

type ReviewListPageProps = {
  searchParams: Promise<{ confirmed?: string }>;
};

export const metadata: Metadata = {
  title: "OCR 待確認",
};

export default async function ReviewListPage({
  searchParams,
}: ReviewListPageProps) {
  const [{ confirmed }, items] = await Promise.all([
    searchParams,
    listCurrentUserReviewJobs(),
  ]);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-indigo-700">
            OCR Review
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950">
            待確認辨識結果
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
            比對原始截圖與 OCR 欄位，修正後再加入收藏。所有查詢皆使用目前登入者的
            Supabase session 與 RLS。
          </p>
        </div>
        <span className="rounded-full bg-indigo-100 px-3 py-1.5 text-sm font-bold text-indigo-800">
          {items.length} 筆待確認
        </span>
      </header>

      {confirmed === "1" ? (
        <Alert variant="success">辨識結果已確認並加入收藏。</Alert>
      ) : null}

      {items.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <h2 className="text-xl font-bold text-slate-950">
            目前沒有待確認的辨識結果
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            新的截圖完成 OCR 後，會自動出現在這裡。
          </p>
        </section>
      ) : (
        <section aria-label="待確認辨識項目" className="space-y-5">
          {items.map((item) => (
            <ReviewCard item={item} key={item.jobId} />
          ))}
        </section>
      )}
    </div>
  );
}
